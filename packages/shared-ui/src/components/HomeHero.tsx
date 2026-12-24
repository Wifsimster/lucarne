import React, { useEffect, useRef, useState } from 'react';
import { Animated, Platform, StyleSheet, Text, View } from 'react-native';
import type { PlexItem } from '@lucarne/plex';
import { useMotionPreference } from '../accessibility/AccessibilityProvider';
import { copy } from '../copy';
import { backdropPath, episodeLabel, formatDuration, qualityLabel, remainingLabel } from '../format';
import { sameHero, type HeroTarget } from '../plex/homeHero';
import { useLanguageBadges } from '../plex/useLanguageBadges';
import { colors, easing, heroTitleStyle, layout, motion, radius, space, textStyle, typeScale, ux } from '../theme';
import { backdropSignal } from '../utils/backdropSignal';
import LanguageBadges from './LanguageBadges';
import { TOP_BAR_BOTTOM } from './TopBar';

const NATIVE_DRIVER = Platform.OS !== 'web';
const IMAGE_WAIT_MS = 1500;

export const HERO_HEIGHT = layout.hero.height - TOP_BAR_BOTTOM;

const TEXT_WIDTH = layout.hero.textColumns * layout.grid.column + (layout.hero.textColumns - 1) * layout.grid.gutter;

const isSeries = (item: PlexItem): boolean => item.type !== 'movie';

export function heroOverline({ row, item }: HeroTarget): string {
  return `${copy.rows[row]} · ${isSeries(item) ? copy.home.hero.show : copy.home.hero.movie}`;
}

export function heroTitle(item: PlexItem): string {
  return item.type === 'episode' ? (item.grandparentTitle ?? item.title) : item.title;
}

export function heroFacts(item: PlexItem): string {
  const remaining = remainingLabel(item);
  const parts =
    item.type === 'episode'
      ? [episodeLabel(item), item.grandparentTitle ? item.title : null, remaining]
      : [
          item.year === null ? null : String(item.year),
          item.type === 'movie' && item.duration ? formatDuration(item.duration) : null,
          remaining,
        ];
  return parts.filter(Boolean).join(' · ');
}

interface HomeHeroProps {
  target: HeroTarget;
}

function useShownTarget(target: HeroTarget): { shown: HeroTarget; opacity: Animated.Value } {
  const { reduced } = useMotionPreference();
  const [shown, setShown] = useState(target);
  const opacity = useRef(new Animated.Value(1)).current;
  const shownRef = useRef(shown);
  const dimmed = useRef(false);
  shownRef.current = shown;

  useEffect(() => {
    const same = sameHero(shownRef.current, target);
    if (same && !dimmed.current) return undefined;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let unsubscribe: (() => void) | null = null;
    let running: Animated.CompositeAnimation | null = null;
    const art = backdropPath(target.item);
    const run = (toValue: number, duration: number, then?: () => void) => {
      running = Animated.timing(opacity, {
        toValue,
        duration,
        easing: easing(motion.heroText.easing),
        useNativeDriver: NATIVE_DRIVER,
      });
      dimmed.current = toValue === 0;
      running.start(({ finished }) => {
        if (finished && !cancelled) then?.();
      });
    };
    const reveal = () => {
      if (cancelled) return;
      unsubscribe?.();
      unsubscribe = null;
      if (timer !== null) clearTimeout(timer);
      timer = null;
      setShown(target);
      run(1, reduced ? motion.reduced.crossfadeMs : motion.heroText.inMs);
    };
    const wait = () => {
      const current = backdropPath(shownRef.current.item);
      if (art === null || art === current || backdropSignal.isSettled(art)) {
        reveal();
        return;
      }
      unsubscribe = backdropSignal.subscribe((path) => {
        if (path === art) reveal();
      });
      timer = setTimeout(reveal, IMAGE_WAIT_MS);
    };
    if (same) run(1, reduced ? motion.reduced.crossfadeMs : motion.heroText.inMs);
    else run(0, reduced ? motion.reduced.crossfadeMs : motion.heroText.outMs, wait);
    return () => {
      cancelled = true;
      running?.stop();
      unsubscribe?.();
      if (timer !== null) clearTimeout(timer);
    };
  }, [target, opacity, reduced]);

  return { shown, opacity };
}

export default function HomeHero({ target }: HomeHeroProps) {
  const { shown, opacity } = useShownTarget(target);
  return (
    <Animated.View style={{ opacity }}>
      <HeroText target={shown} />
    </Animated.View>
  );
}

function HeroText({ target }: HomeHeroProps) {
  const { item } = target;
  const badges = useLanguageBadges(item);
  const quality = qualityLabel(item.media[0]?.videoResolution);
  const facts = heroFacts(item);
  return (
    <View
      style={styles.hero}
      pointerEvents="none"
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID="home-hero">
      <Text style={styles.overline} numberOfLines={1} testID="home-hero-overline">
        {heroOverline(target)}
      </Text>
      <Text style={styles.title} numberOfLines={1} testID="home-hero-title">
        {heroTitle(item)}
      </Text>
      <View style={styles.facts}>
        {facts !== '' && (
          <Text style={styles.factsText} numberOfLines={1} testID="home-hero-facts">
            {facts}
          </Text>
        )}
        {quality && (
          <View style={styles.quality}>
            <Text style={styles.qualityText}>{quality}</Text>
          </View>
        )}
        <LanguageBadges badges={badges} />
      </View>
      <Text style={styles.summary} numberOfLines={layout.hero.summaryLines} testID="home-hero-summary">
        {item.summary}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    height: ux(HERO_HEIGHT),
    paddingHorizontal: ux(layout.content.x),
    paddingBottom: ux(space.xl),
    justifyContent: 'flex-end',
    alignItems: 'flex-start',
    gap: ux(space.sm),
  },
  overline: {
    ...textStyle('label'),
    color: colors.textMuted,
  },
  title: {
    ...heroTitleStyle(),
    color: colors.text,
    maxWidth: ux(TEXT_WIDTH),
  },
  facts: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: ux(space.sm),
    maxWidth: ux(layout.content.width),
  },
  factsText: {
    ...textStyle('label'),
    color: colors.textMuted,
    flexShrink: 1,
  },
  quality: {
    paddingHorizontal: ux(space.xs),
    borderRadius: ux(radius.sm),
    backgroundColor: colors.control,
  },
  qualityText: {
    ...textStyle('meta'),
    color: colors.text,
  },
  summary: {
    ...textStyle('body'),
    color: colors.textMuted,
    maxWidth: ux(TEXT_WIDTH),
    height: ux(typeScale.body.lineHeight * layout.hero.summaryLines),
  },
});
