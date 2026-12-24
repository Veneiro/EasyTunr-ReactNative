import React from "react";
import { ActivityIndicator, Modal, Platform, Pressable, View } from "react-native";
import DraggableFlatList, { ScaleDecorator } from "react-native-draggable-flatlist";
import {
  closestCenter,
  DndContext,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  arrayMove,
  rectSortingStrategy,
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

import AuthImage from "../components/AuthImage";
import ExportMenu from "../components/ExportMenu";
import ScoreView from "../components/ScoreView.dom";
import SheetActions from "../components/SheetActions";
import SheetCard from "../components/SheetCard";
import SheetRow from "../components/SheetRow";
import AppText from "../components/ui/AppText";
import Button from "../components/ui/Button";
import EmptyState from "../components/ui/EmptyState";
import FilterChips from "../components/ui/FilterChips";
import Icon from "../components/ui/Icon";
import IconButton from "../components/ui/IconButton";
import Notice from "../components/ui/Notice";
import PageTitle from "../components/ui/PageTitle";
import Screen from "../components/ui/Screen";
import TextField from "../components/ui/TextField";
import useLayout from "../components/ui/useLayout";
import styles from "../styles/ConversionsScreenStyle";
import { colors } from "../styles/theme";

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

/** Elemento arrastrable en web (dnd-kit): tarjeta en la cuadrícula o fila en la lista. */
function WebSortableItem({ sheet, render }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: sheet.sheet_key,
  });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.7 : 1,
    cursor: "grab",
    touchAction: "none",
    position: "relative",
    zIndex: isDragging ? 2 : 0,
  };
  return (
    <div ref={setNodeRef} style={style} {...attributes} {...listeners}>
      {render(sheet, isDragging)}
    </div>
  );
}

/** Biblioteca en web: cuadrícula CSS (pantalla ancha) o lista, ordenables con dnd-kit. */
function WebSheets({ sheets, grid, canReorder, onReorder, render }) {
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } })
  );
  const containerStyle = grid
    ? {
        display: "grid",
        gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))",
        gap: "18px",
        width: "100%",
      }
    : {
        display: "flex",
        flexDirection: "column",
        borderRadius: 16,
        overflow: "hidden",
        border: `1px solid ${colors.border}`,
      };

  if (!canReorder) {
    return (
      <div style={containerStyle}>
        {sheets.map((sheet) => (
          <div key={sheet.sheet_key}>{render(sheet, false)}</div>
        ))}
      </div>
    );
  }

  const handleDragEnd = ({ active, over }) => {
    if (!over || active.id === over.id) {
      return;
    }
    const oldIndex = sheets.findIndex((sheet) => sheet.sheet_key === active.id);
    const newIndex = sheets.findIndex((sheet) => sheet.sheet_key === over.id);
    if (oldIndex >= 0 && newIndex >= 0) {
      onReorder(arrayMove(sheets, oldIndex, newIndex));
    }
  };

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
      <SortableContext
        items={sheets.map((sheet) => sheet.sheet_key)}
        strategy={grid ? rectSortingStrategy : verticalListSortingStrategy}
      >
        <div style={containerStyle}>
          {sheets.map((sheet) => (
            <WebSortableItem key={sheet.sheet_key} sheet={sheet} render={render} />
          ))}
        </div>
      </SortableContext>
    </DndContext>
  );
}

function Stat({ value, label, color }) {
  return (
    <View style={styles.stat}>
      <AppText variant="title" color={color}>
        {value}
      </AppText>
      <AppText variant="small" muted>
        {label}
      </AppText>
    </View>
  );
}

