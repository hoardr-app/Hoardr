import React, { useMemo, useRef, useState } from 'react';
import { Animated, PanResponder, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@shared/theme/ThemeProvider';
import { Text } from './Text';

// Drag-to-reorder for short lists (e.g. a tag category's values). Built on
// RN's PanResponder + Animated rather than a library: the popular
// drag-and-drop libs target Gesture Handler 2's API and we're on v3. Fine for
// tens of rows; it runs on the JS thread, so it's not meant for long lists.
//
// Rows have a fixed height so the drop index is simple arithmetic. Every row
// also exposes "move up/down" accessibility actions — dragging isn't usable
// with a screen reader.

export type ReorderableListProps<T> = {
  data: T[];
  keyExtractor: (item: T) => string;
  /** Spoken name of a row, e.g. its label. */
  itemLabel: (item: T) => string;
  renderItem: (item: T, index: number) => React.ReactNode;
  /** Called once per completed move, with the item's old and new index. */
  onReorder: (from: number, to: number) => void;
  rowHeight?: number;
  /** Lets a parent ScrollView disable scrolling while a row is dragged. */
  onDragActiveChange?: (active: boolean) => void;
};

/** Returns a copy of `list` with the element at `from` moved to `to`. */
export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  const next = [...list];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

export function ReorderableList<T>({
  data,
  keyExtractor,
  itemLabel,
  renderItem,
  onReorder,
  rowHeight = 52,
  onDragActiveChange,
}: ReorderableListProps<T>) {
  const [drag, setDrag] = useState<{ from: number; to: number } | null>(null);
  const dragY = useRef(new Animated.Value(0)).current;

  // PanResponder callbacks are created once per row; read live values via refs.
  const latest = useRef({ count: data.length, rowHeight, onReorder, onDragActiveChange });
  latest.current = { count: data.length, rowHeight, onReorder, onDragActiveChange };
  // Source of truth for the drop; `drag` state only drives rendering and may lag a frame.
  const dragRef = useRef<{ from: number; to: number } | null>(null);

  const offsetFor = (index: number) => {
    if (!drag || index === drag.from) return 0;
    if (drag.from < drag.to && index > drag.from && index <= drag.to) return -rowHeight;
    if (drag.from > drag.to && index >= drag.to && index < drag.from) return rowHeight;
    return 0;
  };

  return (
    <View style={{ height: rowHeight * data.length }}>
      {data.map((item, index) => (
        <Row
          key={keyExtractor(item)}
          index={index}
          label={itemLabel(item)}
          count={data.length}
          rowHeight={rowHeight}
          dragging={drag?.from === index}
          offset={offsetFor(index)}
          dragY={dragY}
          onStart={() => {
            dragRef.current = { from: index, to: index };
            setDrag(dragRef.current);
            latest.current.onDragActiveChange?.(true);
          }}
          onMove={dy => {
            const { count, rowHeight: h } = latest.current;
            const to = Math.max(0, Math.min(count - 1, index + Math.round(dy / h)));
            dragY.setValue(dy);
            if (dragRef.current && dragRef.current.to !== to) {
              dragRef.current = { ...dragRef.current, to };
              setDrag(dragRef.current);
            }
          }}
          onEnd={() => {
            const current = dragRef.current;
            dragRef.current = null;
            dragY.setValue(0);
            setDrag(null);
            latest.current.onDragActiveChange?.(false);
            if (current && current.from !== current.to) latest.current.onReorder(current.from, current.to);
          }}
          onMoveBy={delta => {
            const to = index + delta;
            if (to >= 0 && to < latest.current.count) latest.current.onReorder(index, to);
          }}>
          {renderItem(item, index)}
        </Row>
      ))}
    </View>
  );
}

type RowProps = {
  index: number;
  label: string;
  count: number;
  rowHeight: number;
  dragging: boolean;
  offset: number;
  dragY: Animated.Value;
  onStart: () => void;
  onMove: (dy: number) => void;
  onEnd: () => void;
  onMoveBy: (delta: number) => void;
  children: React.ReactNode;
};

function Row({ index, label, count, rowHeight, dragging, offset, dragY, onStart, onMove, onEnd, onMoveBy, children }: RowProps) {
  const theme = useTheme();
  const { t } = useTranslation('common');
  const handlers = useRef({ onStart, onMove, onEnd });
  handlers.current = { onStart, onMove, onEnd };

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        // Don't let a parent ScrollView steal the gesture mid-drag.
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => handlers.current.onStart(),
        onPanResponderMove: (_e, g) => handlers.current.onMove(g.dy),
        onPanResponderRelease: () => handlers.current.onEnd(),
        onPanResponderTerminate: () => handlers.current.onEnd(),
      }),
    [],
  );

  const actions = [
    ...(index > 0 ? [{ name: 'moveUp', label: t('reorder.moveUp') }] : []),
    ...(index < count - 1 ? [{ name: 'moveDown', label: t('reorder.moveDown') }] : []),
  ];

  return (
    <Animated.View
      accessible
      accessibilityLabel={t('reorder.rowLabel', { label, position: index + 1, count })}
      accessibilityActions={actions}
      onAccessibilityAction={e => onMoveBy(e.nativeEvent.actionName === 'moveUp' ? -1 : 1)}
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        top: index * rowHeight,
        height: rowHeight,
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.sm,
        zIndex: dragging ? 1 : 0,
        elevation: dragging ? 4 : 0,
        backgroundColor: dragging ? theme.colors.surface : 'transparent',
        transform: [{ translateY: dragging ? dragY : offset }],
      }}>
      <View
        {...panResponder.panHandlers}
        hitSlop={theme.spacing.sm}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{ width: 32, height: rowHeight, alignItems: 'center', justifyContent: 'center' }}>
        <Text color="secondary" variant="title">
          ≡
        </Text>
      </View>
      <View style={{ flex: 1 }}>{children}</View>
    </Animated.View>
  );
}
