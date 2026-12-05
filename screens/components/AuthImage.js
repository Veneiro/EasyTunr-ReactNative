import React, { useEffect, useState } from "react";
import { ActivityIndicator, Image, StyleSheet, Text, View } from "react-native";

import { fetchAuthImageDataUri } from "../../lib/authImage";

/**
 * `<Image>` para archivos protegidos por JWT (ver lib/authImage.js).
 * Muestra un indicador mientras carga y un aviso si falla.
 */
export default function AuthImage({ path, style, spinnerColor, ...imageProps }) {
  // Resultado de la última descarga, asociado a su ruta: si `path` cambia, el
  // resultado anterior deja de valer y se vuelve a mostrar el indicador.
  const [loaded, setLoaded] = useState({ path: null, uri: null, failed: false });
  const current = loaded.path === path ? loaded : { uri: null, failed: false };

  useEffect(() => {
    let cancelled = false;
    fetchAuthImageDataUri(path)
      .then((uri) => !cancelled && setLoaded({ path, uri, failed: false }))
      .catch(() => !cancelled && setLoaded({ path, uri: null, failed: true }));
    return () => {
      cancelled = true;
    };
  }, [path]);

  if (!current.uri) {
    return (
      <View style={[style, styles.placeholder]}>
        {current.failed ? (
          <Text style={styles.errorText}>Imagen no disponible</Text>
        ) : (
          <ActivityIndicator color={spinnerColor} />
        )}
      </View>
    );
  }

  return <Image {...imageProps} source={{ uri: current.uri }} style={style} />;
}

const styles = StyleSheet.create({
  placeholder: {
    alignItems: "center",
    justifyContent: "center",
  },
  errorText: {
    color: "#9CA3AF",
    fontSize: 12,
  },
});
