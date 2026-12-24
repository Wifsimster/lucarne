import React, { forwardRef, useImperativeHandle, useMemo, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { DefaultFocus, SpatialNavigationView, type SpatialNavigationNodeRef } from 'react-tv-space-navigation';
import { copy } from '../copy';
import { layout, space, ux } from '../theme';
import ChoiceButton from './ChoiceButton';
import Clock from './Clock';
import IconButton from './IconButton';
import { GearIcon, LogOutIcon, SearchIcon } from './icons';
import Logo from './Logo';

export type Tab = 'home' | 'movies' | 'shows' | 'search';

const TABS: readonly Tab[] = ['home', 'movies', 'shows', 'search'];

const TAB_ICON_SIZE = 30;

const tabIcon = (color: string) => <SearchIcon size={TAB_ICON_SIZE} color={color} />;

export interface TopBarHandle {
  focusTab: (tab: Tab) => void;
}

const ACTION_ICON_SIZE = 34;

const TOP_BAR_HEIGHT = space.xxl + space.xl;

export const TOP_BAR_BOTTOM = layout.content.y + TOP_BAR_HEIGHT;

const gearIcon = (color: string) => <GearIcon size={ACTION_ICON_SIZE} color={color} />;
const logOutIcon = (color: string) => <LogOutIcon size={ACTION_ICON_SIZE} color={color} />;

interface TopBarProps {
  tab: Tab;
  onTab: (tab: Tab) => void;
  onSignOut: () => void;
  onSettings?: () => void;
  focusSelectedTab?: boolean;
  onFocusTab?: () => void;
}

const TopBar = forwardRef<TopBarHandle, TopBarProps>(function TopBar(
  { tab, onTab, onSignOut, onSettings, focusSelectedTab = false, onFocusTab },
  handle,
) {
  const nodes = useRef(new Map<Tab, SpatialNavigationNodeRef>());
  const bind = useMemo(
    () =>
      Object.fromEntries(
        TABS.map((value) => [
          value,
          (node: SpatialNavigationNodeRef | null) => {
            if (node) nodes.current.set(value, node);
            else nodes.current.delete(value);
          },
        ]),
      ) as Record<Tab, (node: SpatialNavigationNodeRef | null) => void>,
    [],
  );
  useImperativeHandle(handle, () => ({ focusTab: (value) => nodes.current.get(value)?.focus() }), []);
  return (
    <SpatialNavigationView direction="horizontal" style={styles.bar}>
      <View>
        <Logo />
      </View>
      <View style={styles.tabs} accessibilityLabel={copy.tabs.label}>
        {TABS.map((value) => {
          const button = (
            <ChoiceButton
              variant="tab"
              text={copy.tabs[value]}
              selected={value === tab}
              onSelect={() => onTab(value)}
              onFocus={onFocusTab}
              testID={`tab-${value}`}
              icon={value === 'search' ? tabIcon : undefined}
              nodeRef={bind[value]}
            />
          );
          return (
            <DefaultFocus key={value} enable={focusSelectedTab && value === tab}>
              {button}
            </DefaultFocus>
          );
        })}
      </View>
      {onSettings && (
        <View style={styles.settings}>
          <IconButton label={copy.home.settings} icon={gearIcon} onSelect={onSettings} testID="home-settings" />
        </View>
      )}
      <IconButton label={copy.home.signOut} icon={logOutIcon} onSelect={onSignOut} testID="home-sign-out" />
      <View style={styles.clock}>
        <Clock />
      </View>
    </SpatialNavigationView>
  );
});

export default TopBar;

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    height: ux(TOP_BAR_HEIGHT),
    paddingHorizontal: ux(layout.content.x),
    marginTop: ux(layout.content.y),
  },
  tabs: {
    flexDirection: 'row',
    gap: ux(space.xs),
    marginLeft: ux(space.xl),
    flexGrow: 1,
  },
  settings: {
    marginRight: ux(space.xs),
  },
  clock: {
    marginLeft: ux(space.md),
  },
});
