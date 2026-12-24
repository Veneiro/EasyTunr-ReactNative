import React, { useState } from "react";

import { apiUrl } from "../../lib/api";
import { notify } from "../../lib/notify";
import { MIN_PASSWORD_LENGTH } from "../../lib/passwordStrength";
import RegisterScreenView from "../views/RegisterScreenView";

/** Registro de usuario. Al terminar lleva al login. */
export default function RegisterScreen({ navigation }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [repeatPassword, setRepeatPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleRegister = async () => {
    if (submitting) return;
    setErrorMessage("");
    // Comprobaciones en el cliente para no hacer esperar al usuario (el servidor también valida).
    if (password.length < MIN_PASSWORD_LENGTH) {
      setErrorMessage(`La contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres.`);
      return;
    }
    if (password !== repeatPassword) {
      setErrorMessage("Las contraseñas no coinciden.");
      return;
    }
    setSubmitting(true);
    try {
      const response = await fetch(apiUrl("/register"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await response.json();
      if (!response.ok) {
        setErrorMessage(data.message || "No se pudo completar el registro.");
        return;
      }
      notify("Cuenta creada", "Ya puedes iniciar sesión.");
      navigation.navigate("Login");
    } catch {
      setErrorMessage("No se pudo conectar con el servidor.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <RegisterScreenView
      email={email}
      setEmail={setEmail}
      password={password}
      setPassword={setPassword}
      repeatPassword={repeatPassword}
      setRepeatPassword={setRepeatPassword}
      errorMessage={errorMessage}
      submitting={submitting}
      handleRegister={handleRegister}
      navigation={navigation}
    />
  );
}
