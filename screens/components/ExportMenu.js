import React from "react";

import ExportFormats from "./ExportFormats";
import AppText from "./ui/AppText";
import Sheet from "./ui/Sheet";

/**
 * Menú para elegir el formato de exportación (PDF, MIDI o MusicXML): hoja inferior
 * en el móvil y diálogo en pantalla ancha. Sus props salen de `useScoreExport().menuProps`.
 */
export default function ExportMenu({ visible, name, busyFormat, onSelect, onClose }) {
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title="Exportar"
      subtitle={name}
      locked={Boolean(busyFormat)}
    >
      <ExportFormats onSelect={onSelect} busyFormat={busyFormat} />
      <AppText variant="caption" muted>
        Se exporta la última versión guardada.
      </AppText>
    </Sheet>
  );
}
