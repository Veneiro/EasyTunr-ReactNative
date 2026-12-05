"""Registro del estado de las conversiones que se ejecutan en segundo plano.

El estado vive en memoria: se pierde al reiniciar el servidor y no se comparte
entre varios workers de Gunicorn (por eso el Dockerfile usa ``--workers 1``).
Persistirlo en MongoDB está planificado (ver docs/TFG_PLANNING.md, S2-S3).
"""

import threading
import uuid

PENDING = "pending"
PROCESSING = "processing"
COMPLETED = "completed"
FAILED = "failed"


class TaskRegistry:
    """Diccionario de tareas protegido por un lock, con propietario por tarea."""

    def __init__(self):
        self._tasks = {}
        self._lock = threading.Lock()

    def create(self, owner_id, message):
        """Registra una tarea nueva en estado ``pending`` y devuelve su id."""
        task_id = str(uuid.uuid4())
        with self._lock:
            self._tasks[task_id] = {"owner": owner_id, "status": PENDING, "message": message}
        return task_id

    def update(self, task_id, status, message, result=None):
        """Cambia el estado de una tarea existente."""
        with self._lock:
            task = self._tasks.get(task_id)
            if task is None:
                return
            task.update(status=status, message=message)
            if result is not None:
                task["result"] = result

    def get(self, task_id, owner_id):
        """Devuelve el estado público de la tarea, o ``None`` si no existe o es de otro usuario."""
        with self._lock:
            task = self._tasks.get(task_id)
            if task is None or task["owner"] != owner_id:
                return None
            return {key: value for key, value in task.items() if key != "owner"}
