"""Registro, inicio de sesión y gestión del token JWT."""

from flask import Blueprint, abort, current_app, jsonify, request
from flask_jwt_extended import create_access_token, jwt_required

from extensions import bcrypt, jwt, mongo
from services.users import get_current_user

auth_bp = Blueprint("auth", __name__)

MIN_PASSWORD_LENGTH = 6


@auth_bp.post("/register")
def register():
    email, password = _read_credentials()
    if len(password) < MIN_PASSWORD_LENGTH:
        return jsonify({"message": f"La contraseña debe tener al menos {MIN_PASSWORD_LENGTH} caracteres."}), 400
    if mongo.db.users.find_one({"email": email}):
        return jsonify({"message": "El usuario ya existe."}), 400

    hashed_password = bcrypt.generate_password_hash(password).decode("utf-8")
    mongo.db.users.insert_one({"email": email, "password": hashed_password})
    return jsonify({"message": "Usuario registrado correctamente."}), 201


@auth_bp.post("/login")
def login():
    email, password = _read_credentials()
    user = mongo.db.users.find_one({"email": email})
    # Mismo mensaje si el usuario no existe o la contraseña falla, para no revelar qué emails están registrados.
    if user is None or not bcrypt.check_password_hash(user["password"], password):
        return jsonify({"message": "Email o contraseña incorrectos."}), 401
    return jsonify(_token_response(user)), 200


@auth_bp.get("/user")
@jwt_required()
def get_user():
    user = get_current_user()
    return jsonify({"email": user["email"]}), 200


@auth_bp.post("/auth/refresh")
@jwt_required()
def refresh_access_token():
    """Emite un token nuevo a partir de uno todavía válido (el cliente lo llama antes de que caduque)."""
    user = get_current_user()
    return jsonify(_token_response(user)), 200


def _read_credentials():
    """Lee y valida ``email`` y ``password`` del cuerpo JSON (responde 400 si faltan)."""
    data = request.get_json(silent=True) or {}
    email = str(data.get("email") or "").strip().lower()
    password = str(data.get("password") or "")
    if not email or not password:
        abort(400, description="Email y contraseña son obligatorios.")
    return email, password


def _token_response(user):
    lifetime = current_app.config["JWT_ACCESS_TOKEN_EXPIRES"]
    return {
        "token": create_access_token(identity=str(user["_id"])),
        "email": user["email"],
        "token_expires_in_seconds": int(lifetime.total_seconds()),
    }


# --- Respuestas de error de flask-jwt-extended -------------------------------
# Se devuelven con el mismo formato {"message"} que el resto de la API, más un
# código "error" que el cliente puede usar para distinguir los casos.


@jwt.unauthorized_loader
def _missing_token(reason):
    return jsonify({"error": "authorization_required", "message": reason}), 401


@jwt.invalid_token_loader
def _invalid_token(reason):
    return jsonify({"error": "invalid_token", "message": reason}), 401


@jwt.expired_token_loader
def _expired_token(_header, _payload):
    return jsonify({"error": "token_expired", "message": "La sesión ha caducado."}), 401


@jwt.revoked_token_loader
def _revoked_token(_header, _payload):
    return jsonify({"error": "token_revoked", "message": "La sesión ha sido revocada."}), 401
