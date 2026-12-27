import React, { useCallback, useRef } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { DefaultFocus, SpatialNavigationView } from 'react-tv-space-navigation';
import type { PlexItem } from '@lucarne/plex';
import type { CardVariant } from '../format';
import { useMotionPreference } from '../accessibility/AccessibilityProvider';
import { colors, layout, motion, space, textStyle, typeScale, ux } from '../theme';
import { focusPace } from '../utils/focusPace';
import { FocusGroup } from './FocusGroup';
import MediaCard, { cardHeight, cardSize } from './MediaCard';

const DRAW_DISTANCE_CARDS = 3;
const LEADING_CARDS = 1;
export const ROW_OVERLAP = layout.focusInset * 2;

export const rowEndPadding = (variant: CardVariant): number => layout.content.x - cardSize(variant).gap;

export const mediaRowHeight = (variant: CardVariant, titleLines?: number): number =>
  layout.rowGap + typeScale.rowTitle.lineHeight + cardHeight(variant, titleLines);

interface MediaRowProps {
  title: string;
  items: readonly PlexItem[];
  variant: CardVariant;
  onSelect: (item: PlexItem) => void;
  onLongSelect?: (item: PlexItem) => void;
  onFocusItem?: (item: PlexItem) => void;
  defaultFocus?: boolean;
  testID?: string;
  inset?: number;
  count?: string;
  titleLines?: number;
  virtualized?: boolean;
}

export default function MediaRow({
  title,
  items,
  variant,
  onSelect,
  onLongSelect,
  onFocusItem,
  defaultFocus,
  testID,
  inset = layout.content.x,
  count,
  titleLines,
  virtualized = true,
}: MediaRowProps) {
  const list = useRef<FlashListRef<PlexItem>>(null);
  const scroll = useRef<ScrollView>(null);
  const size = cardSize(variant);
  const step = ux(size.width + size.gap);
  const { reduced } = useMotionPreference();

  const focusIndex = useCallback(
    (index: number) => {
      const offset = Math.max(0, index - LEADING_CARDS) * step;
      const animated = !reduced && focusPace.gap() >= motion.rowScroll.fastMs;
      if (virtualized) list.current?.scrollToOffset({ offset, animated });
      else scroll.current?.scrollTo({ x: offset, y: 0, animated });
    },
    [step, virtualized, reduced],
  );

  const renderItem = useCallback(
    ({ item, index }: { item: PlexItem; index: number }) => {
      const cardNode = (
        <MediaCard
          item={item}
          variant={variant}
          onSelect={onSelect}
          onLongSelect={onLongSelect}
          onFocus={() => {
            focusIndex(index);
            onFocusItem?.(item);
          }}
          testID={testID ? `${testID}-${index}` : undefined}
          titleLines={titleLines}
        />
      );
      return <DefaultFocus enable={Boolean(defaultFocus) && index === 0}>{cardNode}</DefaultFocus>;
    },
    [variant, onSelect, onLongSelect, focusIndex, onFocusItem, defaultFocus, testID, titleLines],
  );

  const rowHeight = ux(cardHeight(variant, titleLines) + ROW_OVERLAP);
  const content = [styles.content, { paddingLeft: ux(inset), paddingRight: ux(rowEndPadding(variant)) }];

  return (
    <View style={styles.row} testID={testID ? `${testID}-row` : undefined}>
      <View style={[styles.heading, { paddingLeft: ux(inset) }]}>
        <Text style={styles.title} accessibilityRole="header">
          {title}
        </Text>
        {count ? <Text style={styles.count}>{count}</Text> : null}
      </View>
      <FocusGroup>
        <SpatialNavigationView direction="horizontal">
          {virtualized ? (
            <FlashList
              ref={list}
              horizontal
              data={items as PlexItem[]}
              renderItem={renderItem}
              keyExtractor={(item) => item.ratingKey}
              drawDistance={step * DRAW_DISTANCE_CARDS}
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={content}
              style={[styles.list, { height: rowHeight }]}
            />
          ) : (
            <ScrollView
              ref={scroll}
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={content}
              style={[styles.list, { height: rowHeight }]}>
              {items.map((item, index) => (
                <React.Fragment key={item.ratingKey}>{renderItem({ item, index })}</React.Fragment>
              ))}
            </ScrollView>
          )}
        </SpatialNavigationView>
      </FocusGroup>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    marginTop: ux(layout.rowGap - ROW_OVERLAP),
  },
  heading: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: ux(space.sm),
  },
  title: {
    ...textStyle('rowTitle'),
    color: colors.text,
    height: ux(typeScale.rowTitle.lineHeight),
  },
  count: {
    ...textStyle('meta'),
    color: colors.textMuted,
  },
  content: {
    paddingVertical: ux(layout.focusInset),
  },
  list: {
    width: '100%',
  },
});
