/**
 * Fichas de diseño de la app (rediseño de dic 2026, ver docs/memoria/diseno-interfaz.md §3).
 *
 * Todos los colores de texto cumplen el contraste WCAG 2.2 AA (≥ 4,5:1) sobre el
 * fondo en el que se usan; los colores de estado van siempre con un texto.
 */
import { Platform } from "react-native";

export const colors = {
  // Fondos y superficies
  bg: "#F7F4FD",
  surface: "#FFFFFF",
  surfaceAlt: "#F1ECFD",
  paper: "#FDFCF8",
  // Texto
  text: "#1E1538",
  muted: "#5B4E7A",
  subtle: "#9C90BC",
  // Marca
  primary: "#6D4AF0",
  primaryDark: "#5E3CD6",
  primaryText: "#4B2FC4",
  primarySoft: "#EEE8FF",
  accent: "#B48CFF",
  // Tinta: menú lateral, cabecera del editor, paneles oscuros
  ink: "#1F1640",
  inkSoft: "#2A2050",
  inkText: "#CFC4EE",
  inkMuted: "#BDB1E2",
  // Bordes
  border: "#E4DCF7",
  borderStrong: "#D6CAF7",
  divider: "#EFEAFB",
  // Estados
  success: "#2F8F82",
  successText: "#1F6F64",
  successSoft: "#E2F4F1",
  warning: "#E8A23A",
  warningText: "#8A5300",
  warningSoft: "#FFF1DC",
  danger: "#C93A6B",
  dangerText: "#A42A55",
  dangerSoft: "#FCE6EE",
  dangerBorder: "#F2B8CB",
  white: "#FFFFFF",
  overlay: "rgba(31, 22, 64, 0.5)",
};

/** Familias cargadas en App.js con expo-font (una por peso, como pide Android). */
export const fonts = {
  heading: "PlusJakartaSans_800ExtraBold",
  headingBold: "PlusJakartaSans_700Bold",
  regular: "Inter_400Regular",
  medium: "Inter_500Medium",
  semibold: "Inter_600SemiBold",
  bold: "Inter_700Bold",
};

/** Escala tipográfica. Úsese con `<AppText variant="…">` (screens/components/ui/AppText.js). */
export const type = {
  display: { fontFamily: fonts.heading, fontSize: 28, lineHeight: 34, letterSpacing: -0.5 },
  title: { fontFamily: fonts.heading, fontSize: 24, lineHeight: 30, letterSpacing: -0.3 },
  heading: { fontFamily: fonts.headingBold, fontSize: 19, lineHeight: 25 },
  subheading: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 22 },
  body: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22 },
  bodyStrong: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 22 },
  small: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 19 },
  smallStrong: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 19 },
  label: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18 },
  overline: {
    fontFamily: fonts.semibold,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.7,
    textTransform: "uppercase",
  },
  caption: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 16 },
};

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, xxxl: 32 };

export const radius = { sm: 10, md: 12, lg: 16, xl: 20, xxl: 24, pill: 999 };

/** Sombra solo para lo que flota (botón de escanear, menús, diálogos). */
export const shadow = {
  floating: Platform.select({
    web: { boxShadow: "0 10px 24px rgba(30, 21, 56, 0.18)" },
    default: {
      shadowColor: "#1E1538",
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.18,
      shadowRadius: 16,
      elevation: 6,
    },
  }),
  card: Platform.select({
    web: { boxShadow: "0 4px 14px rgba(30, 21, 56, 0.08)" },
    default: {
      shadowColor: "#1E1538",
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: 0.08,
      shadowRadius: 8,
      elevation: 2,
    },
  }),
};

/** A partir de este ancho: menú lateral y maquetas de escritorio. */
export const WIDE_BREAKPOINT = 1024;
/** Tamaño mínimo de lo que se toca (Apple HIG: 44 pt). */
export const TOUCH_TARGET = 44;
