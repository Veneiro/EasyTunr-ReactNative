/**
 * Raíz de la aplicación: navegación entre pantallas, cabecera y ciclo de vida
 * de la sesión (comprobación inicial, renovación periódica del token y cierre
 * por inactividad o caducidad).
 */
import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, AppState, StyleSheet, View } from "react-native";
import { NavigationContainer } from "@react-navigation/native";
import { createStackNavigator } from "@react-navigation/stack";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { Provider as PaperProvider } from "react-native-paper";

import AppHeader from "./screens/components/AppHeader";
import AudioScreen from "./screens/js/AudioScreen";
import ConversionsScreen from "./screens/js/ConversionsScreen";
import EditorScreen from "./screens/js/EditorScreen";
import HomeScreen from "./screens/js/HomeScreen";
import LoginScreen from "./screens/js/LoginScreen";
import PhotoConverter from "./screens/js/PhotoConverter";
import RegisterScreen from "./screens/js/RegisterScreen";
import { theme } from "./screens/styles/theme";
import {
  clearAuthSession,
  getAuthSession,
  isSessionStale,
  markAuthActivity,
  onAuthSessionCleared,
  refreshAuthSessionIfNeeded,
} from "./lib/authSession";
import { authFetch } from "./lib/http";

const Stack = createStackNavigator();

const SESSION_CHECK_INTERVAL_MS = 60 * 1000;

/** Recupera el email del usuario si hay una sesión guardada válida, o `null`. */
async function fetchCurrentUserEmail() {
  try {
    const response = await authFetch("/user");
    if (!response.ok) {
      await clearAuthSession();
      return null;
    }
    const data = await response.json();
    return data.email;
  } catch {
    // Sin sesión, sesión caducada o servidor inaccesible: se muestra el login.
    return null;
  }
}

/** Cierra la sesión si caducó o el usuario estuvo inactivo; si no, renueva el token. */
async function checkSession() {
  const session = await getAuthSession();
  if (!session.token) {
    return;
  }
  if (isSessionStale(session)) {
    await clearAuthSession();
    return;
  }
  await refreshAuthSessionIfNeeded(false);
}

export default function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const handleActivity = useCallback(() => {
    markAuthActivity().catch(() => {});
  }, []);

  // Sesión inicial.
  useEffect(() => {
    fetchCurrentUserEmail()
      .then(setUser)
      .finally(() => setLoading(false));
  }, []);

  // Cualquier cierre de sesión (logout, token caducado, 401...) vuelve al login.
  useEffect(() => onAuthSessionCleared(() => setUser(null)), []);

  // Comprobación periódica y al volver la app a primer plano.
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        handleActivity();
        checkSession();
      }
    });
    const timer = setInterval(checkSession, SESSION_CHECK_INTERVAL_MS);

    return () => {
      subscription.remove();
      clearInterval(timer);
    };
  }, [handleActivity]);

  const handleLoginSuccess = (email) => {
    setUser(email);
    handleActivity();
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
      </View>
    );
  }

  return (
    <GestureHandlerRootView
      style={styles.root}
      onTouchStart={handleActivity}
      onMouseMove={handleActivity}
    >
      <PaperProvider>
        {/* Cambiar la key al iniciar/cerrar sesión reinicia la navegación en la pantalla adecuada. */}
        <NavigationContainer key={user ? "logged-in" : "logged-out"}>
          <Stack.Navigator
            initialRouteName={user ? "Home" : "Login"}
            screenOptions={({ navigation }) => ({
              header: () => (
                <AppHeader navigation={navigation} user={user} onLogout={clearAuthSession} />
              ),
            })}
          >
            {user ? (
              <>
                <Stack.Screen name="Home" component={HomeScreen} />
                <Stack.Screen name="Audio" component={AudioScreen} />
                <Stack.Screen name="Photo" component={PhotoConverter} />
                <Stack.Screen name="Conversions" component={ConversionsScreen} />
                <Stack.Screen name="Editor" component={EditorScreen} />
              </>
            ) : (
              <>
                <Stack.Screen name="Login">
                  {(props) => <LoginScreen {...props} onLoginSuccess={handleLoginSuccess} />}
                </Stack.Screen>
                <Stack.Screen name="Register" component={RegisterScreen} />
              </>
            )}
          </Stack.Navigator>
        </NavigationContainer>
      </PaperProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: theme.colors.bg,
  },
});
