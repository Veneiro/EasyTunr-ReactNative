import React from "react";
import {
  Modal,
  Platform,
  Pressable,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import DraggableFlatList, { ScaleDecorator } from "react-native-draggable-flatlist";
import {
  closestCenter,
  DndContext,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { arrayMove, rectSortingStrategy, SortableContext, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

import AnimatedEntrance from "../components/AnimatedEntrance";
import AuthImage from "../components/AuthImage";
import ExportMenu from "../components/ExportMenu";
import GradientBackground from "../components/GradientBackground";
import ScoreView from "../components/ScoreView.dom";
import styles from "../styles/ConversionsScreenStyle";

/** Columnas de la cuadrícula según el ancho de pantalla. */
const columnsForWidth = (width) => (width < 700 ? 1 : width < 1060 ? 2 : 3);

const sourcePath = (sheet) => `/uploads/sheets/${sheet.filename}`;

/**
 * En web, evita que pulsar un botón dentro de una tarjeta inicie el arrastre de
 * dnd-kit (que escucha `pointerdown` en toda la tarjeta). En nativo no hace falta.
 */
function NoDrag({ children }) {
  if (Platform.OS !== "web") {
    return children;
  }
  return (
    <div onPointerDown={(event) => event.stopPropagation()} style={{ display: "contents" }}>
      {children}
    </div>
  );
}

/** Contenido de una tarjeta de partitura (común a web y nativo). */
function SheetCard({ sheet, isActive, onOpenImage, onEdit, onExport, onDelete }) {
  const isPdf = sheet.filename?.toLowerCase().endsWith(".pdf");
  const versions = sheet.versions?.length || 0;

  return (
    <View style={isActive ? styles.cardActive : null}>
      <View style={styles.cardTopBar}>
        <NoDrag>
          <TouchableOpacity style={styles.deleteButton} onPress={() => onDelete(sheet)}>
            <Text style={styles.deleteButtonText}>x</Text>
          </TouchableOpacity>
        </NoDrag>
      </View>

      {sheet.type === "audio" || isPdf ? (
        <View style={styles.iconContainer}>
          <Text style={styles.icon}>{sheet.type === "audio" ? "🎵" : "📄"}</Text>
        </View>
      ) : (
        <NoDrag>
          <TouchableOpacity style={styles.image} onPress={() => onOpenImage(sourcePath(sheet))}>
            <AuthImage path={sourcePath(sheet)} style={styles.image} resizeMode="contain" />
          </TouchableOpacity>
        </NoDrag>
      )}

      <Text style={styles.cardTitle}>{sheet.name || sheet.filename}</Text>
      {versions > 0 && (
        <Text style={styles.cardSubtitle}>
          {versions === 1 ? "1 versión corregida" : `${versions} versiones corregidas`}
        </Text>
      )}

      <View style={styles.buttonContainer}>
        {sheet.musicxml && (
          <>
            <NoDrag>
              <TouchableOpacity style={styles.button} onPress={() => onEdit(sheet)}>
                <Text style={styles.buttonText}>Editar</Text>
              </TouchableOpacity>
            </NoDrag>
            <NoDrag>
              <TouchableOpacity style={styles.button} onPress={() => onExport(sheet)}>
                <Text style={styles.buttonText}>Exportar</Text>
              </TouchableOpacity>
            </NoDrag>
          </>
        )}
      </View>
    </View>
  );
}

/** Tarjeta arrastrable en web (dnd-kit). */
function WebSortableCard({ sheet, cardProps }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: sheet.sheet_key,
  });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.65 : 1,
    cursor: "grab",
    touchAction: "none",
  };

  return (
    <div ref={setNodeRef} style={style} {...attributes} {...listeners}>
      <View style={[styles.card, styles.cardWebGrid]}>
        <SheetCard sheet={sheet} isActive={isDragging} {...cardProps} />
      </View>
    </div>
  );
}

