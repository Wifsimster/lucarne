import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SpatialNavigationRoot } from 'react-tv-space-navigation';
import { useIsFocused, useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  NO_SUBTITLE_ID,
  parseTracks,
  type EpisodeRelease,
  type PlexItem,
  type PlexServerApi,
  type SelectStreamsRequest,
} from '@lucarne/plex';
import StateMessage from '../components/StateMessage';
import RefocusFade from '../components/RefocusFade';
import SheetPresence from '../components/SheetPresence';
import TracksSheet from '../components/TracksSheet';
import { choiceOf, type TrackChoice } from '../components/player/trackChange';
import { SkeletonDetail } from '../components/Skeletons';
import { copy } from '../copy';
import { isChannel, newestEpisodesFirst, newestSeasonsFirst } from '../plex/channelOrder';
import { loadSeriesTracks, rememberSeriesTracks, withSeriesTracks } from '../plex/seriesTracks';
import { backdropPath, resumeIndex } from '../format';
import type { RootStackParamList } from '../navigation/types';
import { useNextRelease } from '../hooks/useNextRelease';
import { usePlex } from '../plex/PlexProvider';
import { forgetProgress, settledProgress, whenStopsSettled } from '../plex/playbackProgress';
import { currentItem, currentItems, markWatched, useWatchMarks } from '../plex/watchMarks';
import { knownItem, rememberItem } from '../plex/knownItems';
import { useRevalidateOnFocus, useServerResource, type Resource } from '../plex/useServerResource';
import { playParams } from '../navigation/playParams';
import FilmView, { FILM_BLOCK_BOTTOM } from './FilmDetail';
import SeriesView from './SeriesDetail';
import { colors, layout, ux } from '../theme';

const SEASON_PREVIEW_MS = 250;

export interface DetailData {
  item: PlexItem;
  seasons: PlexItem[];
  resume: PlexItem | null;
  seasonKey: string | null;
  episodes: PlexItem[] | null;
}

export async function loadDetail(api: PlexServerApi, ratingKey: string): Promise<DetailData | null> {
  const item = await api.metadata(ratingKey);
  if (!item) return null;
  const children = item.type === 'show' ? await api.children(ratingKey) : [];
  const found = children.filter((season) => season.type === 'season');
  const channel = isChannel(item, found);
  const seasons = channel ? newestSeasonsFirst(found) : found;
  const key = firstSeasonKey(seasons);
  const listed = key ? await api.children(key).catch(() => null) : [];
  const episodes = listed && channel ? newestEpisodesFirst(listed) : listed;
  const resume = episodes ? (episodes[resumeIndex(episodes)] ?? null) : null;
  return { item, seasons, resume, seasonKey: key, episodes };
}

export function firstSeasonKey(seasons: readonly PlexItem[]): string | null {
  const unwatched = seasons.find(
    (season) => (season.index ?? 0) > 0 && (season.viewedLeafCount ?? 0) < (season.leafCount ?? 1),
  );
  return (unwatched ?? seasons.find((season) => (season.index ?? 0) > 0) ?? seasons[0])?.ratingKey ?? null;
}

interface DetailViewProps {
  item: PlexItem;
  seasons: readonly PlexItem[];
  seasonKey: string | null;
  episodes: Resource<PlexItem[]>;
  onSeason: (ratingKey: string) => void;
  onSeasonFocus?: (ratingKey: string) => void;
  pending?: boolean;
  onEpisode: (item: PlexItem) => void;
  onBack: () => void;
  onRetryEpisodes: () => void;
  resume?: PlexItem | null;
  onPlay?: (item: PlexItem, fromStart: boolean) => void;
  onTracks?: (item: PlexItem) => void;
  onWatched?: (item: PlexItem, watched: boolean) => void;
  notice?: string | null;
  isActive?: boolean;
  release?: EpisodeRelease | null;
}

export function DetailView(props: DetailViewProps) {
  if (props.item.type === 'movie' || props.item.type === 'episode') {
    return (
      <FilmView
        item={props.item}
        onPlay={props.onPlay}
        onTracks={props.onTracks}
        onWatched={props.onWatched}
        notice={props.notice}
        isActive={props.isActive}
        release={props.release}
      />
    );
  }
  if (props.item.type === 'show') return <SeriesView {...props} />;
  return (
    <SpatialNavigationRoot isActive={props.isActive ?? true}>
      <View style={styles.screen} testID="detail-missing">
        <StateMessage
          body={copy.detail.missing}
          actions={[{ label: copy.detail.back, onSelect: props.onBack, testID: 'detail-back' }]}
        />
      </View>
    </SpatialNavigationRoot>
  );
}

