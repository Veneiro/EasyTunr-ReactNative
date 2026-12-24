import React from "react";
import { StyleSheet, View } from "react-native";

import { sheetMeta, sheetName, sheetStatus, thumbnailPath } from "../../lib/sheetInfo";
import { colors } from "../styles/theme";
import ExportFormats from "./ExportFormats";
import SheetThumb from "./SheetThumb";
import AppText from "./ui/AppText";
import ListRow from "./ui/ListRow";
import Sheet from "./ui/Sheet";
import StatusChip from "./ui/StatusChip";
import useLayout from "./ui/useLayout";

/**
 * Acciones de una partitura de la biblioteca: exportar (los tres formatos a la
 * vista), revisar en el editor, ver el original y eliminar.
 */
export default function SheetActions({
  sheet,
  onClose,
  onEdit,
  onViewOriginal,
  onExport,
  busyFormat,
  onDelete,
}) {
  const { wide } = useLayout();
  if (!sheet) return <Sheet visible={false} onClose={onClose} />;
  const status = sheetStatus(sheet);
  const hasScore = Boolean(sheet.musicxml);

  return (
    <Sheet visible onClose={onClose} locked={Boolean(busyFormat)}>
      <View style={styles.head}>
        <SheetThumb sheet={sheet} width={40} height={50} />
        <View style={styles.headText}>
          <AppText variant="subheading" numberOfLines={2}>
            {sheetName(sheet)}
          </AppText>
          <AppText variant="small" muted numberOfLines={1}>
            {sheetMeta(sheet)}
          </AppText>
        </View>
        <StatusChip label={status.label} tone={status.tone} />
      </View>
      {hasScore && (
        <>
          <AppText variant="overline" muted style={styles.section}>
            Exportar y compartir
          </AppText>
          <ExportFormats
            onSelect={onExport}
            busyFormat={busyFormat}
            layout={wide ? "list" : "tiles"}
          />
        </>
      )}
      <View style={styles.rows}>
        {hasScore && (
          <ListRow
            icon="pencil-outline"
            title="Revisar y corregir"
            subtitle="Abre el editor"
            onPress={onEdit}
          />
        )}
        {thumbnailPath(sheet) && (
          <ListRow
            icon="eye-outline"
            title="Ver original"
            subtitle="La foto o la página que subiste"
            onPress={onViewOriginal}
          />
        )}
        <ListRow
          icon="trash-can-outline"
          title="Eliminar"
          subtitle="Se borran también sus archivos y versiones"
          onPress={onDelete}
          danger
          last
        />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: 12, paddingRight: 44 },
  headText: { flex: 1, minWidth: 0, gap: 2 },
  section: { marginTop: 6 },
  rows: {
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    marginHorizontal: -4,
    marginTop: 4,
  },
});
