"""Rutas HTTP de la API, agrupadas en blueprints de Flask."""

from flask import jsonify
from pymongo.errors import ServerSelectionTimeoutError
from werkzeug.exceptions import HTTPException

from .auth import auth_bp
from .conversions import conversions_bp
from .docs import docs_bp
from .sheets import sheets_bp


def register_api(app):
    """Registra los blueprints y los manejadores de error comunes."""
    for blueprint in (docs_bp, auth_bp, conversions_bp, sheets_bp):
        app.register_blueprint(blueprint)

    @app.errorhandler(HTTPException)
    def handle_http_error(error):
        # Todas las respuestas de error usan el formato {"message": "..."}.
        return jsonify({"message": error.description}), error.code

    @app.errorhandler(ServerSelectionTimeoutError)
    def handle_mongo_unavailable(_error):
        app.logger.error("MongoDB no responde")
        message = "No se puede conectar a MongoDB. Verifica que el servicio esté activo y que MONGO_URI sea correcta."
        return jsonify({"message": message}), 503
