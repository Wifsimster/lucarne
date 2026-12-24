import React, { useState } from 'react';
import { DefaultFocus } from 'react-tv-space-navigation';
import type { PlexTrack, PlexTracks } from '@lucarne/plex';
import { copy } from '../copy';
import { trackText } from '../format';
import ChoiceSheet, { SheetColumn } from './ChoiceSheet';
import TrackRow from './TrackRow';

interface TracksSheetProps {
  tracks: PlexTracks;
  audioId: number | null;
  subtitleId: number | null;
  onAudio: (id: number) => void;
  onSubtitle: (id: number | null) => void;
  onClose: () => void;
  art?: string | null;
  notice?: string | null;
  restartHint?: boolean;
  testID?: string;
  active?: boolean;
}

export default function TracksSheet({
  tracks,
  audioId,
  subtitleId,
  onAudio,
  onSubtitle,
  onClose,
  art = null,
  notice = null,
  restartHint = false,
  testID = 'tracks-sheet',
  active = true,
}: TracksSheetProps) {
  const [audioRow, setAudioRow] = useState(0);
  const [subtitleRow, setSubtitleRow] = useState(0);
  const hint = restartHint && tracks.subtitles.some((t) => t.delivery === 'burn') ? copy.tracks.restartHint : null;

  const audioFocus = tracks.audio.find((t) => t.id === audioId)?.id ?? tracks.audio[0]?.id ?? null;
  const audioRows = (track: PlexTrack, index: number) => {
    const text = trackText(track);
    return (
      <DefaultFocus key={track.id} enable={track.id === audioFocus}>
        <TrackRow
          title={text.title}
          detail={text.detail}
          selected={track.id === audioId}
          onSelect={() => onAudio(track.id)}
          onFocus={() => setAudioRow(index)}
          testID={`tracks-audio-${track.id}`}
        />
      </DefaultFocus>
    );
  };

  const noSubtitle = (
    <TrackRow
      title={copy.tracks.none}
      selected={subtitleId === null}
      onSelect={() => onSubtitle(null)}
      onFocus={() => setSubtitleRow(0)}
      testID="tracks-subtitle-none"
    />
  );

  return (
    <ChoiceSheet
      title={copy.tracks.title}
      onClose={onClose}
      active={active}
      art={art}
      notice={notice}
      testID={testID}
      prefix="tracks">
      {tracks.audio.length > 0 && (
        <SheetColumn
          title={copy.tracks.audio}
          testID="tracks-audio"
          rowCount={tracks.audio.length}
          focusedRow={audioRow}>
          {tracks.audio.map(audioRows)}
        </SheetColumn>
      )}
      <SheetColumn
        title={copy.tracks.subtitles}
        testID="tracks-subtitles"
        rowCount={tracks.subtitles.length + 1}
        focusedRow={subtitleRow}
        footnote={hint}>
        {audioFocus === null ? <DefaultFocus>{noSubtitle}</DefaultFocus> : noSubtitle}
        {tracks.subtitles.map((track, index) => {
          const text = trackText(track);
          return (
            <TrackRow
              key={track.id}
              title={text.title}
              detail={text.detail}
              selected={track.id === subtitleId}
              onSelect={() => onSubtitle(track.id)}
              onFocus={() => setSubtitleRow(index + 1)}
              testID={`tracks-subtitle-${track.id}`}
            />
          );
        })}
      </SheetColumn>
    </ChoiceSheet>
  );
}
