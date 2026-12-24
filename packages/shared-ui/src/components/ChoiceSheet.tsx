import React, { useCallback } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { SpatialNavigationRoot, SpatialNavigationScrollView, SpatialNavigationView } from 'react-tv-space-navigation';
import { useBackAction } from '../hooks/useBackAction';
import { colors, gradientStyle, motion, radius, space, textStyle, ux } from '../theme';
import Material from './Material';
import { useSheetMotion } from './SheetPresence';
import { TRACK_ROW_HEIGHT } from './TrackRow';

const SHEET_WIDTH = 1320;
const VISIBLE_ROWS = 5;
const FADE_HEIGHT = 56;
const COLUMN_GAP = 48;
const ROW_GAP = 8;
const LIST_HEIGHT = VISIBLE_ROWS * TRACK_ROW_HEIGHT + (VISIBLE_ROWS - 1) * ROW_GAP;

interface SheetColumnProps {
  title: string;
  testID: string;
  rowCount: number;
  focusedRow: number;
  footnote?: string | null;
  children: React.ReactNode;
}

export function SheetColumn({ title, testID, rowCount, focusedRow, footnote = null, children }: SheetColumnProps) {
  const moreBelow = focusedRow + VISIBLE_ROWS < rowCount;
  return (
    <View style={styles.column} testID={testID}>
      <Text style={styles.columnTitle} accessibilityRole="header">
        {title}
      </Text>
      <View style={styles.listBox}>
        <SpatialNavigationScrollView offsetFromStart={0} style={styles.list} testID={`${testID}-list`}>
          <SpatialNavigationView direction="vertical" style={styles.rows}>
            {children}
          </SpatialNavigationView>
        </SpatialNavigationScrollView>
        {moreBelow && (
          <View pointerEvents="none" style={[styles.fade, gradientStyle('sheetFade')]} testID={`${testID}-fade`} />
        )}
      </View>
      {footnote !== null && (
        <Text style={styles.footnote} testID={`${testID}-footnote`}>
          {footnote}
        </Text>
      )}
    </View>
  );
}

interface ChoiceSheetProps {
  title: string;
  onClose: () => void;
  active: boolean;
  art?: string | null;
  notice?: string | null;
  testID: string;
  prefix: string;
  children: React.ReactNode;
}

export default function ChoiceSheet({
  title,
  onClose,
  active,
  art = null,
  notice = null,
  testID,
  prefix,
  children,
}: ChoiceSheetProps) {
  const { value, slide } = useSheetMotion();
  useBackAction(
    useCallback(() => {
      onClose();
      return true;
    }, [onClose]),
    active,
  );
  const veilOpacity = Animated.multiply(value, motion.sheet.dim);
  const translateY = value.interpolate({ inputRange: [0, 1], outputRange: [ux(slide), 0] });

  return (
    <SpatialNavigationRoot isActive={active}>
      <View style={styles.layer} pointerEvents="box-none" testID={testID}>
        <Animated.View style={[styles.veil, { opacity: veilOpacity }]} testID={`${prefix}-veil`} />
        <Animated.View style={[styles.dock, { opacity: value, transform: [{ translateY }] }]} pointerEvents="box-none">
          <View style={styles.sheet}>
            <Material path={art} style={StyleSheet.absoluteFill} appear={false} />
            <View style={styles.body}>
              <Text style={styles.title} accessibilityRole="header">
                {title}
              </Text>
              {notice !== null && (
                <Text style={styles.notice} accessibilityLiveRegion="polite" testID={`${prefix}-notice`}>
                  {notice}
                </Text>
              )}
              <SpatialNavigationView direction="horizontal" style={styles.columns}>
                {children}
              </SpatialNavigationView>
            </View>
          </View>
        </Animated.View>
      </View>
    </SpatialNavigationRoot>
  );
}

const styles = StyleSheet.create({
  layer: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 30,
  },
  veil: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: colors.scrim,
  },
  dock: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheet: {
    width: ux(SHEET_WIDTH),
    borderRadius: ux(radius.xl),
    overflow: 'hidden',
  },
  body: {
    padding: ux(space.xl),
    gap: ux(space.md),
  },
  title: {
    ...textStyle('title'),
    color: colors.text,
  },
  notice: {
    ...textStyle('label'),
    color: colors.textMuted,
  },
  columns: {
    flexDirection: 'row',
    gap: ux(COLUMN_GAP),
  },
  column: {
    flex: 1,
    gap: ux(space.sm),
  },
  columnTitle: {
    ...textStyle('label'),
    color: colors.textMuted,
  },
  list: {
    height: ux(LIST_HEIGHT),
    flexBasis: ux(LIST_HEIGHT),
    flexGrow: 0,
    flexShrink: 0,
  },
  rows: {
    gap: ux(ROW_GAP),
    alignItems: 'stretch',
  },
  listBox: {
    height: ux(LIST_HEIGHT),
    overflow: 'hidden',
  },
  fade: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: ux(FADE_HEIGHT),
  },
  footnote: {
    ...textStyle('meta'),
    color: colors.textMuted,
  },
});
