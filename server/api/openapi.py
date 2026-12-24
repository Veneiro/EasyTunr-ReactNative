"""Especificación OpenAPI 3 de la API (se sirve en /openapi.json y se visualiza en /docs).

Mantener sincronizada con las rutas de este paquete al añadir o cambiar endpoints.
"""


def _json(schema_name):
    """Contenido JSON que referencia un esquema de ``components.schemas``."""
    return {"application/json": {"schema": {"$ref": f"#/components/schemas/{schema_name}"}}}


def _response(description, schema_name=None):
    response = {"description": description}
    if schema_name:
        response["content"] = _json(schema_name)
    return response


def _path_param(name):
    return {"name": name, "in": "path", "required": True, "schema": {"type": "string"}}


def _multipart(required, properties):
    schema = {"type": "object", "required": required, "properties": properties}
    return {"required": True, "content": {"multipart/form-data": {"schema": schema}}}


_AUTH = [{"bearerAuth": []}]
_BINARY = {"type": "string", "format": "binary"}
_ERROR_401 = _response("Token ausente, inválido o caducado", "Error")
_ERROR_404 = _response("No encontrado", "Error")

OPENAPI_SPEC = {
    "openapi": "3.0.3",
    "info": {
        "title": "EasyTunr API",
        "version": "0.2.0",
        "description": "Autenticación, subida de partituras y conversión a MusicXML.",
    },
    "servers": [{"url": "http://localhost:5000", "description": "Local"}],
    "components": {
        "securitySchemes": {"bearerAuth": {"type": "http", "scheme": "bearer", "bearerFormat": "JWT"}},
        "schemas": {
            "Error": {
                "type": "object",
                "properties": {
                    "message": {"type": "string"},
                    "error": {"type": "string", "description": "Código de error (solo en errores de JWT)"},
                },
            },
            "Message": {"type": "object", "properties": {"message": {"type": "string"}}},
            "Credentials": {
                "type": "object",
                "required": ["email", "password"],
                "properties": {
                    "email": {"type": "string", "format": "email"},
                    "password": {"type": "string", "minLength": 6},
                },
            },
            "Token": {
                "type": "object",
                "properties": {
                    "token": {"type": "string"},
                    "email": {"type": "string"},
                    "token_expires_in_seconds": {"type": "integer"},
                },
            },
            "User": {"type": "object", "properties": {"email": {"type": "string"}}},
            "Sheet": {
                "type": "object",
                "properties": {
                    "sheet_key": {"type": "string"},
                    "type": {"type": "string", "enum": ["omr", "audio"]},
                    "name": {"type": "string"},
                    "filename": {"type": "string", "description": "Archivo original (imagen, PDF o audio)"},
                    "musicxml": {"type": "string"},
                    "omr": {"type": "string", "description": "Metadatos de la conversión OMR"},
                    "audio": {"type": "string"},
                    "engine": {"type": "string", "description": "Motor OMR que la generó (copisteria, clarity-omr)"},
                    "reading": {"type": "string", "description": "Cajas y confianza por símbolo (solo copisteria)"},
                    "pages": {
                        "type": "array",
                        "items": {"type": "string"},
                        "description": "Imágenes de las páginas convertidas de un PDF, en orden",
                    },
                    "skipped_pages": {
                        "type": "array",
                        "items": {"type": "integer"},
                        "description": "Páginas del PDF (desde 1) que el motor no pudo leer y se saltaron",
                    },
                    "versions": {
                        "type": "array",
                        "description": "Versiones corregidas por el usuario, de la más antigua a la más reciente",
                        "items": {"$ref": "#/components/schemas/ScoreVersion"},
                    },
                    "created_at": {"type": "string"},
                    "review": {"$ref": "#/components/schemas/Review"},
                },
            },
            "Review": {
                "type": "object",
                "nullable": True,
                "description": (
                    "Estado de la revisión que calcula el editor: sin abrir (null) → «Sin revisar»; abierta con"
                    " avisos → «En corrección»; sin avisos → «Corregida»"
                ),
                "properties": {
                    "opened_at": {"type": "string", "format": "date-time"},
                    "updated_at": {"type": "string", "format": "date-time"},
                    "warnings": {"type": "integer", "description": "Avisos sin resolver en la versión guardada"},
                    "dismissed": {
                        "type": "array",
                        "items": {"type": "string"},
                        "description": "Avisos descartados por el usuario, como «<compás>:<tipo>» (p. ej. «12:length»)",
                    },
                },
            },
            "ReviewUpdate": {
                "type": "object",
                "required": ["warnings"],
                "properties": {
                    "warnings": {"type": "integer", "minimum": 0},
                    "dismissed": {"type": "array", "items": {"type": "string"}},
                },
            },
            "ScoreVersion": {
                "type": "object",
                "properties": {"musicxml": {"type": "string"}, "saved_at": {"type": "string", "format": "date-time"}},
            },
            "Score": {
                "type": "object",
                "properties": {
                    "sheet_key": {"type": "string"},
                    "name": {"type": "string"},
                    "engine": {"type": "string"},
                    "version": {"type": "integer", "description": "0 = salida del OMR; 1..n = versiones guardadas"},
                    "musicxml": {"type": "string"},
                    "original_musicxml": {
                        "type": "string",
                        "nullable": True,
                        "description": "Salida original del OMR si hay versiones guardadas (null si version = 0)",
                    },
                    "confidence": {
                        "type": "object",
                        "nullable": True,
                        "description": (
                            "Confianza por compás (solo copisteria): barra, caja y símbolos de cada compás, y en qué"
                            " página está (page: índice en images; pages: tamaño de cada página)"
                        ),
                    },
                    "images": {
                        "type": "array",
                        "items": {"type": "string"},
                        "description": "Imágenes de las páginas, en orden (las cajas de confidence van en sus píxeles)",
                    },
                    "review": {"$ref": "#/components/schemas/Review"},
                },
            },
            "SheetList": {
                "type": "object",
                "properties": {"sheets": {"type": "array", "items": {"$ref": "#/components/schemas/Sheet"}}},
            },
            "ConversionStatus": {
                "type": "object",
                "required": ["task_id", "status"],
                "properties": {
                    "task_id": {"type": "string"},
                    "status": {"type": "string", "enum": ["pending", "processing", "completed", "failed"]},
                    "message": {"type": "string"},
                    "result": {"type": "object", "properties": {"musicxml_url": {"type": "string"}}},
                    "progress": {
                        "type": "object",
                        "description": "Páginas convertidas de un PDF de varias páginas",
                        "properties": {"done": {"type": "integer"}, "total": {"type": "integer"}},
                    },
                },
            },
            "Health": {
                "type": "object",
                "properties": {"status": {"type": "string"}, "service": {"type": "string"}},
            },
        },
    },
    "paths": {
        "/health": {
            "get": {"summary": "Estado del servicio", "responses": {"200": _response("Servicio activo", "Health")}}
        },
        "/register": {
            "post": {
                "summary": "Registrar usuario",
                "requestBody": {"required": True, "content": _json("Credentials")},
                "responses": {
                    "201": _response("Usuario creado", "Message"),
                    "400": _response("Datos inválidos o usuario existente", "Error"),
                },
            }
        },
        "/login": {
            "post": {
                "summary": "Iniciar sesión",
                "requestBody": {"required": True, "content": _json("Credentials")},
                "responses": {
                    "200": _response("Token emitido", "Token"),
                    "401": _response("Credenciales incorrectas", "Error"),
                },
            }
        },
        "/user": {
            "get": {
                "summary": "Perfil del usuario autenticado",
                "security": _AUTH,
                "responses": {"200": _response("Usuario", "User"), "401": _ERROR_401, "404": _ERROR_404},
            }
        },
        "/auth/refresh": {
            "post": {
                "summary": "Renovar el token de acceso",
                "security": _AUTH,
                "responses": {"200": _response("Token nuevo", "Token"), "401": _ERROR_401},
            }
        },
        "/upload/photo": {
            "post": {
                "summary": "Convertir imagen o PDF de partitura a MusicXML (asíncrono)",
                "security": _AUTH,
                "requestBody": _multipart(["photo"], {"photo": _BINARY, "name": {"type": "string"}}),
                "responses": {
                    "202": _response("Conversión iniciada", "ConversionStatus"),
                    "400": _response("Archivo ausente o formato no soportado", "Error"),
                    "401": _ERROR_401,
                },
            }
        },
        "/upload/audio": {
            "post": {
                "summary": "Convertir melodía grabada a MusicXML (asíncrono)",
                "security": _AUTH,
                "requestBody": _multipart(["audio"], {"audio": _BINARY}),
                "responses": {
                    "202": _response("Conversión iniciada", "ConversionStatus"),
                    "400": _response("Archivo ausente", "Error"),
                    "401": _ERROR_401,
                },
            }
        },
        "/conversion_status/{task_id}": {
            "get": {
                "summary": "Estado de una conversión",
                "security": _AUTH,
                "parameters": [_path_param("task_id")],
                "responses": {"200": _response("Estado", "ConversionStatus"), "401": _ERROR_401, "404": _ERROR_404},
            }
        },
        "/sheets": {
            "get": {
                "summary": "Partituras del usuario",
                "security": _AUTH,
                "responses": {"200": _response("Listado", "SheetList"), "401": _ERROR_401},
            }
        },
        "/sheets/reorder": {
            "patch": {
                "summary": "Reordenar partituras",
                "security": _AUTH,
                "requestBody": {
                    "required": True,
                    "content": {
                        "application/json": {
                            "schema": {
                                "type": "object",
                                "properties": {"sheet_keys": {"type": "array", "items": {"type": "string"}}},
                            }
                        }
                    },
                },
                "responses": {
                    "200": _response("Orden actualizado", "SheetList"),
                    "400": _response("Cuerpo inválido", "Error"),
                    "401": _ERROR_401,
                },
            }
        },
        "/sheets/{sheet_key}": {
            "delete": {
                "summary": "Eliminar una partitura y sus archivos",
                "security": _AUTH,
                "parameters": [_path_param("sheet_key")],
                "responses": {"200": _response("Eliminada", "Message"), "401": _ERROR_401, "404": _ERROR_404},
            }
        },
        "/sheets/{sheet_key}/score": {
            "get": {
                "summary": "MusicXML vigente de una partitura (última versión guardada o salida del OMR)",
                "security": _AUTH,
                "parameters": [_path_param("sheet_key")],
                "responses": {"200": _response("Partitura", "Score"), "401": _ERROR_401, "404": _ERROR_404},
            }
        },
        "/sheets/{sheet_key}/musicxml": {
            "put": {
                "summary": (
                    "Guardar el MusicXML corregido como versión nueva (no modifica la salida del OMR) y, si se"
                    " manda, el estado de la revisión. Si el MusicXML no cambia, no se crea versión"
                ),
                "security": _AUTH,
                "parameters": [_path_param("sheet_key")],
                "requestBody": {
                    "required": True,
                    "content": {
                        "application/json": {
                            "schema": {
                                "type": "object",
                                "required": ["musicxml"],
                                "properties": {
                                    "musicxml": {"type": "string"},
                                    "review": {"$ref": "#/components/schemas/ReviewUpdate"},
                                },
                            }
                        }
                    },
                },
                "responses": {
                    "200": _response("Versión guardada", "ScoreVersion"),
                    "400": _response("MusicXML ausente o inválido", "Error"),
                    "401": _ERROR_401,
                    "404": _ERROR_404,
                },
            }
        },
        "/sheets/{sheet_key}/review": {
            "put": {
                "summary": "Apuntar el estado de la revisión (al abrir el editor)",
                "security": _AUTH,
                "parameters": [_path_param("sheet_key")],
                "requestBody": {
                    "required": True,
                    "content": {"application/json": {"schema": {"$ref": "#/components/schemas/ReviewUpdate"}}},
                },
                "responses": {
                    "200": _response("Revisión guardada", "Message"),
                    "400": _response("Datos de la revisión inválidos", "Error"),
                    "401": _ERROR_401,
                    "404": _ERROR_404,
                },
            }
        },
        "/sheets/{sheet_key}/export/{format}": {
            "get": {
                "summary": "Exportar la versión vigente a MusicXML, MIDI o PDF (generado con Verovio)",
                "security": _AUTH,
                "parameters": [
                    _path_param("sheet_key"),
                    {
                        "name": "format",
                        "in": "path",
                        "required": True,
                        "schema": {"type": "string", "enum": ["musicxml", "midi", "pdf"]},
                    },
                ],
                "responses": {
                    "200": {
                        "description": "Archivo exportado (descarga con el nombre de la partitura)",
                        "content": {
                            "application/vnd.recordare.musicxml+xml": {"schema": _BINARY},
                            "audio/midi": {"schema": _BINARY},
                            "application/pdf": {"schema": _BINARY},
                        },
                    },
                    "400": _response("Formato desconocido", "Error"),
                    "401": _ERROR_401,
                    "404": _ERROR_404,
                    "500": _response("La partitura no se pudo exportar", "Error"),
                },
            }
        },
        "/uploads/sheets/{filename}": {
            "get": {
                "summary": "Descargar el archivo original (imagen, PDF o audio)",
                "security": _AUTH,
                "parameters": [_path_param("filename")],
                "responses": {"200": _response("Archivo"), "401": _ERROR_401, "404": _ERROR_404},
            }
        },
        "/uploads/conversions/{filename}": {
            "get": {
                "summary": "Descargar el MusicXML (original o una versión corregida)",
                "security": _AUTH,
                "parameters": [_path_param("filename")],
                "responses": {"200": _response("Archivo"), "401": _ERROR_401, "404": _ERROR_404},
            }
        },
    },
}
