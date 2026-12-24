import { copy } from '@lucarne/shared-ui/src/copy';
import { expectMicroCopyOf, stringsOf } from '../test-support/microCopy';

describe('copie de la recherche', () => {
  it('respecte la micro-copie : tutoiement, pas d’anglais, pas de point d’exclamation', () => {
    expectMicroCopyOf([
      ...stringsOf(copy.search),
      copy.tabs.search,
      copy.search.count(1, false),
      copy.search.count(7, false),
      copy.search.count(24, true),
      copy.search.none('zqxw'),
      copy.search.noneScope('Maison'),
      copy.search.announce(7, 3),
      copy.search.announce(1, 0),
      copy.search.announce(0, 1),
      copy.search.announce(0, 0),
    ]);
  });

  it('écrit les nombres comme dans les maquettes', () => {
    expect(copy.search.count(1, false)).toBe('1 résultat');
    expect(copy.search.count(7, false)).toBe('7 résultats');
    expect(copy.search.count(24, true)).toBe('plus de 24 résultats');
    expect(copy.search.count(1, true)).toBe('plus d’un résultat');
    expect(copy.search.none('zqxw')).toBe('Aucun résultat pour « zqxw »');
    expect(copy.search.announce(7, 3)).toBe('7 films, 3 séries');
    expect(copy.search.announce(1, 1)).toBe('1 film, 1 série');
    expect(copy.search.announce(0, 2)).toBe('2 séries');
    expect(copy.search.announce(0, 0)).toBe('Aucun résultat');
  });

  it('nomme les touches comme la spec : nom lu et libellé', () => {
    expect(copy.search.keys.space).toEqual({ label: 'Espace', name: 'Espace' });
    expect(copy.search.keys.delete).toEqual({ label: 'Supprimer', name: 'Supprimer la dernière lettre' });
    expect(copy.search.keys.clear).toEqual({ label: 'Tout effacer', name: 'Tout effacer' });
  });
});
