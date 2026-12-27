import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Platform, StyleSheet, Text, View, type AccessibilityActionEvent } from 'react-native';
import { SpatialNavigationFocusableView, type SpatialNavigationNodeRef } from 'react-tv-space-navigation';
import type { PlexItem } from '@lucarne/plex';
import {
  cardAccessibleName,
  cardCaption,
  progressRatio,
  watchedPhrase,
  type CardCaption,
  type CardVariant,
} from '../format';
import { copy } from '../copy';
import { useContrastPreference } from '../accessibility/AccessibilityProvider';
import { isPlaceholder } from '../plex/placeholder';
import { useLanguageBadges } from '../plex/useLanguageBadges';
import { watchedState } from '../plex/watched';
import {
  card,
  colors,
  focus,
  layout,
  motion,
  SEMIBOLD_FAMILY,
  SHADOW_MARGIN,
  sheenImage,
  space,
  textStyle,
  typeScale,
  ux,
} from '../theme';
import FocusRing from './FocusRing';
import { useFocusGroup } from './FocusGroup';
import LanguageBadges from './LanguageBadges';
import PlexImage from './PlexImage';
import WatchedMark, { WATCHED_MARK_ROOM } from './WatchedMark';
import { focusPace } from '../utils/focusPace';
import { createOkHold } from '../utils/okHold';
import { useLift, useTrailing } from './useLift';

const POSTER_TITLE_LINES = 2;

const titleLines = (variant: CardVariant, lines?: number): number =>
  lines ?? (variant === 'poster' ? POSTER_TITLE_LINES : 1);
const titleToken = (variant: CardVariant) => (variant === 'poster' ? 'meta' : 'label');
const titleHeight = (variant: CardVariant, lines?: number): number =>
  typeScale[titleToken(variant)].lineHeight * titleLines(variant, lines);

export const captionHeight = (variant: CardVariant, lines?: number): number =>
  titleHeight(variant, lines) + typeScale.meta.lineHeight + space.xs;

const SIZES = { resume: card.resume, landscape: card.landscape, poster: card.poster } as const;

export const cardSize = (variant: CardVariant) => SIZES[variant];

export const cardHeight = (variant: CardVariant, lines?: number): number =>
  SIZES[variant].height + captionHeight(variant, lines);

const RING_OUTSET = focus.ringOffset + focus.ringWidth;
type ShadowKind = 'live' | 'image' | 'none';

const shadowKind = (): ShadowKind => focus.shadowFallback;

const SIDES = 2;

const SHADOW_IMAGES = {
  resume: require('../assets/images/shadow-resume.png'),
  landscape: require('../assets/images/shadow-landscape.png'),
  poster: require('../assets/images/shadow-poster.png'),
} as const;

const SCALES = { resume: focus.scale, landscape: focus.scaleLandscape, poster: focus.scalePoster } as const;

const RING_SCALE_STEP = 1000;

const ringScaleCap = (variant: CardVariant): number => {
  const half = SIZES[variant].height / 2;
  return Math.floor(((layout.focusInset + half) / (half + RING_OUTSET)) * RING_SCALE_STEP) / RING_SCALE_STEP;
};

export const focusScale = (variant: CardVariant, ring = false): number =>
  ring ? Math.min(SCALES[variant], ringScaleCap(variant)) : SCALES[variant];

export const captionShift = (variant: CardVariant, ring: boolean): number => {
  const scale = focusScale(variant, ring);
  return ((scale - 1) / 2) * SIZES[variant].height + (ring ? RING_OUTSET * scale : 0);
};

const webProps =
  Platform.OS === 'web'
    ? { tabIndex: -1 as const, onMouseDown: (event: { preventDefault: () => void }) => event.preventDefault() }
    : {};

const OPEN_ACTION = 'longpress';
const OPEN_ACTIONS = [{ name: OPEN_ACTION, label: copy.openDetail }];

const defaultCaption = (variant: CardVariant) => (item: PlexItem) => cardCaption(item, variant);

