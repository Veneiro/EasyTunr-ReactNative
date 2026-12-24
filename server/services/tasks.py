"""Registro del estado de las conversiones que se ejecutan en segundo plano.

El estado se guarda en la colección ``tasks`` de MongoDB (decisión D4):

- sobrevive a un reinicio del servidor: el cliente sigue viendo su tarea y, si
  quedó a medias, un mensaje claro en lugar de un 404;
- cualquier proceso puede responder a ``/conversion_status``, no solo el que
  lanzó la conversión;
- las tareas terminadas caducan solas (índice TTL sobre ``expires_at``).

Las conversiones siguen ejecutándose en hilos del proceso. Al arrancar,
:meth:`TaskRegistry.fail_interrupted` marca como fallidas las que estaban en
curso, porque su hilo murió con el proceso anterior. Esto supone un único
proceso de Gunicorn, que es lo que conviene de todos modos: el motor OMR ocupa
la GPU y solo convierte una página a la vez (``OMREngine.run_exclusive``).
"""

import uuid
from datetime import UTC, datetime, timedelta

PENDING = "pending"
PROCESSING = "processing"
COMPLETED = "completed"
FAILED = "failed"

# Cuánto se guarda una tarea después de su último cambio.
TASK_LIFETIME = timedelta(days=7)
INTERRUPTED_MESSAGE = "El servidor se reinició durante la conversión. Vuelve a subir el archivo."

# Campos internos que no se devuelven al cliente.
_PRIVATE_FIELDS = ("_id", "owner", "created_at", "updated_at", "expires_at")


class TaskRegistry:
    """Tareas de conversión en MongoDB, con propietario por tarea.

    ``collection`` es una función que devuelve la colección (p. ej.
    ``lambda: mongo.db.tasks``): así el registro se crea antes de que Flask
    configure la conexión, y en las pruebas se le pasa una colección falsa.
    """

    def __init__(self, collection, now=lambda: datetime.now(UTC)):
        self._collection = collection
        self._now = now

    def setup(self):
        """Crea los índices (TTL y búsqueda por estado). Es idempotente."""
        tasks = self._collection()
        tasks.create_index("expires_at", expireAfterSeconds=0)
        tasks.create_index("status")

    def create(self, owner_id, message):
        """Registra una tarea nueva en estado ``pending`` y devuelve su id."""
        task_id = str(uuid.uuid4())
        now = self._now()
        self._collection().insert_one(
            {
                "_id": task_id,
                "owner": owner_id,
                "status": PENDING,
                "message": message,
                "created_at": now,
                "updated_at": now,
                "expires_at": now + TASK_LIFETIME,
            }
        )
        return task_id

    def update(self, task_id, status, message, result=None, progress=None):
        """Cambia el estado de una tarea existente.

        ``progress`` es ``{"done": n, "total": m}`` (páginas convertidas de un PDF).
        """
        now = self._now()
        changes = {"status": status, "message": message, "updated_at": now, "expires_at": now + TASK_LIFETIME}
        if result is not None:
            changes["result"] = result
        if progress is not None:
            changes["progress"] = progress
        self._collection().update_one({"_id": task_id}, {"$set": changes})

    def get(self, task_id, owner_id):
        """Devuelve el estado público de la tarea, o ``None`` si no existe o es de otro usuario."""
        task = self._collection().find_one({"_id": task_id, "owner": owner_id})
        if task is None:
            return None
        return {key: value for key, value in task.items() if key not in _PRIVATE_FIELDS}

    def fail_interrupted(self):
        """Marca como fallidas las tareas que no terminaron. Devuelve cuántas eran."""
        now = self._now()
        outcome = self._collection().update_many(
            {"status": {"$in": [PENDING, PROCESSING]}},
            {
                "$set": {
                    "status": FAILED,
                    "message": INTERRUPTED_MESSAGE,
                    "updated_at": now,
                    "expires_at": now + TASK_LIFETIME,
                }
            },
        )
        return outcome.modified_count
