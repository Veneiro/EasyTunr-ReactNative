import React, { useState } from "react";

import { apiUrl } from "../../lib/api";
import { saveAuthSession } from "../../lib/authSession";
import LoginScreenView from "../views/LoginScreenView";

/** Inicio de sesión. Al tener éxito guarda el token y avisa a App.js con `onLoginSuccess`. */
export default function LoginScreen({ navigation, onLoginSuccess }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleLogin = async () => {
    if (submitting) return;
    setErrorMessage("");
    setSubmitting(true);
    try {
      const response = await fetch(apiUrl("/login"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await response.json();
      if (!response.ok) {
        setErrorMessage(data.message || "No se pudo iniciar sesión.");
        setSubmitting(false);
        return;
      }
      await saveAuthSession(data.token, data.token_expires_in_seconds);
      // Al iniciar sesión App.js cambia de navegación y esta pantalla se desmonta.
      onLoginSuccess(data.email);
    } catch {
      setErrorMessage("No se pudo conectar con el servidor.");
      setSubmitting(false);
    }
  };

  return (
    <LoginScreenView
      email={email}
      setEmail={setEmail}
      password={password}
      setPassword={setPassword}
      errorMessage={errorMessage}
      submitting={submitting}
      handleLogin={handleLogin}
      navigation={navigation}
    />
  );
}
