import React from "react";
import { View } from "react-native";

import { passwordStrength } from "../../lib/passwordStrength";
import AuthLayout from "../components/AuthLayout";
import AppText from "../components/ui/AppText";
import Button from "../components/ui/Button";
import Notice from "../components/ui/Notice";
import TextField from "../components/ui/TextField";
import styles from "../styles/AuthScreenStyle";
import { colors } from "../styles/theme";

const LEVEL_COLORS = [colors.danger, colors.warning, colors.success];

/** Barra de tres tramos con la seguridad de la contraseña (orientativa). */
function StrengthMeter({ password }) {
  const { level, label } = passwordStrength(password);
  return (
    <View style={styles.meter} accessibilityLabel={`Seguridad de la contraseña: ${label}`}>
      <View style={styles.bars}>
        {[1, 2, 3].map((step) => (
          <View
            key={step}
            style={[
              styles.bar,
              { backgroundColor: level >= step ? LEVEL_COLORS[level - 1] : colors.border },
            ]}
          />
        ))}
      </View>
      <AppText variant="caption" muted>
        Mínimo 6 caracteres{password ? ` · ${label}` : ""}
      </AppText>
    </View>
  );
}

export default function RegisterScreenView({
  email,
  setEmail,
  password,
  setPassword,
  repeatPassword,
  setRepeatPassword,
  errorMessage,
  submitting,
  handleRegister,
  navigation,
}) {
  const mismatch = repeatPassword.length > 0 && repeatPassword !== password;
  return (
    <AuthLayout>
      <AppText variant="title" accessibilityRole="header">
        Crear cuenta
      </AppText>
      <AppText muted>
        Tu biblioteca se sincroniza entre el móvil y el ordenador con esta cuenta.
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
      />
      <View style={styles.group}>
        <TextField
          label="Contraseña"
          value={password}
          onChangeText={setPassword}
          secure
          autoComplete="new-password"
          textContentType="newPassword"
        />
        <StrengthMeter password={password} />
      </View>
      <TextField
        label="Repite la contraseña"
        value={repeatPassword}
        onChangeText={setRepeatPassword}
        secure
        autoComplete="new-password"
        error={mismatch ? "Las contraseñas no coinciden." : null}
        returnKeyType="done"
        onSubmitEditing={handleRegister}
      />
      {errorMessage ? <Notice tone="error">{errorMessage}</Notice> : null}
      <Button
        title="Crear cuenta"
        size="lg"
        onPress={handleRegister}
        loading={submitting}
        fullWidth
      />
      <View style={styles.switch}>
        <AppText muted>¿Ya tienes cuenta?</AppText>
        <Button
          title="Inicia sesión"
          variant="ghost"
          size="sm"
          onPress={() => navigation.navigate("Login")}
        />
      </View>
    </AuthLayout>
  );
}
