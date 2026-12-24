import React, { useEffect, useState } from "react";
import { ActivityIndicator, Image, Pressable, Text, View } from "react-native";

import { fetchAuthImageDataUri } from "../../lib/authImage";
import styles from "../styles/PageImageViewStyle";

/** Margen alrededor del compás al hacer zoom, en proporción a la altura del pentagrama. */
const ZOOM_MARGIN = 0.8;
/** Al hacer zoom se ve al menos esta fracción del ancho de la página (contexto del compás). */
const MIN_WINDOW_FRACTION = 0.3;

/**
 * Ventana de la página que se muestra en un panel de `panel` px: la página entera,
 * o una zona alrededor de `box` (`[x0, y0, x1, y1]` en px de la página).
 * Devuelve la escala y el desplazamiento de la imagen dentro del panel.
 */
export function computeViewport(page, panel, box) {
  if (!box) {
    const scale = Math.min(panel.width / page.width, panel.height / page.height);
    return {
      scale,
      left: (panel.width - page.width * scale) / 2,
      top: (panel.height - page.height * scale) / 2,
    };
  }
  const [x0, y0, x1, y1] = box;
  const margin = (y1 - y0) * ZOOM_MARGIN;
  const windowWidth = Math.min(
    page.width,
    Math.max(x1 - x0 + 2 * margin, page.width * MIN_WINDOW_FRACTION)
  );
  const windowHeight = Math.max(y1 - y0 + 2 * margin, (windowWidth * panel.height) / panel.width);
  const scale = Math.min(panel.width / windowWidth, panel.height / windowHeight);
  // Se centra el compás en el panel.
  return {
    scale,
    left: panel.width / 2 - ((x0 + x1) / 2) * scale,
    top: panel.height / 2 - ((y0 + y1) / 2) * scale,
  };
}

/**
 * Imagen original de la partitura junto al editor. Con un compás seleccionado
 * (`box`) hace zoom sobre él y lo recuadra; si no, muestra la página entera.
 *
 * - path: ruta de la API de la imagen (protegida con JWT).
 * - page: `{ width, height }` de la imagen, en los píxeles de `box` (si se conoce).
 * - box: caja del compás seleccionado, o null.
 * - label: texto de la cabecera (p. ej. "Compás 21").
 * - pageIndex, pageCount, onChangePage: página mostrada (desde 0) de una partitura de varias.
 */
export default function PageImageView({
  path,
  page,
  box,
  label,
  pageIndex = 0,
  pageCount = 1,
  onChangePage,
}) {
  // Resultado de la última descarga, asociado a su ruta (como en AuthImage).
  const [loaded, setLoaded] = useState({ path: null, uri: null, failed: false });
  const { uri, failed } = loaded.path === path ? loaded : { uri: null, failed: false };
  // Tamaño leído de la imagen, asociado a su ruta (cambia al pasar de página).
  const [natural, setNatural] = useState({ path: null, size: null });
  const naturalSize = natural.path === path ? natural.size : null;
  const [panel, setPanel] = useState(null);
  const [wholePage, setWholePage] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchAuthImageDataUri(path)
      .then((dataUri) => !cancelled && setLoaded({ path, uri: dataUri, failed: false }))
      .catch(() => !cancelled && setLoaded({ path, uri: null, failed: true }));
    return () => {
      cancelled = true;
    };
  }, [path]);

  // Sin tamaño de página del motor (p. ej. Clarity), se lee de la propia imagen.
  useEffect(() => {
    if (page || !uri) return;
    Image.getSize(uri, (width, height) => setNatural({ path, size: { width, height } }));
  }, [page, uri, path]);

  const size = page || naturalSize;
  const activeBox = wholePage ? null : box;
  const viewport = size && panel ? computeViewport(size, panel, activeBox) : null;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerText} numberOfLines={1}>
          Original{pageCount > 1 ? ` · página ${pageIndex + 1} de ${pageCount}` : ""}
          {label ? ` · ${label}` : ""}
        </Text>
        {pageCount > 1 && (
          <>
            <Pressable
              style={styles.toggle}
              disabled={pageIndex === 0}
              onPress={() => onChangePage?.(pageIndex - 1)}
              accessibilityLabel="Página anterior"
            >
              <Text style={[styles.toggleText, pageIndex === 0 && styles.toggleDisabled]}>‹</Text>
            </Pressable>
            <Pressable
              style={styles.toggle}
              disabled={pageIndex >= pageCount - 1}
              onPress={() => onChangePage?.(pageIndex + 1)}
              accessibilityLabel="Página siguiente"
            >
              <Text
                style={[styles.toggleText, pageIndex >= pageCount - 1 && styles.toggleDisabled]}
              >
                ›
              </Text>
            </Pressable>
          </>
        )}
        {box && (
          <Pressable style={styles.toggle} onPress={() => setWholePage((value) => !value)}>
            <Text style={styles.toggleText}>{wholePage ? "Ver compás" : "Página entera"}</Text>
          </Pressable>
        )}
      </View>
      <View
        style={styles.panel}
        onLayout={(event) => {
          const { width, height } = event.nativeEvent.layout;
          setPanel({ width, height });
        }}
      >
        {failed ? (
          <Text style={styles.message}>Imagen no disponible</Text>
        ) : !uri || !viewport ? (
          <ActivityIndicator style={styles.spinner} color="#FFFFFF" />
        ) : (
          <>
            <Image
              source={{ uri }}
              style={{
                position: "absolute",
                left: viewport.left,
                top: viewport.top,
                width: size.width * viewport.scale,
                height: size.height * viewport.scale,
              }}
            />
            {activeBox && (
              <View
                pointerEvents="none"
                style={[
                  styles.highlight,
                  {
                    left: viewport.left + activeBox[0] * viewport.scale,
                    top: viewport.top + activeBox[1] * viewport.scale,
                    width: (activeBox[2] - activeBox[0]) * viewport.scale,
                    height: (activeBox[3] - activeBox[1]) * viewport.scale,
                  },
                ]}
              />
            )}
          </>
        )}
      </View>
    </View>
  );
}