export const artPath = (item: PlexItem, variant: CardVariant): string | null => {
  if (variant === 'poster') return item.thumb;
  return item.type === 'movie' ? (item.art ?? item.thumb) : item.thumb;
};

interface MediaCardProps {
  item: PlexItem;
  variant: CardVariant;
  onSelect: (item: PlexItem) => void;
  onLongSelect?: (item: PlexItem) => void;
  onFocus?: () => void;
  onBlur?: () => void;
  focusRef?: React.Ref<SpatialNavigationNodeRef>;
  testID?: string;
  titleLines?: number;
  captionOf?: (item: PlexItem) => CardCaption;
}

interface CardBodyProps {
  item: PlexItem;
  variant: CardVariant;
  lines?: number;
  caption: CardCaption;
  badges: ReturnType<typeof useLanguageBadges>;
  isFocused: boolean;
  dimmed: boolean;
  pressRef: React.MutableRefObject<(() => void) | null>;
}

function CardBody({ item, variant, lines, caption, badges, isFocused, dimmed, pressRef }: CardBodyProps) {
  const size = SIZES[variant];
  const progress = progressRatio(item);
  const { watched, left } = watchedState(item);
  const { enhanced } = useContrastPreference();
  const shadow = shadowKind();
  const { lift, scale, fade } = useLift(isFocused, focusScale(variant, enhanced), pressRef, dimmed);
  const liveShadow = shadow === 'live';
  const trailing = useTrailing(isFocused, motion.focusOut.durationMs, liveShadow);
  const shift = lift.interpolate({ inputRange: [0, 1], outputRange: [0, ux(captionShift(variant, enhanced))] });

  return (
    <Animated.View collapsable={false} style={{ opacity: fade }}>
      <Animated.View
        collapsable={false}
        style={[styles.imageBox, { width: ux(size.width), height: ux(size.height), transform: [{ scale }] }]}
        testID={isFocused ? 'focus-lift' : undefined}>
        {liveShadow && (isFocused || trailing) && (
          <Animated.View
            collapsable={false}
            pointerEvents="none"
            style={[styles.liveShadow, { opacity: lift, borderRadius: ux(card.radius) }]}
          />
        )}
        {shadow === 'image' && (
          <Animated.Image
            source={SHADOW_IMAGES[variant]}
            resizeMode="stretch"
            accessible={false}
            style={[
              styles.shadowImage,
              {
                top: -ux(SHADOW_MARGIN),
                left: -ux(SHADOW_MARGIN),
                width: ux(size.width + SHADOW_MARGIN * SIDES),
                height: ux(size.height + SHADOW_MARGIN * SIDES),
                opacity: lift,
              },
            ]}
          />
        )}
        <View style={styles.clip}>
          <PlexImage path={artPath(item, variant)} width={size.width} height={size.height} lateFade />
          <LanguageBadges badges={badges} style={watched ? styles.badgesBesideMark : styles.badges} />
          <WatchedMark watched={watched} left={left} />
          {progress !== null && (
            <View style={styles.track}>
              <View style={[styles.fill, { width: `${Math.round(progress * 100)}%` }]} />
            </View>
          )}
          <Animated.View
            collapsable={false}
            pointerEvents="none"
            style={[styles.sheen, { height: ux(size.height * focus.sheen.height), opacity: lift }]}
          />
        </View>
        {isFocused && (
          <FocusRing
            radius={card.radius}
            width={enhanced ? focus.ringWidth : focus.border.width}
            outset={enhanced ? RING_OUTSET : focus.border.outset}
          />
        )}
      </Animated.View>
      <Animated.View
        collapsable={false}
        style={[styles.caption, { height: ux(captionHeight(variant, lines)), transform: [{ translateY: shift }] }]}>
        <Text
          numberOfLines={titleLines(variant, lines)}
          style={[textStyle(titleToken(variant)), isFocused ? styles.titleFocused : styles.titleIdle]}>
          {caption.title}
        </Text>
        <Animated.Text numberOfLines={1} style={[styles.detail, { opacity: lift }]}>
          {caption.detail}
        </Animated.Text>
      </Animated.View>
    </Animated.View>
  );
}

