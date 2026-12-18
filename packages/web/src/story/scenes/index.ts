import type { StoryScene } from '../engine/types';
import { heroScene } from './s01-hero';
import { wordsScene } from './s02-words';
import { failuresScene } from './s03-failures';
import { stepsScene } from './s05-steps';
import { symbiosisScene } from './s07-symbiosis';
import { startScene } from './s13-start';
import { faqScene } from './s16-faq';

export const SCENES: StoryScene[] = [
  heroScene,
  wordsScene,
  failuresScene,
  stepsScene,
  symbiosisScene,
  startScene,
  faqScene,
];
