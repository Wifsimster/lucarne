import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { SpatialNavigationView, type SpatialNavigationNodeRef } from 'react-tv-space-navigation';
import type { PlexItem } from '@lucarne/plex';
import { episodeCaption } from '../format';
import { layout, ux } from '../theme';
import { FocusGroup } from './FocusGroup';
import MediaCard, { cardHeight, cardSize } from './MediaCard';
import { rowEndPadding } from './MediaRow';

export const EPISODE_PAGE = 24;
export const EPISODE_LOOKAHEAD = 4;
const DRAW_DISTANCE_CARDS = 3;
const LEADING_CARDS = 0;
const RAIL_OVERLAP = layout.focusInset * 2;
const VARIANT = 'resume';

export const EPISODE_RAIL_HEIGHT = cardHeight(VARIANT, 1) + RAIL_OVERLAP;

export const pageFor = (index: number): number =>
  Math.max(1, Math.ceil((index + 1 + EPISODE_LOOKAHEAD) / EPISODE_PAGE)) * EPISODE_PAGE;

interface EpisodeRailProps {
  episodes: readonly PlexItem[];
  initialIndex: number;
  onSelect: (item: PlexItem) => void;
  onLongSelect?: (item: PlexItem) => void;
  onFocusEpisode: (item: PlexItem) => void;
  isEntering: () => boolean;
  testID?: string;
}

export default function EpisodeRail({
  episodes,
  initialIndex,
  onSelect,
  onLongSelect,
  onFocusEpisode,
  isEntering,
  testID,
}: EpisodeRailProps) {
  const list = useRef<FlashListRef<PlexItem>>(null);
  const size = cardSize(VARIANT);
  const step = ux(size.width + size.gap);
  const [shown, setShown] = useState(() => pageFor(initialIndex));
  const shownRef = useRef(shown);
  shownRef.current = shown;
  const nodes = useRef(new Map<number, SpatialNavigationNodeRef | null>());
  const total = episodes.length;
  const totalRef = useRef(total);
  totalRef.current = total;

  useEffect(() => {
    setShown((count) => Math.max(count, pageFor(initialIndex)));
  }, [initialIndex]);

  useEffect(() => {
    if (initialIndex > 0 && isEntering())
      list.current?.scrollToOffset({ offset: initialIndex * step, animated: false });
  }, [initialIndex, step, isEntering]);

  const focusIndex = useCallback(
    (index: number, item: PlexItem) => {
      const redirect = isEntering() && index !== initialIndex && nodes.current.get(initialIndex);
      onFocusEpisode(item);
      if (redirect) {
        void Promise.resolve().then(() => redirect.focus());
        return;
      }
      list.current?.scrollToOffset({ offset: Math.max(0, index - LEADING_CARDS) * step, animated: true });
      if (index >= shownRef.current - EPISODE_LOOKAHEAD && shownRef.current < totalRef.current) {
        setShown((count) => count + EPISODE_PAGE);
      }
    },
    [onFocusEpisode, isEntering, initialIndex, step],
  );

  const renderItem = useCallback(
    ({ item, index }: { item: PlexItem; index: number }) => (
      <MediaCard
        item={item}
        variant={VARIANT}
        onSelect={onSelect}
        onLongSelect={onLongSelect}
        onFocus={() => focusIndex(index, item)}
        focusRef={(node) => {
          nodes.current.set(index, node);
        }}
        captionOf={episodeCaption}
        titleLines={1}
        testID={testID ? `${testID}-${index}` : undefined}
      />
    ),
    [onSelect, onLongSelect, focusIndex, testID],
  );

  return (
    <View style={styles.rail} testID={testID ? `${testID}-rail` : undefined}>
      <FocusGroup>
        <SpatialNavigationView direction="horizontal">
          <FlashList
            ref={list}
            horizontal
            data={episodes.slice(0, shown) as PlexItem[]}
            renderItem={renderItem}
            keyExtractor={(item) => item.ratingKey}
            drawDistance={step * DRAW_DISTANCE_CARDS}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.content}
            style={styles.list}
          />
        </SpatialNavigationView>
      </FocusGroup>
    </View>
  );
}

const styles = StyleSheet.create({
  rail: {
    height: ux(EPISODE_RAIL_HEIGHT),
  },
  content: {
    paddingLeft: ux(layout.content.x),
    paddingRight: ux(rowEndPadding(VARIANT)),
    paddingVertical: ux(layout.focusInset),
  },
  list: {
    width: '100%',
    height: ux(EPISODE_RAIL_HEIGHT),
  },
});
