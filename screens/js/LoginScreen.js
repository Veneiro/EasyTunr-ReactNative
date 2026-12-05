import React, { useState } from "react";

import { apiUrl } from "../../lib/api";
import { saveAuthSession } from "../../lib/authSession";
import LoginScreenView from "../views/LoginScreenView";

/** Inicio de sesión. Al tener éxito guarda el token y avisa a App.js con `onLoginSuccess`. */
export default function LoginScreen({ navigation, onLoginSuccess }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  const handleLogin = async () => {
    setErrorMessage("");
    try {
      const response = await fetch(apiUrl("/login"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await response.json();
      if (!response.ok) {
        setErrorMessage(data.message || "No se pudo iniciar sesión.");
        return;
      }
      await saveAuthSession(data.token, data.token_expires_in_seconds);
      onLoginSuccess(data.email);
    } catch {
      setErrorMessage("No se pudo conectar con el servidor.");
    }
  };

  return (
    <LoginScreenView
      email={email}
      setEmail={setEmail}
      password={password}
      setPassword={setPassword}
      errorMessage={errorMessage}
      handleLogin={handleLogin}
      navigation={navigation}
    />
  );
}
