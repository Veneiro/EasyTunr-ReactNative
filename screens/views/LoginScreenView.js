import React from "react";
import { View } from "react-native";

import AuthLayout from "../components/AuthLayout";
import AppText from "../components/ui/AppText";
import Button from "../components/ui/Button";
import Notice from "../components/ui/Notice";
import TextField from "../components/ui/TextField";
import styles from "../styles/AuthScreenStyle";

export default function LoginScreenView({
  email,
  setEmail,
  password,
  setPassword,
  errorMessage,
  submitting,
  handleLogin,
  navigation,
}) {
  return (
    <AuthLayout>
      <AppText variant="title" accessibilityRole="header">
        Iniciar sesión
      </AppText>
      <TextField
        label="Correo electrónico"
        placeholder="tu@correo.com"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        textContentType="emailAddress"
        returnKeyType="next"
      />
      <TextField
        label="Contraseña"
        value={password}
        onChangeText={setPassword}
        secure
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="done"
        onSubmitEditing={handleLogin}
      />
      {errorMessage ? <Notice tone="error">{errorMessage}</Notice> : null}
      <Button title="Entrar" size="lg" onPress={handleLogin} loading={submitting} fullWidth />
      <View style={styles.switch}>
        <AppText muted>¿No tienes cuenta?</AppText>
        <Button
          title="Crear una"
          variant="ghost"
          size="sm"
          onPress={() => navigation.navigate("Register")}
        />
      </View>
    </AuthLayout>
  );
}