const MediaCard = React.memo(
  ({
    item,
    variant,
    onSelect,
    onLongSelect,
    onFocus,
    onBlur,
    focusRef,
    testID,
    titleLines: lines,
    captionOf,
  }: MediaCardProps) => {
    const [hold] = useState(createOkHold);
    const size = SIZES[variant];
    const badges = useLanguageBadges(item);
    const pressRef = useRef<(() => void) | null>(null);
    const group = useFocusGroup();
    const { enter, leave } = group;
    const owner = useRef({}).current;
    const handleFocus = useCallback(() => {
      focusPace.note();
      enter(owner);
      onFocus?.();
    }, [enter, owner, onFocus]);
    const handleBlur = useCallback(() => {
      hold.cancel();
      leave(owner);
      onBlur?.();
    }, [hold, leave, owner, onBlur]);
    useEffect(() => () => leave(owner), [leave, owner]);
    useEffect(() => hold.cancel, [hold, item.ratingKey]);
    const select = useCallback(() => {
      pressRef.current?.();
      if (onLongSelect)
        hold.press(
          () => onSelect(item),
          () => onLongSelect(item),
        );
      else onSelect(item);
    }, [hold, onSelect, onLongSelect, item]);
    const holdProps = onLongSelect
      ? {
          accessibilityActions: OPEN_ACTIONS,
          onAccessibilityAction: (event: AccessibilityActionEvent) => {
            if (event.nativeEvent.actionName === OPEN_ACTION) onLongSelect(item);
          },
        }
      : {};
    const caption = (captionOf ?? defaultCaption(variant))(item);
    const name = isPlaceholder(item) ? copy.loading : cardAccessibleName(caption, badges, watchedPhrase(item));

    return (
      <SpatialNavigationFocusableView
        ref={focusRef}
        onSelect={select}
        onFocus={handleFocus}
        onBlur={handleBlur}
        style={{ width: ux(size.width), marginRight: ux(size.gap) }}
        viewProps={{ testID, accessibilityLabel: name, ...holdProps, ...webProps }}>
        {({ isFocused }) => (
          <CardBody
            item={item}
            variant={variant}
            lines={lines}
            caption={caption}
            badges={badges}
            isFocused={isFocused}
            dimmed={group.active}
            pressRef={pressRef}
          />
        )}
      </SpatialNavigationFocusableView>
    );
  },
);

const styles = StyleSheet.create({
  imageBox: {
    borderRadius: ux(card.radius),
    backgroundColor: colors.surface,
  },
  clip: {
    flex: 1,
    overflow: 'hidden',
    borderRadius: ux(card.radius),
    backgroundColor: colors.surface,
  },
  liveShadow: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: colors.surface,
    shadowColor: focus.shadow.color,
    shadowOpacity: 1,
    shadowOffset: { width: 0, height: ux(focus.shadow.offsetY) },
    shadowRadius: ux(focus.shadow.blur),
  },
  shadowImage: {
    position: 'absolute',
    pointerEvents: 'none',
  },
  sheen: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    experimental_backgroundImage: sheenImage,
  },
  badges: {
    position: 'absolute',
    top: ux(space.xs),
    left: ux(space.xs),
    right: ux(space.xs),
  },
  badgesBesideMark: {
    position: 'absolute',
    top: ux(space.xs),
    left: ux(space.xs),
    right: ux(space.xs + WATCHED_MARK_ROOM),
  },
  track: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: ux(card.progressHeight),
    backgroundColor: colors.progressTrack,
  },
  fill: {
    height: ux(card.progressHeight),
    backgroundColor: colors.accent,
  },
  caption: {
    paddingTop: ux(space.xs),
  },
  titleIdle: {
    color: colors.textMuted,
  },
  titleFocused: {
    color: colors.text,
    fontFamily: SEMIBOLD_FAMILY,
  },
  detail: {
    ...textStyle('meta'),
    color: colors.textMuted,
  },
});

export default MediaCard;
