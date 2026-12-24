/**
 * Raíz de la aplicación: fuentes, navegación y ciclo de vida de la sesión
 * (comprobación inicial, renovación periódica del token y cierre por inactividad
 * o caducidad).
 *
 * Navegación (D15): una pila con las pestañas principales y, encima, el editor a
 * pantalla completa. Las pestañas se ven como barra inferior en el móvil y como
 * menú lateral en pantalla ancha (screens/components/AppNavigation.js).
 */
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, AppState, StyleSheet, View } from "react-native";
import { NavigationContainer } from "@react-navigation/native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createStackNavigator } from "@react-navigation/stack";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { useFonts } from "expo-font";
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from "@expo-google-fonts/inter";
import {
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
} from "@expo-google-fonts/plus-jakarta-sans";

import AppNavigation from "./screens/components/AppNavigation";
import useLayout from "./screens/components/ui/useLayout";
import AccountScreen from "./screens/js/AccountScreen";
import AudioScreen from "./screens/js/AudioScreen";
import ConversionsScreen from "./screens/js/ConversionsScreen";
import EditorScreen from "./screens/js/EditorScreen";
import HomeScreen from "./screens/js/HomeScreen";
import LoginScreen from "./screens/js/LoginScreen";
import PhotoConverter from "./screens/js/PhotoConverter";
import RegisterScreen from "./screens/js/RegisterScreen";
import { colors } from "./screens/styles/theme";
import {
  clearAuthSession,
  getAuthSession,
  isSessionStale,
  markAuthActivity,
  onAuthSessionCleared,
  refreshAuthSessionIfNeeded,
} from "./lib/authSession";
import { authFetch } from "./lib/http";
import { SessionContext } from "./lib/session";

const Stack = createStackNavigator();
const Tabs = createBottomTabNavigator();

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

/** Pestañas principales. «Photo» es la nueva conversión (botón central / «Nueva conversión»). */
function MainTabs() {
  const { wide } = useLayout();
  return (
    <Tabs.Navigator
      backBehavior="history"
      tabBar={(props) => <AppNavigation {...props} />}
      screenOptions={{ headerShown: false, tabBarPosition: wide ? "left" : "bottom" }}
    >
      <Tabs.Screen name="Home" component={HomeScreen} options={{ title: "Inicio" }} />
      <Tabs.Screen
        name="Conversions"
        component={ConversionsScreen}
        options={{ title: "Biblioteca" }}
      />
      <Tabs.Screen
        name="Photo"
        component={PhotoConverter}
        options={{ title: "Nueva conversión" }}
      />
      <Tabs.Screen name="Audio" component={AudioScreen} options={{ title: "Audio a partitura" }} />
      <Tabs.Screen name="Account" component={AccountScreen} options={{ title: "Cuenta" }} />
    </Tabs.Navigator>
  );
}

export default function App() {
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
  });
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

  const session = useMemo(() => ({ email: user, signOut: clearAuthSession }), [user]);

  // Si las fuentes no cargan se sigue con las del sistema.
  if (loading || (!fontsLoaded && !fontError)) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <GestureHandlerRootView
      style={styles.root}
      onTouchStart={handleActivity}
      onMouseMove={handleActivity}
    >
      <SafeAreaProvider>
        <SessionContext.Provider value={session}>
          {/* Cambiar la key al iniciar/cerrar sesión reinicia la navegación en la pantalla adecuada. */}
          <NavigationContainer
            key={user ? "logged-in" : "logged-out"}
            documentTitle={{
              formatter: (options) => (options?.title ? `${options.title} · EasyTunr` : "EasyTunr"),
            }}
          >
            {/* cardStyle flex: 1 limita cada pantalla a la altura de la ventana; sin él, en web
                la pila deja crecer la pantalla con su contenido (el editor con la partitura). */}
            <Stack.Navigator
              screenOptions={{
                headerShown: false,
                cardStyle: { flex: 1, backgroundColor: colors.bg },
              }}
            >
              {user ? (
                <>
                  <Stack.Screen name="Main" component={MainTabs} />
                  <Stack.Screen
                    name="Editor"
                    component={EditorScreen}
                    options={{ title: "Editor" }}
                  />
                </>
              ) : (
                <>
                  <Stack.Screen name="Login" options={{ title: "Iniciar sesión" }}>
                    {(props) => <LoginScreen {...props} onLoginSuccess={handleLoginSuccess} />}
                  </Stack.Screen>
                  <Stack.Screen
                    name="Register"
                    component={RegisterScreen}
                    options={{ title: "Crear cuenta" }}
                  />
                </>
              )}
            </Stack.Navigator>
          </NavigationContainer>
        </SessionContext.Provider>
      </SafeAreaProvider>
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
    backgroundColor: colors.bg,
  },
});
