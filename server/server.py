"""Punto de entrada del backend de EasyTunr.

- Desarrollo: ``python server.py``
- Producción: ``gunicorn server:app`` (ver Dockerfile)
"""

import logging
import os

from flask import Flask
from flask_cors import CORS

from api import register_api
from config import CONVERSIONS_FOLDER, MIN_JWT_SECRET_LENGTH, env_bool, env_int, load_config
from extensions import bcrypt, jwt, mongo, tasks


def create_app():
    """Crea y configura la aplicación Flask (patrón *app factory*)."""
    app = Flask(__name__)
    app.config.update(load_config())
    os.makedirs(CONVERSIONS_FOLDER, exist_ok=True)

    if len(app.config["JWT_SECRET_KEY"]) < MIN_JWT_SECRET_LENGTH:
        app.logger.warning(
            "JWT_SECRET_KEY tiene %d caracteres; se recomiendan al menos %d.",
            len(app.config["JWT_SECRET_KEY"]),
            MIN_JWT_SECRET_LENGTH,
        )

    CORS(
        app,
        resources={r"/*": {"origins": "*"}},
        allow_headers=["Content-Type", "Authorization"],
        # Permite al cliente web leer el nombre de archivo de las descargas.
        expose_headers=["Content-Disposition"],
        methods=["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
    )
    mongo.init_app(app)
    bcrypt.init_app(app)
    jwt.init_app(app)
    register_api(app)

    # Las conversiones en curso murieron con el proceso anterior (ver services/tasks.py).
    tasks.setup()
    interrupted = tasks.fail_interrupted()
    if interrupted:
        app.logger.warning("%d conversiones quedaron interrumpidas por el reinicio.", interrupted)
    return app


logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s [%(name)s] %(message)s")
app = create_app()


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=env_int("PORT", 5000), debug=env_bool("FLASK_DEBUG"))
