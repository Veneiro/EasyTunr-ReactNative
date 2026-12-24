import React from "react";
import MaterialDesignIcons from "@react-native-vector-icons/material-design-icons";

import { colors } from "../../styles/theme";

/**
 * Icono de trazo (Material Design Icons, variantes «-outline» siempre que existan).
 * Es decorativo: quien lo usa en un botón sin texto pone la `accessibilityLabel`.
 */
export default function Icon({ name, size = 22, color = colors.text, style }) {
  return (
    <MaterialDesignIcons
      name={name}
      size={size}
      color={color}
      style={style}
      // Oculto a los lectores de pantalla: en web, el glifo de la fuente se colaría en el
      // nombre accesible del botón que lo contiene.
      aria-hidden
      accessibilityElementsHidden
      importantForAccessibility="no"
    />
  );
}
