import React from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { sheetMeta, sheetName, sheetStatus, thumbnailPath } from "../../lib/sheetInfo";
import { colors, radius, shadow } from "../styles/theme";
import AuthImage from "./AuthImage";
import AppText from "./ui/AppText";
import Button from "./ui/Button";
import Icon from "./ui/Icon";
import IconButton from "./ui/IconButton";
import StatusChip from "./ui/StatusChip";

/**
 * Tarjeta de una partitura en la cuadrícula de la biblioteca (pantalla ancha):
 * miniatura de la primera página, nombre, detalles, estado y acciones.
 * `Interactive` envuelve cada botón (en web evita que un toque inicie el arrastre).
 */
/** Texto del botón del editor según el estado de la revisión. */
const EDIT_LABELS = { pending: "Revisar", reviewing: "Seguir corrigiendo" };

export default function SheetCard({
  sheet,
  active,
  onEdit,
  onOpenImage,
  onExport,
  onMore,
  Interactive = React.Fragment,
}) {
  const status = sheetStatus(sheet);
  const name = sheetName(sheet);
  const image = thumbnailPath(sheet);

  return (
    <View style={[styles.card, active && styles.cardActive]}>
      <Interactive>
        <Pressable
          onPress={image ? () => onOpenImage(image) : undefined}
          disabled={!image}
          accessibilityRole={image ? "button" : undefined}
          accessibilityLabel={image ? `Ver el original de ${name}` : undefined}
          style={styles.thumbArea}
        >
          {image ? (
            <AuthImage path={image} style={styles.page} resizeMode="cover" />
          ) : (
            <View style={[styles.page, styles.pageIcon]}>
              <Icon
                name={sheet.type === "audio" ? "music-note-outline" : "file-music-outline"}
                size={40}
                color={colors.primary}
              />
            </View>
          )}
        </Pressable>
      </Interactive>
      <View style={styles.body}>
        <View style={styles.titleRow}>
          <AppText variant="bodyStrong" numberOfLines={2} style={styles.title}>
            {name}
          </AppText>
          <Interactive>
            <IconButton
              icon="dots-horizontal"
              label={`Más opciones de ${name}`}
              onPress={onMore}
              size={36}
              color={colors.muted}
            />
          </Interactive>
        </View>
        <View style={styles.metaRow}>
          <AppText variant="small" muted numberOfLines={1} style={styles.meta}>
            {sheetMeta(sheet)}
          </AppText>
          <StatusChip label={status.label} tone={status.tone} />
        </View>
        {sheet.musicxml ? (
          <View style={styles.actions}>
            <Interactive>
              <Button
                title={EDIT_LABELS[status.key] || "Abrir editor"}
                icon="pencil-outline"
                size="sm"
                variant="secondary"
                onPress={onEdit}
                style={styles.editButton}
              />
            </Interactive>
            <Interactive>
              <IconButton
                icon="download-outline"
                label={`Exportar ${name}`}
                onPress={onExport}
                variant="outline"
                size={40}
                iconSize={20}
              />
            </Interactive>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    overflow: "hidden",
  },
  cardActive: { borderColor: colors.primary, ...shadow.floating },
  thumbArea: {
    height: 170,
    backgroundColor: colors.surfaceAlt,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    alignItems: "center",
    paddingTop: 16,
    overflow: "hidden",
  },
  page: {
    width: "62%",
    height: 190,
    backgroundColor: colors.paper,
    ...shadow.card,
  },
  pageIcon: { alignItems: "center", justifyContent: "center", height: 140, borderRadius: 6 },
  body: { padding: 14, gap: 8 },
  titleRow: { flexDirection: "row", alignItems: "flex-start", gap: 4 },
  title: { flex: 1 },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  meta: { flex: 1 },
  actions: { flexDirection: "row", gap: 8, marginTop: 4 },
  editButton: { flex: 1 },
});
