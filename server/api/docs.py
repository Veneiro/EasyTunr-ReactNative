"""Comprobación de estado y documentación interactiva de la API (Swagger UI)."""

from flask import Blueprint, Response, jsonify

from .openapi import OPENAPI_SPEC

docs_bp = Blueprint("docs", __name__)

SWAGGER_UI_HTML = """<!DOCTYPE html>
<html lang="es">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>EasyTunr API</title>
    <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css" />
  </head>
  <body>
    <div id="swagger-ui"></div>
    <script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js"></script>
    <script>
      window.onload = () => {
        window.ui = SwaggerUIBundle({ url: "/openapi.json", dom_id: "#swagger-ui", deepLinking: true });
      };
    </script>
  </body>
</html>
"""


@docs_bp.get("/health")
def health():
    return jsonify({"status": "ok", "service": "easytunr-server"}), 200


@docs_bp.get("/openapi.json")
def openapi_json():
    return jsonify(OPENAPI_SPEC)


@docs_bp.get("/docs")
def swagger_ui():
    return Response(SWAGGER_UI_HTML, mimetype="text/html")
