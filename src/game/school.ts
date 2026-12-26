import type { Text } from '../learn/types';
import type { Perks } from './perks';

/**
 * The flight school: what can be learned for moonstones. There are 48 stones in the 16 flights, and
 * that is exactly what everything costs together.
 */
export type LessonId = 'dash' | 'echo' | 'turbo' | 'magnet' | 'shield' | 'combo' | 'wings';

export interface FlightLesson {
  id: LessonId;
  name: Text;
  /** Every step replaces the one before it. */
  steps: readonly { price: number; text: Text; perks: Partial<Perks> }[];
}

const t = (cs: string, en: string): Text => ({ cs, en });

export const SCHOOL: readonly FlightLesson[] = [
  {
    id: 'dash',
    name: t('Výpad', 'Dash'),
    steps: [
      { price: 2, text: t('Výpad je o třetinu delší.', 'The dash is a third longer.'), perks: { dash: 1.3 } },
      { price: 3, text: t('Výpadem pošleš kapky zpátky tomu, kdo je vystřelil.', 'A dash sends drops back to whoever spat them.'), perks: { dash: 1.3, reflect: true } },
      { price: 4, text: t('Výpadem prorazíš krystaly, kmeny i komíny.', 'A dash bursts crystals, trunks and even chimneys.'), perks: { dash: 1.5, dashWait: 0.8, reflect: true, crush: true } },
    ],
  },
  {
    id: 'echo',
    name: t('Echo', 'Echo'),
    steps: [
      { price: 2, text: t('Echo doletí o třetinu dál.', 'The echo reaches a third farther.'), perks: { echo: 1.3 } },
      { price: 2, text: t('Omráčení komáři se vzpamatují až za dlouhou chvíli.', 'Stunned mosquitoes take a long time to recover.'), perks: { echo: 1.3, stun: 1.7 } },
      { price: 3, text: t('Uši tě samy upozorní, že je blízko něco schovaného.', 'Your ears tell you by themselves when something hidden is near.'), perks: { echo: 1.3, stun: 1.7, sense: true } },
    ],
  },
  {
    id: 'turbo',
    name: t('Turbo', 'Turbo'),
    steps: [
      { price: 2, text: t('Turbo vydrží o třetinu déle.', 'Turbo lasts a third longer.'), perks: { turbo: 1.3 } },
      { price: 2, text: t('Turbo se rychleji nabíjí.', 'Turbo charges faster.'), perks: { turbo: 1.3, charge: 1.3 } },
      { price: 4, text: t('Kometa: s turbem prorazíš úplně všechno.', 'Comet: with turbo you burst through absolutely everything.'), perks: { turbo: 1.4, charge: 1.3, comet: true } },
    ],
  },
  {
    id: 'magnet',
    name: t('Magnet na hvězdy', 'Star magnet'),
    steps: [
      { price: 1, text: t('Hvězdný prach k tobě přiletí i z dálky.', 'Stardust comes to you from farther away.'), perks: { magnet: 1.3 } },
      { price: 2, text: t('Magnet sahá ještě dál.', 'The magnet reaches farther still.'), perks: { magnet: 1.6 } },
      { price: 3, text: t('Magnet má dvojnásobný dosah.', 'The magnet has twice the reach.'), perks: { magnet: 2 } },
    ],
  },
  {
    id: 'shield',
    name: t('Měsíční štít', 'Moon shield'),
    steps: [
      { price: 3, text: t('Jeden náraz ti neublíží. S každou vyřešenou úlohou se štít obnoví.', 'One blow does no harm. The shield comes back with every solved task.'), perks: { shields: 1 } },
      { price: 5, text: t('Dva štíty místo jednoho.', 'Two shields instead of one.'), perks: { shields: 2 } },
    ],
  },
  {
    id: 'combo',
    name: t('Kombo', 'Combo'),
    steps: [
      { price: 2, text: t('Kombo vydrží o třetinu déle.', 'The combo lasts a third longer.'), perks: { combo: 1.3 } },
      { price: 3, text: t('Kombo vydrží ještě déle.', 'The combo lasts longer still.'), perks: { combo: 1.7 } },
    ],
  },
  {
    id: 'wings',
    name: t('Obratnost', 'Agility'),
    steps: [
      { price: 2, text: t('Křídla zabírají o kousek rychleji.', 'Your wings answer a little faster.'), perks: { agility: 1.06 } },
      { price: 3, text: t('Zatáčíš jako vlaštovka.', 'You turn like a swallow.'), perks: { agility: 1.12 } },
    ],
  },
];

/** Moonstones that everything learned so far has cost. */
export const spent = (learned: Partial<Record<LessonId, number>>): number =>
  SCHOOL.reduce((sum, lesson) => sum + lesson.steps.slice(0, learned[lesson.id] ?? 0).reduce((n, step) => n + step.price, 0), 0);

/** What the learned steps add up to. */
export const schoolPerks = (learned: Partial<Record<LessonId, number>>): Partial<Perks>[] =>
  SCHOOL.flatMap((lesson) => {
    const step = lesson.steps[(learned[lesson.id] ?? 0) - 1];
    return step ? [step.perks] : [];
  });
