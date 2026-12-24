import { useWindowDimensions } from "react-native";

import { WIDE_BREAKPOINT } from "../../styles/theme";

/**
 * Maqueta según el ancho de la ventana: `wide` (menú lateral, columnas) a partir
 * de WIDE_BREAKPOINT, o la del móvil por debajo.
 */
export default function useLayout() {
  const { width, height } = useWindowDimensions();
  return { width, height, wide: width >= WIDE_BREAKPOINT };
}
