import { languageBadges, PlexStream } from '@lucarne/shared-ui/src/plex/languageBadges';

const video: PlexStream = { streamType: 1, languageCode: 'eng' };
const audio = (languageCode?: string, languageTag?: string): PlexStream => ({
  streamType: 2,
  languageCode,
  languageTag,
});
const subtitle = (languageCode: string, forced?: PlexStream['forced']): PlexStream => ({
  streamType: 3,
  languageCode,
  forced,
});

describe('languageBadges (ticket 04, « Pastilles de langue »)', () => {
  it('audio fr → VF', () => {
    expect(languageBadges([video, audio('fra')])).toEqual(['VF']);
  });

  it('audio en → VA', () => {
    expect(languageBadges([video, audio('eng')])).toEqual(['VA']);
  });

  it('autre audio → VO', () => {
    expect(languageBadges([video, audio('jpn')])).toEqual(['VO']);
  });

  it('plusieurs audios → VF puis VA/VO, chaque pastille une fois', () => {
    expect(languageBadges([audio('eng'), audio('fre'), audio('eng')])).toEqual(['VF', 'VA']);
    expect(languageBadges([audio('jpn'), audio('fra')])).toEqual(['VF', 'VO']);
    expect(languageBadges([audio('jpn'), audio('eng'), audio('fra')])).toEqual(['VF', 'VA', 'VO']);
  });

  it('pas d’audio fr mais un sous-titre fr non forcé → ST FR en plus', () => {
    expect(languageBadges([audio('eng'), subtitle('fra')])).toEqual(['VA', 'ST FR']);
    expect(languageBadges([audio('eng'), subtitle('fra', 0)])).toEqual(['VA', 'ST FR']);
    // Sous-titre forcé seulement : pas de ST FR.
    expect(languageBadges([audio('eng'), subtitle('fra', 1)])).toEqual(['VA']);
    expect(languageBadges([audio('eng'), subtitle('fra', '1')])).toEqual(['VA']);
    expect(languageBadges([audio('eng'), subtitle('fra', true)])).toEqual(['VA']);
    // Avec un audio fr, le sous-titre fr n'ajoute rien.
    expect(languageBadges([audio('fra'), audio('eng'), subtitle('fra')])).toEqual(['VF', 'VA']);
  });

  it('audio und, un ou absent → aucune pastille', () => {
    expect(languageBadges([video, audio('und')])).toEqual([]);
    expect(languageBadges([video, audio('un')])).toEqual([]);
    expect(languageBadges([video, audio()])).toEqual([]);
    expect(languageBadges([video, subtitle('fra')])).toEqual([]);
    expect(languageBadges([])).toEqual([]);
    // Une piste inconnue à côté d'une piste connue est ignorée.
    expect(languageBadges([audio('und'), audio('eng')])).toEqual(['VA']);
  });

  it('lit languageTag avant languageCode, sans tenir compte de la casse', () => {
    expect(languageBadges([audio('eng', 'fr-FR')])).toEqual(['VF']);
    expect(languageBadges([audio('FRA')])).toEqual(['VF']);
    expect(languageBadges([audio(undefined, 'en-US'), subtitle('fre')])).toEqual(['VA', 'ST FR']);
  });
});