type DetailRoute = RouteProp<RootStackParamList, 'Detail'>;
type DetailNavigation = NativeStackNavigationProp<RootStackParamList, 'Detail'>;

export default function DetailScreen() {
  const route = useRoute<DetailRoute>();
  const navigation = useNavigation<DetailNavigation>();
  const isFocused = useIsFocused();
  const { ratingKey } = route.params;
  const { api, signOut } = usePlex();
  const load = useCallback(
    async (api: PlexServerApi) => {
      await whenStopsSettled();
      return loadDetail(api, ratingKey);
    },
    [ratingKey],
  );
  const [groupMarks, setGroupMarks] = useState(0);
  const revalidate = useRevalidateOnFocus(isFocused) + groupMarks;
  const { resource, retry } = useServerResource(load, revalidate);
  const [chosen, setChosen] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState<boolean>(false);
  const [choice, setChoice] = useState<TrackChoice | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setChosen(null);
  }, [ratingKey]);

  const loaded = resource.status === 'ready' ? resource.data : null;
  const [forgotten, setForgotten] = useState<number>(0);
  const [markNotice, setMarkNotice] = useState<string | null>(null);
  const marks = useWatchMarks();
  const loading = resource.status === 'loading';
  const data = useMemo<DetailData | null>(
    () => {
      if (loading) {
        const known = knownItem(ratingKey);
        return known && { item: currentItem(known), seasons: [], resume: null, seasonKey: null, episodes: null };
      }
      if (!loaded) return null;
      const episodes = loaded.episodes && currentItems(loaded.episodes);
      return {
        ...loaded,
        item: currentItem(loaded.item),
        seasons: currentItems(loaded.seasons),
        resume: episodes ? (episodes[resumeIndex(episodes)] ?? null) : loaded.resume && currentItem(loaded.resume),
      };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [loading, loaded, ratingKey, marks, forgotten, isFocused],
  );
  const staleRef = useRef({ revalidate, loaded });
  if (staleRef.current.revalidate !== revalidate) staleRef.current = { revalidate, loaded };
  useEffect(() => {
    if (loaded && revalidate > 0 && loaded !== staleRef.current.loaded) {
      settledProgress()();
      setForgotten((value) => value + 1);
    }
  }, [loaded, revalidate]);
  const detailItem = loaded ? (data?.item ?? null) : null;
  const release = useNextRelease(detailItem);
  const resumeEpisode = data?.resume ?? null;
  useEffect(() => {
    if (!isFocused || !api || detailItem?.type !== 'show' || !resumeEpisode) return;
    void api.metadata(resumeEpisode.ratingKey).catch(() => undefined);
  }, [isFocused, api, detailItem, resumeEpisode]);
  const [seriesTracksReady, setSeriesTracksReady] = useState(false);
  useEffect(() => {
    let active = true;
    void loadSeriesTracks().then(() => {
      if (active) setSeriesTracksReady(true);
    });
    return () => {
      active = false;
    };
  }, []);
  const tracks = useMemo(
    () =>
      detailItem && (detailItem.type === 'movie' || detailItem.type === 'episode')
        ? seriesTracksReady
          ? withSeriesTracks(detailItem, parseTracks(detailItem))
          : parseTracks(detailItem)
        : null,
    [detailItem, seriesTracksReady],
  );
  useEffect(() => {
    setChoice(tracks ? choiceOf(tracks) : null);
    setSheetOpen(false);
    setNotice(null);
  }, [tracks]);
  const openTracks = useCallback(() => setSheetOpen(true), []);
  const closeTracks = useCallback(() => setSheetOpen(false), []);
  const choose = useCallback(
    (next: TrackChoice) => {
      if (!tracks || !choice || !api) return;
      const before = choice;
      const request: SelectStreamsRequest = { partId: tracks.partId };
      if (next.audioId !== before.audioId && next.audioId !== null) request.audioStreamID = next.audioId;
      if (next.subtitleId !== before.subtitleId) request.subtitleStreamID = next.subtitleId ?? NO_SUBTITLE_ID;
      setChoice(next);
      setNotice(null);
      rememberSeriesTracks(detailItem, tracks, next);
      api.selectStreams(request).catch(() => {
        setChoice(before);
        setNotice(copy.tracks.saveFailed);
      });
    },
    [tracks, choice, api, detailItem],
  );
  const seasonKey = chosen ?? loaded?.seasonKey ?? null;
  const mark = useCallback(
    (item: PlexItem, watched: boolean) => {
      if (!api) return;
      setMarkNotice(null);
      if (item.type === 'show' || item.type === 'season') setChosen(seasonKey);
      markWatched(api, item, watched).then(
        () => {
          forgetProgress(item.ratingKey);
          if (item.type === 'show' || item.type === 'season') setGroupMarks((value) => value + 1);
        },
        () => setMarkNotice(copy.detail.markFailed),
      );
    },
    [api, seasonKey],
  );
  const channelRef = useRef(false);
  channelRef.current = loaded !== null && isChannel(loaded.item, loaded.seasons);
  const preloadedRef = useRef<PlexItem[] | null>(null);
  preloadedRef.current = loaded && loaded.seasonKey === seasonKey ? loaded.episodes : null;
  const loadEpisodes = useCallback(
    async (api: PlexServerApi) => {
      if (!seasonKey) return [];
      if (preloadedRef.current && revalidate === 0) return preloadedRef.current;
      if (revalidate > 0) await whenStopsSettled();
      const listed = await api.children(seasonKey);
      return channelRef.current ? newestEpisodesFirst(listed) : listed;
    },
    [seasonKey, revalidate],
  );
  const { resource: listed, retry: retryEpisodes } = useServerResource(loadEpisodes, revalidate);
  const episodes = useMemo<Resource<PlexItem[]>>(
    () => (listed.status === 'ready' ? { status: 'ready', data: currentItems(listed.data) } : listed),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [listed, marks, forgotten, isFocused],
  );
  const preview = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (preview.current !== null) clearTimeout(preview.current);
    },
    [],
  );
  const previewSeason = useCallback(
    (key: string) => {
      if (preview.current !== null) clearTimeout(preview.current);
      preview.current = setTimeout(() => void api?.children(key).catch(() => undefined), SEASON_PREVIEW_MS);
    },
    [api],
  );

  const goBack = useCallback(() => {
    if (navigation.canGoBack()) navigation.goBack();
  }, [navigation]);

  const openEpisode = useCallback(
    (episode: PlexItem) => {
      rememberItem(episode);
      navigation.push('Detail', { ratingKey: episode.ratingKey });
    },
    [navigation],
  );

  const play = useCallback(
    (item: PlexItem, fromStart: boolean) => navigation.navigate('Player', playParams(currentItem(item), fromStart)),
    [navigation],
  );

  if (loading && !data) {
    return (
      <SpatialNavigationRoot isActive={isFocused}>
        <View style={styles.screen} testID="detail-loading">
          <SkeletonDetail bottom={FILM_BLOCK_BOTTOM} />
        </View>
      </SpatialNavigationRoot>
    );
  }
  if (resource.status === 'error' || !data) {
    const missing = resource.status === 'ready';
    return (
      <SpatialNavigationRoot isActive={isFocused}>
        <View style={styles.screen} testID={missing ? 'detail-missing' : 'detail-error'}>
          <StateMessage
            title={missing ? undefined : copy.connexion.serverDown.title}
            body={missing ? copy.detail.missing : copy.connexion.serverDown.body}
            actions={
              missing
                ? [{ label: copy.detail.back, onSelect: goBack, testID: 'detail-back' }]
                : [
                    { label: copy.connexion.retry, onSelect: retry, testID: 'state-retry' },
                    { label: copy.detail.back, onSelect: goBack, testID: 'detail-back' },
                    {
                      label: copy.connexion.changeServer,
                      onSelect: () => void signOut(),
                      testID: 'state-change-server',
                    },
                  ]
            }
          />
        </View>
      </SpatialNavigationRoot>
    );
  }

  return (
    <>
      <RefocusFade>
        <DetailView
          item={data.item}
          seasons={data.seasons}
          resume={data.resume}
          seasonKey={seasonKey}
          episodes={seasonKey ? episodes : { status: 'ready', data: [] }}
          pending={loading}
          onSeason={setChosen}
          onSeasonFocus={previewSeason}
          onEpisode={openEpisode}
          onBack={goBack}
          onRetryEpisodes={retryEpisodes}
          onPlay={play}
          onTracks={tracks ? openTracks : undefined}
          onWatched={mark}
          notice={markNotice}
          isActive={isFocused && !sheetOpen}
          release={release}
        />
      </RefocusFade>
      <SheetPresence>
        {sheetOpen && tracks && choice && (
          <TracksSheet
            tracks={tracks}
            audioId={choice.audioId}
            subtitleId={choice.subtitleId}
            onAudio={(id) => choose({ ...choice, audioId: id })}
            onSubtitle={(id) => choose({ ...choice, subtitleId: id })}
            onClose={closeTracks}
            notice={notice}
            art={backdropPath(data.item)}
          />
        )}
      </SheetPresence>
    </>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
    paddingTop: ux(layout.content.y),
  },
});
