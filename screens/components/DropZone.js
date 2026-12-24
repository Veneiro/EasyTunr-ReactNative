import React, { useState } from "react";
import { Platform, View } from "react-native";

/**
 * Zona donde soltar archivos arrastrados desde el ordenador (solo en web; en
 * nativo es un View normal). `children` recibe si hay algo encima: `(over) => …`.
 */
export default function DropZone({ onFiles, style, children }) {
  const [over, setOver] = useState(false);
  if (Platform.OS !== "web") {
    return <View style={style}>{children(false)}</View>;
  }
  const stop = (event) => {
    event.preventDefault();
    event.stopPropagation();
  };
  return (
    <div
      onDragOver={(event) => {
        stop(event);
        setOver(true);
      }}
      onDragLeave={(event) => {
        stop(event);
        setOver(false);
      }}
      onDrop={(event) => {
        stop(event);
        setOver(false);
        if (event.dataTransfer?.files?.length) onFiles(event.dataTransfer.files);
      }}
      style={{ display: "flex", flexDirection: "column" }}
    >
      <View style={style}>{children(over)}</View>
    </div>
  );
}