export default function ConversionsScreenView({
  sheets,
  counts,
  loading,
  error,
  query,
  onQueryChange,
  filter,
  onFilterChange,
  canReorder,
  onReorder,
  onEdit,
  onExport,
  exportMenu,
  actionsFor,
  onOpenActions,
  onCloseActions,
  onExportFormat,
  busyFormat,
  onViewOriginal,
  onDelete,
  selectedImage,
  onOpenImage,
  onCloseImage,
  onNewConversion,
}) {
  const { wide, width } = useLayout();
  const isWeb = Platform.OS === "web";

  const filterOptions = [
    { value: "all", label: `Todas · ${counts.total}` },
    { value: "pending", label: `Sin revisar · ${counts.pending}` },
    { value: "reviewing", label: `En corrección · ${counts.reviewing}` },
    { value: "corrected", label: `Corregidas · ${counts.corrected}` },
    ...(counts.audio > 0 ? [{ value: "audio", label: `Audio · ${counts.audio}` }] : []),
  ];
  const reorderHint = canReorder
    ? wide
      ? "Arrastra las tarjetas para cambiar el orden."
      : "Mantén pulsada una partitura para cambiar el orden."
    : "Quita la búsqueda y los filtros para cambiar el orden.";

  const search = (
    <TextField
      placeholder="Buscar por nombre"
      accessibilityLabel="Buscar partituras"
      value={query}
      onChangeText={onQueryChange}
      autoCapitalize="none"
      autoCorrect={false}
      returnKeyType="search"
      leftIcon={<Icon name="magnify" size={20} color={colors.muted} />}
      style={wide ? styles.searchWide : null}
    />
  );

  const header = (
    <View style={styles.header}>
      {wide ? (
        <PageTitle title="Biblioteca" subtitle={counts.total > 0 ? reorderHint : null}>
          {counts.total > 0 && search}
        </PageTitle>
      ) : (
        <View style={styles.phoneTitle}>
          <AppText variant="display" accessibilityRole="header">
            Biblioteca
          </AppText>
          <IconButton
            icon="plus"
            label="Nueva conversión"
            onPress={onNewConversion}
            variant="soft"
          />
        </View>
      )}
      {error ? <Notice tone="error">{error}</Notice> : null}
      {counts.total > 0 && (
        <>
          {wide && (
            <View style={styles.stats}>
              <Stat value={counts.total} label="partituras" color={colors.text} />
              <Stat value={counts.pending} label="sin revisar" color={colors.warningText} />
              <Stat value={counts.reviewing} label="en corrección" color={colors.primaryText} />
              <Stat value={counts.corrected} label="corregidas" color={colors.successText} />
              <Stat value={counts.audio} label="de audio" color={colors.primaryText} />
            </View>
          )}
          {!wide && search}
          <FilterChips options={filterOptions} value={filter} onChange={onFilterChange} />
          {!wide && (
            <AppText variant="caption" muted>
              {reorderHint}
            </AppText>
          )}
        </>
      )}
    </View>
  );

  const empty = loading ? (
    <ActivityIndicator color={colors.primary} style={styles.spinner} />
  ) : counts.total === 0 && !error ? (
    <EmptyState
      title="Aún no hay partituras"
      text="Escanea una hoja con la cámara o sube un PDF. En un par de minutos podrás corregirla y exportarla."
    >
      <Button title="Nueva conversión" icon="plus" size="lg" onPress={onNewConversion} />
    </EmptyState>
  ) : sheets.length === 0 && counts.total > 0 ? (
    <AppText muted center style={styles.noResults}>
      Ninguna partitura coincide con la búsqueda.
    </AppText>
  ) : null;

  const renderCard = (sheet, active) => (
    <SheetCard
      sheet={sheet}
      active={active}
      onEdit={() => onEdit(sheet)}
      onOpenImage={onOpenImage}
      onExport={() => onExport(sheet)}
      onMore={() => onOpenActions(sheet)}
      Interactive={NoDrag}
    />
  );
  const renderRow = (sheet, active, last) => (
    <SheetRow
      sheet={sheet}
      active={active}
      last={last}
      onPress={sheet.musicxml ? () => onEdit(sheet) : () => onOpenActions(sheet)}
      onMore={() => onOpenActions(sheet)}
    />
  );

  let content;
  if (isWeb) {
    content = (
      <Screen maxWidth={wide ? 1280 : undefined} safeTop={!wide}>
        {header}
        {empty ||
          (sheets.length > 0 && (
            <WebSheets
              sheets={sheets}
              grid={wide}
              canReorder={canReorder}
              onReorder={onReorder}
              render={(sheet, active) =>
                wide
                  ? renderCard(sheet, active)
                  : renderRow(sheet, active, sheet === sheets[sheets.length - 1])
              }
            />
          ))}
      </Screen>
    );
  } else {
    // Nativo: la lista arrastrable es el propio scroll de la pantalla.
    const columns = wide ? Math.max(2, Math.floor((width - 248 - 80) / 250)) : 1;
    content = (
      <Screen scroll={false} safeTop={!wide} contentStyle={styles.nativeContent}>
        <DraggableFlatList
          data={sheets}
          key={`${columns}-cols`}
          keyExtractor={(item) => item.sheet_key}
          numColumns={columns}
          columnWrapperStyle={columns > 1 ? styles.columnRow : undefined}
          activationDistance={4}
          onDragEnd={({ data }) => onReorder(data)}
          ListHeaderComponent={header}
          ListEmptyComponent={empty}
          contentContainerStyle={styles.nativeList}
          renderItem={({ item, drag, isActive }) => (
            <ScaleDecorator>
              {columns > 1 ? (
                <Pressable
                  style={styles.nativeCard}
                  onLongPress={canReorder ? drag : undefined}
                  delayLongPress={200}
                >
                  {renderCard(item, isActive)}
                </Pressable>
              ) : (
                <View style={styles.nativeRow}>
                  <SheetRow
                    sheet={item}
                    active={isActive}
                    framed
                    onPress={item.musicxml ? () => onEdit(item) : () => onOpenActions(item)}
                    onLongPress={canReorder ? drag : undefined}
                    onMore={() => onOpenActions(item)}
                  />
                </View>
              )}
            </ScaleDecorator>
          )}
        />
      </Screen>
    );
  }

  return (
    <View style={styles.root}>
      {content}

      {/* Precarga del editor: un ScoreView invisible descarga su código y compila
          Verovio mientras el usuario mira la biblioteca, así «Revisar» abre antes. */}
      <View style={styles.editorPreload} pointerEvents="none">
        <ScoreView preload dom={{ style: { width: 1, height: 1 } }} />
      </View>

      <SheetActions
        sheet={actionsFor}
        onClose={onCloseActions}
        onEdit={() => onEdit(actionsFor)}
        onViewOriginal={onViewOriginal}
        onExport={onExportFormat}
        busyFormat={busyFormat}
        onDelete={onDelete}
      />
      <ExportMenu {...exportMenu} />

      <Modal
        visible={Boolean(selectedImage)}
        transparent
        animationType="fade"
        onRequestClose={onCloseImage}
      >
        <View style={styles.viewer}>
          {selectedImage && (
            <AuthImage
              path={selectedImage}
              style={styles.viewerImage}
              resizeMode="contain"
              spinnerColor={colors.white}
            />
          )}
          <IconButton
            icon="close"
            label="Cerrar la imagen"
            onPress={onCloseImage}
            variant="onDark"
            style={styles.viewerClose}
          />
        </View>
      </Modal>
    </View>
  );
}
