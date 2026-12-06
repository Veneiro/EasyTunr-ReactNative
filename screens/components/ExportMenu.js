import React from "react";
import { ActivityIndicator, Modal, Pressable, Text, View } from "react-native";

import { EXPORT_FORMATS } from "../../lib/exportFormats";
import styles from "../styles/ExportMenuStyle";
import { theme } from "../styles/theme";

/**
 * Menú para elegir el formato de exportación (PDF, MIDI o MusicXML).
 * Sus props salen de `useScoreExport().menuProps`.
 */
export default function ExportMenu({ visible, name, busyFormat, onSelect, onClose }) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        {/* Pressable interior: que un toque en la tarjeta no la cierre. */}
        <Pressable style={styles.card} onPress={() => {}}>
          <Text style={styles.title}>Exportar</Text>
          {name ? (
            <Text style={styles.subtitle} numberOfLines={1}>
              {name}
            </Text>
          ) : null}
          {EXPORT_FORMATS.map((item) => {
            const busy = busyFormat === item.format;
            return (
              <Pressable
                key={item.format}
                style={[styles.option, busyFormat && !busy && styles.optionDisabled]}
                disabled={Boolean(busyFormat)}
                onPress={() => onSelect(item.format)}
                accessibilityRole="button"
                accessibilityLabel={`Exportar en ${item.label}`}
              >
                <View style={styles.optionText}>
                  <Text style={styles.optionLabel}>{item.label}</Text>
                  <Text style={styles.optionDescription}>{item.description}</Text>
                </View>
                {busy && <ActivityIndicator color={theme.colors.primary} />}
              </Pressable>
            );
          })}
          <Text style={styles.note}>Se exporta la última versión guardada.</Text>
          <Pressable
            style={styles.cancel}
            onPress={onClose}
            disabled={Boolean(busyFormat)}
            accessibilityRole="button"
          >
            <Text style={styles.cancelText}>Cancelar</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
