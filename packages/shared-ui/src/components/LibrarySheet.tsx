import React, { useState } from 'react';
import { DefaultFocus } from 'react-tv-space-navigation';
import { LIBRARY_SORTS, type LibrarySort } from '@lucarne/plex';
import { copy } from '../copy';
import type { LibraryGenre } from '../plex/genres';
import type { LibraryFilters } from '../plex/libraryFilters';
import type { GenresState } from '../plex/useGenres';
import ChoiceSheet, { SheetColumn } from './ChoiceSheet';
import TrackRow from './TrackRow';

export type BrowseColumn = 'genre' | 'sort';

interface LibrarySheetProps {
  filters: LibraryFilters;
  genres: GenresState;
  column: BrowseColumn;
  onGenre: (genre: LibraryGenre | null) => void;
  onSort: (sort: LibrarySort) => void;
  onClose: () => void;
  active?: boolean;
}

export default function LibrarySheet({
  filters,
  genres,
  column,
  onGenre,
  onSort,
  onClose,
  active = true,
}: LibrarySheetProps) {
  const [genreRow, setGenreRow] = useState(0);
  const sort = filters.sort ?? 'title';
  const list = genres.status === 'ready' ? genres.genres : [];
  const chosen = list.findIndex((genre) => genre.name === filters.genre?.name);
  const note = genres.status === 'loading' ? copy.loading : list.length === 0 ? copy.library.browse.noGenres : null;
  const onGenreColumn = column === 'genre';

  return (
    <ChoiceSheet
      title={copy.library.browse.title}
      onClose={onClose}
      active={active}
      testID="library-sheet"
      prefix="library">
      <SheetColumn
        title={copy.library.browse.genre}
        testID="library-genres"
        rowCount={list.length + 1}
        focusedRow={genreRow}
        footnote={note}>
        {genres.status !== 'loading' && (
          <DefaultFocus enable={onGenreColumn && chosen < 0}>
            <TrackRow
              title={copy.library.browse.allGenres}
              selected={!filters.genre}
              onSelect={() => onGenre(null)}
              onFocus={() => setGenreRow(0)}
              testID="library-genre-all"
            />
          </DefaultFocus>
        )}
        {list.map((genre, index) => (
          <DefaultFocus key={genre.name} enable={onGenreColumn && index === chosen}>
            <TrackRow
              title={genre.name}
              selected={index === chosen}
              onSelect={() => onGenre(genre)}
              onFocus={() => setGenreRow(index + 1)}
              testID={`library-genre-${genre.keys[0]}`}
            />
          </DefaultFocus>
        ))}
      </SheetColumn>
      <SheetColumn
        title={copy.library.browse.sort}
        testID="library-sorts"
        rowCount={LIBRARY_SORTS.length}
        focusedRow={0}>
        {LIBRARY_SORTS.map((value) => (
          <DefaultFocus key={value} enable={!onGenreColumn && value === sort}>
            <TrackRow
              title={copy.library.browse.sortName[value].name}
              detail={copy.library.browse.sortName[value].detail}
              selected={value === sort}
              onSelect={() => onSort(value)}
              testID={`library-sort-${value}`}
            />
          </DefaultFocus>
        ))}
      </SheetColumn>
    </ChoiceSheet>
  );
}
