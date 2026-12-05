import React, { useState } from "react";

import { apiUrl } from "../../lib/api";
import { notify } from "../../lib/notify";
import RegisterScreenView from "../views/RegisterScreenView";

/** Registro de usuario. Al terminar lleva al login. */
export default function RegisterScreen({ navigation }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  const handleRegister = async () => {
    setErrorMessage("");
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
    }
  };

  return (
    <RegisterScreenView
      email={email}
      setEmail={setEmail}
      password={password}
      setPassword={setPassword}
      errorMessage={errorMessage}
      handleRegister={handleRegister}
      navigation={navigation}
    />
  );
}
