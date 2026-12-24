import React from 'react';
import { StyleSheet, View } from 'react-native';
import { copy } from '../copy';
import type { CardVariant } from '../format';
import { card, colors, layout, radius, space, typeScale, ux } from '../theme';
import { HERO_HEIGHT } from './HomeHero';
import { cardHeight, cardSize } from './MediaCard';
import { ROW_OVERLAP } from './MediaRow';

const PLACEHOLDER_COUNT = 8;
const GRID_ROWS = 2;
const ROW_TITLE_WIDTH = 240;
const BUTTON_WIDTH = 300;
const OVERLINE_WIDTH = 240;
const HERO_TITLE_WIDTH = 640;
const FACTS_WIDTH = 480;
const SUMMARY_WIDTH = layout.detail.textColumns * (layout.grid.column + layout.grid.gutter) - layout.grid.gutter;

type TextToken = 'label' | 'hero' | 'body' | 'rowTitle';

function SkeletonLine({ token, width }: { token: TextToken; width: number }) {
  const { fontSize, lineHeight } = typeScale[token];
  return (
    <View style={{ height: ux(lineHeight), justifyContent: 'center' }}>
      <View style={[styles.line, { width: ux(width), height: ux(fontSize) }]} />
    </View>
  );
}

function SkeletonText({ lines }: { lines: number }) {
  return (
    <>
      <SkeletonLine token="label" width={OVERLINE_WIDTH} />
      <SkeletonLine token="hero" width={HERO_TITLE_WIDTH} />
      <SkeletonLine token="label" width={FACTS_WIDTH} />
      <View>
        {Array.from({ length: lines }, (_, index) => (
          <SkeletonLine key={index} token="body" width={SUMMARY_WIDTH} />
        ))}
      </View>
    </>
  );
}

function SkeletonCards({ variant, inset, count }: { variant: CardVariant; inset: number; count: number }) {
  const size = cardSize(variant);
  return (
    <View style={[styles.cards, { paddingLeft: ux(inset) }]}>
      {Array.from({ length: count }, (_, index) => (
        <View
          key={index}
          style={[styles.card, { width: ux(size.width), height: ux(size.height), marginRight: ux(size.gap) }]}
        />
      ))}
    </View>
  );
}

interface SkeletonRowProps {
  variant: CardVariant;
  inset?: number;
  count?: number;
  titleLines?: number;
}

export function SkeletonRow({
  variant,
  inset = layout.content.x,
  count = PLACEHOLDER_COUNT,
  titleLines,
}: SkeletonRowProps) {
  return (
    <View style={styles.row} testID="skeleton-row">
      <View style={{ paddingLeft: ux(inset) }}>
        <SkeletonLine token="rowTitle" width={ROW_TITLE_WIDTH} />
      </View>
      <View style={{ height: ux(cardHeight(variant, titleLines) + ROW_OVERLAP) }}>
        <SkeletonCards variant={variant} inset={inset} count={count} />
      </View>
    </View>
  );
}

const loadingProps = {
  accessible: true,
  accessibilityLabel: copy.loading,
  accessibilityRole: 'progressbar',
  testID: 'loading',
} as const;

const HOME_VARIANTS: readonly CardVariant[] = ['resume', 'landscape'];

export function SkeletonHome() {
  return (
    <View style={styles.screen} {...loadingProps}>
      <View style={styles.hero}>
        <SkeletonText lines={layout.hero.summaryLines} />
      </View>
      {HOME_VARIANTS.map((variant) => (
        <SkeletonRow key={variant} variant={variant} />
      ))}
    </View>
  );
}

export function SkeletonGrid() {
  return (
    <View style={styles.screen} {...loadingProps}>
      {Array.from({ length: GRID_ROWS }, (_, index) => (
        <View key={index} style={styles.gridRow}>
          <SkeletonCards variant="poster" inset={layout.content.x} count={PLACEHOLDER_COUNT} />
        </View>
      ))}
    </View>
  );
}

export function SkeletonDetail({ bottom }: { bottom: number }) {
  return (
    <View style={[styles.detail, { paddingBottom: ux(bottom) }]} {...loadingProps}>
      <SkeletonText lines={layout.detail.summaryLines} />
      <View style={styles.button} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    overflow: 'hidden',
  },
  hero: {
    height: ux(HERO_HEIGHT),
    paddingHorizontal: ux(layout.content.x),
    paddingBottom: ux(space.xl),
    justifyContent: 'flex-end',
    gap: ux(space.sm),
  },
  detail: {
    ...StyleSheet.absoluteFillObject,
    paddingHorizontal: ux(layout.content.x),
    justifyContent: 'flex-end',
    gap: ux(space.md),
  },
  button: {
    width: ux(BUTTON_WIDTH),
    height: ux(layout.buttonHeight),
    marginTop: ux(space.xs),
    borderRadius: ux(radius.lg),
    backgroundColor: colors.surface,
  },
  row: {
    marginTop: ux(layout.rowGap - ROW_OVERLAP),
  },
  gridRow: {
    height: ux(cardHeight('poster') + layout.focusInset),
  },
  cards: {
    flexDirection: 'row',
    paddingTop: ux(layout.focusInset),
    overflow: 'hidden',
  },
  line: {
    backgroundColor: colors.surface,
    borderRadius: ux(radius.sm),
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: ux(card.radius),
  },
});
