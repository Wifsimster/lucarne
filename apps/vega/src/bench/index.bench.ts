import type {ComponentType} from 'react';
import BenchScreenImpl from './BenchScreen';
import FichePreview from './fiche.bench';
import LecteurPreview from './lecteur.bench';
import PistesPreview from './pistes.bench';
import {FICHE_ONLY} from './ficheSelection';
import {LECTEUR_ONLY} from './lecteurSelection';
import {PISTES_ONLY} from './pistesSelection';

export const BenchScreen: ComponentType | null = LECTEUR_ONLY
  ? LecteurPreview
  : PISTES_ONLY
    ? PistesPreview
    : FICHE_ONLY
      ? FichePreview
      : BenchScreenImpl;
