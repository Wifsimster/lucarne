import type { PlexItem } from '@lucarne/plex';

export const PLACEHOLDER: PlexItem = {
  ratingKey: '',
  type: 'show',
  title: '',
  titleSort: null,
  year: null,
  summary: '',
  duration: null,
  viewOffset: null,
  viewCount: 0,
  thumb: null,
  art: null,
  genre: null,
  contentRating: null,
  index: null,
  parentIndex: null,
  parentRatingKey: null,
  parentTitle: null,
  parentThumb: null,
  grandparentRatingKey: null,
  grandparentTitle: null,
  grandparentThumb: null,
  grandparentArt: null,
  leafCount: null,
  viewedLeafCount: null,
  childCount: null,
  media: [],
};

export const isPlaceholder = (item: PlexItem): boolean => item.ratingKey === '';
