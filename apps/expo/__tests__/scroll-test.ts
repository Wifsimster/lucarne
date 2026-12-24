import { scrollTarget } from '@lucarne/shared-ui/src/utils/scrollTarget';

const base = { viewport: 1080, inset: 24, stops: [468, 710], maxOffset: 5000 };
const ROW = 194;

describe('défilement de la fiche', () => {
  it('ne bouge pas quand la ligne focalisée est déjà entièrement visible', () => {
    expect(scrollTarget({ ...base, offset: 0, top: 734, bottom: 734 + 162 })).toBe(0);
    expect(scrollTarget({ ...base, offset: 468, top: 1000, bottom: 1162 })).toBe(468);
  });

  it('ne défile que de ce qu’il faut, en cachant l’en-tête en entier plutôt qu’à moitié', () => {
    expect(scrollTarget({ ...base, offset: 0, top: 920, bottom: 1082 })).toBe(468);
  });

  it('range les saisons et le titre Épisodes de la même façon, sans les couper', () => {
    expect(scrollTarget({ ...base, offset: 468, top: 1500, bottom: 1662 })).toBe(710);
  });

  it('ne snappe plus une fois dans la liste : une ligne à la fois', () => {
    const first = scrollTarget({ ...base, offset: 710, top: 1760, bottom: 1922 });
    expect(first).toBe(1922 - 1080 + 24);
    const next = scrollTarget({ ...base, offset: first, top: 1760 + ROW, bottom: 1922 + ROW });
    expect(next - first).toBe(ROW);
  });

  it('remonte tout en haut dès que les saisons ou Revenir sont focalisés', () => {
    expect(scrollTarget({ ...base, offset: 1200, top: 580, bottom: 638 })).toBe(0);
    expect(scrollTarget({ ...base, offset: 468, top: 318, bottom: 386 })).toBe(0);
  });

  it('ne laisse jamais l’en-tête à moitié coupé pour une ligne de la liste', () => {
    for (let top = 734; top < 4000; top += 7) {
      const next = scrollTarget({ ...base, offset: 0, top, bottom: top + 162 });
      expect(next === 0 || next >= 468).toBe(true);
    }
  });

  it('reste dans les bornes du contenu', () => {
    expect(scrollTarget({ ...base, offset: 0, top: 1500, bottom: 1662, maxOffset: 300 })).toBe(300);
  });
});
