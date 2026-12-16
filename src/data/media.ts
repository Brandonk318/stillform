import eveningBed from '../assets/images/evening-bed.jpg';
import eyeRitual from '../assets/images/eye-ritual.jpg';
import foreheadCalm from '../assets/images/forehead-calm.jpg';
import heroSculpt from '../assets/images/hero-sculpt.jpg';
import hubAdaptive from '../assets/images/hub-adaptive.jpg';
import hubBed from '../assets/images/hub-bed.jpg';
import hubChair from '../assets/images/hub-chair.jpg';
import hubFacial from '../assets/images/hub-facial.jpg';
import hubWall from '../assets/images/hub-wall.jpg';
import hubYoga from '../assets/images/hub-yoga.jpg';
import makerStudio from '../assets/images/maker-studio.jpg';
import mirrorDemo from '../assets/images/mirror-demo.jpg';
import taichiFlow from '../assets/images/taichi-flow.jpg';

export const MEDIA = {
  heroSculpt,
  hubFacial,
  hubBed,
  hubChair,
  hubYoga,
  hubWall,
  hubAdaptive,
  mirrorDemo,
  eyeRitual,
  foreheadCalm,
  eveningBed,
  taichiFlow,
  makerStudio,
} as const;

export type CoverKey = Exclude<keyof typeof MEDIA, 'mirrorDemo'>;

export const COVER_OPTIONS: { key: CoverKey; label: string }[] = [
  { key: 'makerStudio', label: 'Sunlit Studio' },
  { key: 'heroSculpt', label: 'Morning Sculpt' },
  { key: 'hubFacial', label: 'Cheek & Lymph' },
  { key: 'eyeRitual', label: 'Bright Eye Ritual' },
  { key: 'foreheadCalm', label: 'Forehead Calm' },
  { key: 'hubBed', label: 'Morning Bed' },
  { key: 'eveningBed', label: 'Evening Wind-Down' },
  { key: 'hubChair', label: 'Chair Mobility' },
  { key: 'hubAdaptive', label: 'Adaptive Seated' },
  { key: 'hubWall', label: 'Wall Pilates' },
  { key: 'taichiFlow', label: 'Tai Chi Flow' },
  { key: 'hubYoga', label: 'Restorative Breath' },
];