/** Cuadrícula para web: CSS grid + dnd-kit. */
function WebSheetGrid({ conversions, numColumns, onReorder, cardProps }) {
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } })
  );

  const handleDragEnd = ({ active, over }) => {
    if (!over || active.id === over.id) {
      return;
    }
    const oldIndex = conversions.findIndex((sheet) => sheet.sheet_key === active.id);
    const newIndex = conversions.findIndex((sheet) => sheet.sheet_key === over.id);
    if (oldIndex >= 0 && newIndex >= 0) {
      onReorder(arrayMove(conversions, oldIndex, newIndex));
    }
  };

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
      <SortableContext
        items={conversions.map((sheet) => sheet.sheet_key)}
        strategy={rectSortingStrategy}
      >
        <div
          style={{
            display: "grid",
            gridTemplateColumns: `repeat(${numColumns}, minmax(0, 1fr))`,
            gap: "12px",
            width: "100%",
          }}
        >
          {conversions.map((sheet) => (
            <WebSortableCard key={sheet.sheet_key} sheet={sheet} cardProps={cardProps} />
          ))}
        </div>
      </SortableContext>
    </DndContext>
  );
}

export default function ConversionsScreenView({
  conversions,
  selectedImage,
  onOpenImage,
  onCloseImage,
  onEdit,
  onExport,
  exportMenu,
  onDelete,
  onReorder,
}) {
  const { width } = useWindowDimensions();
  const numColumns = columnsForWidth(width);
  const cardProps = { onOpenImage, onEdit, onExport, onDelete };
  const title = <Text style={styles.title}>Partituras Convertidas</Text>;
  const emptyText = <Text style={styles.emptyText}>No hay partituras convertidas.</Text>;

  const renderNativeItem = ({ item, drag, isActive }) => (
    <ScaleDecorator>
      <Pressable
        style={[
          styles.card,
          numColumns === 1 && styles.cardSingle,
          numColumns === 2 && styles.cardCompact,
        ]}
        onLongPress={drag}
        delayLongPress={120}
        disabled={isActive}
      >
        <SheetCard sheet={item} isActive={isActive} {...cardProps} />
      </Pressable>
    </ScaleDecorator>
  );

  return (
    <GradientBackground>
      <View style={styles.container}>
        {Platform.OS === "web" ? (
          <div style={{ height: "calc(100vh - 120px)", overflowY: "auto", paddingBottom: 100 }}>
            <AnimatedEntrance delay={60}>
              {title}
              {conversions.length === 0 ? (
                emptyText
              ) : (
                <WebSheetGrid
                  conversions={conversions}
                  numColumns={numColumns}
                  onReorder={onReorder}
                  cardProps={cardProps}
                />
              )}
            </AnimatedEntrance>
          </div>
        ) : (
          <AnimatedEntrance delay={60} style={styles.nativeList}>
            <DraggableFlatList
              data={conversions}
              key={`${numColumns}-cols`}
              keyExtractor={(item) => item.sheet_key}
              renderItem={renderNativeItem}
              onDragEnd={({ data }) => onReorder(data)}
              numColumns={numColumns}
              columnWrapperStyle={numColumns > 1 ? styles.row : undefined}
              activationDistance={4}
              ListHeaderComponent={title}
              ListEmptyComponent={emptyText}
              contentContainerStyle={styles.nativeListContent}
              scrollEnabled={conversions.length > 0}
            />
          </AnimatedEntrance>
        )}

        {/* Precarga del editor: un ScoreView invisible descarga su código y compila
            Verovio mientras el usuario mira la biblioteca, así "Editar" abre antes. */}
        <View style={styles.editorPreload} pointerEvents="none">
          <ScoreView preload dom={{ style: { width: 1, height: 1 } }} />
        </View>

        <ExportMenu {...exportMenu} />

        <Modal visible={Boolean(selectedImage)} transparent animationType="fade">
          <View style={styles.modalContainer}>
            <TouchableOpacity style={styles.modalCloseButton} onPress={onCloseImage}>
              <Text style={styles.modalCloseText}>x</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.modalBackground}
              onPress={onCloseImage}
              activeOpacity={1}
            >
              {selectedImage && (
                <AuthImage
                  path={selectedImage}
                  style={styles.modalImage}
                  resizeMode="contain"
                  spinnerColor="#FFFFFF"
                />
              )}
            </TouchableOpacity>
          </View>
        </Modal>
      </View>
    </GradientBackground>
  );
}
