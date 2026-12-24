import React from "react";
import { Text } from "react-native";

import { colors, type } from "../../styles/theme";

/**
 * Texto con la escala tipográfica de la app.
 *
 * - variant: display | title | heading | subheading | body | bodyStrong | small |
 *   smallStrong | label | overline | caption (ver `type` en theme.js).
 * - color: color del texto (por defecto, el de texto; `muted` para el secundario).
 */
export default function AppText({ variant = "body", color, muted, center, style, ...props }) {
  return (
    <Text
      {...props}
      style={[
        type[variant],
        { color: color || (muted ? colors.muted : colors.text) },
        center && { textAlign: "center" },
        style,
      ]}
    />
  );
}
