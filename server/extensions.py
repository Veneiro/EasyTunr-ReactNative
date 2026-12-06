"""Extensiones de Flask compartidas por toda la aplicación.

Se crean sin aplicación y se enlazan en ``server.create_app`` (patrón *app factory*),
para poder importarlas desde cualquier módulo sin dependencias circulares.
"""

from flask_bcrypt import Bcrypt
from flask_jwt_extended import JWTManager
from flask_pymongo import PyMongo

from omr import create_engine
from services.tasks import TaskRegistry

mongo = PyMongo()
bcrypt = Bcrypt()
jwt = JWTManager()

# Estado de las conversiones en segundo plano y motor OMR (uno por proceso; se elige con OMR_ENGINE).
tasks = TaskRegistry(lambda: mongo.db.tasks)
omr_engine = create_engine()
