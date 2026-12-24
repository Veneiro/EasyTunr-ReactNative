"""Pruebas del registro de tareas en MongoDB (con mongomock, sin servidor real)."""

from datetime import UTC, datetime, timedelta

import mongomock
import pytest

from services.tasks import (
    COMPLETED,
    FAILED,
    INTERRUPTED_MESSAGE,
    PENDING,
    PROCESSING,
    TASK_LIFETIME,
    TaskRegistry,
)


class Clock:
    """Reloj controlable para avanzar el tiempo a voluntad en las pruebas."""

    def __init__(self):
        # Parte de la hora real: mongomock borra lo caducado (TTL) según el reloj del sistema.
        self.value = datetime.now(UTC).replace(microsecond=0)

    def __call__(self):
        return self.value


@pytest.fixture
def collection():
    return mongomock.MongoClient().db.tasks


@pytest.fixture
def clock():
    return Clock()


@pytest.fixture
def registry(collection, clock):
    registry = TaskRegistry(lambda: collection, now=clock)
    registry.setup()
    return registry


def test_create_returns_pending_task_for_its_owner(registry):
    task_id = registry.create("ana", "En cola")
    assert registry.get(task_id, "ana") == {"status": PENDING, "message": "En cola"}


def test_other_users_cannot_see_the_task(registry):
    task_id = registry.create("ana", "En cola")
    assert registry.get(task_id, "luis") is None
    assert registry.get("no-existe", "ana") is None


def test_update_changes_status_result_and_progress(registry):
    task_id = registry.create("ana", "En cola")
    registry.update(task_id, PROCESSING, "Página 1 de 3", progress={"done": 0, "total": 3})
    assert registry.get(task_id, "ana") == {
        "status": PROCESSING,
        "message": "Página 1 de 3",
        "progress": {"done": 0, "total": 3},
    }
    registry.update(task_id, COMPLETED, "Hecho", result={"musicxml_url": "/x.musicxml"})
    task = registry.get(task_id, "ana")
    assert task["status"] == COMPLETED
    assert task["result"] == {"musicxml_url": "/x.musicxml"}
    assert task["progress"] == {"done": 0, "total": 3}  # se conserva lo anterior


def test_update_of_unknown_task_does_nothing(registry, collection):
    registry.update("no-existe", FAILED, "x")
    assert collection.count_documents({}) == 0


def test_state_survives_a_new_registry(collection, clock):
    """Simula un reinicio: otro proceso con otro registro ve la misma tarea."""
    task_id = TaskRegistry(lambda: collection, now=clock).create("ana", "En cola")
    assert TaskRegistry(lambda: collection, now=clock).get(task_id, "ana")["status"] == PENDING


def test_fail_interrupted_only_touches_unfinished_tasks(registry):
    pending = registry.create("ana", "En cola")
    processing = registry.create("ana", "En cola")
    registry.update(processing, PROCESSING, "Convirtiendo")
    done = registry.create("ana", "En cola")
    registry.update(done, COMPLETED, "Hecho", result={"musicxml_url": "/x"})

    assert registry.fail_interrupted() == 2
    for task_id in (pending, processing):
        assert registry.get(task_id, "ana") == {"status": FAILED, "message": INTERRUPTED_MESSAGE}
    assert registry.get(done, "ana")["status"] == COMPLETED
    assert registry.fail_interrupted() == 0


def test_expiry_moves_forward_with_each_change(registry, collection, clock):
    def expires_at():
        # MongoDB devuelve las fechas en UTC sin zona horaria.
        return collection.find_one({"_id": task_id})["expires_at"].replace(tzinfo=UTC)

    task_id = registry.create("ana", "En cola")
    assert expires_at() == clock.value + TASK_LIFETIME
    clock.value += timedelta(hours=2)
    registry.update(task_id, PROCESSING, "Convirtiendo")
    assert expires_at() == clock.value + TASK_LIFETIME


def test_setup_creates_ttl_index(registry, collection):
    indexes = collection.index_information()
    ttl = [index for index in indexes.values() if index["key"] == [("expires_at", 1)]]
    assert ttl and ttl[0]["expireAfterSeconds"] == 0
