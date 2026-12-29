import type { Text } from '../learn/types';
import type { PostPerks } from './perks';

/**
 * Poštovní kurz: what can be learned for rare stamps. There are 36 stamps in the 12 rounds, and that is exactly what everything
 * costs together.
 */
export type CourseId = 'run' | 'jump' | 'glide' | 'pockets' | 'express' | 'quiet' | 'cover';

export interface PostCourse {
  id: CourseId;
  name: Text;
  /** Every step replaces the one before it. */
  steps: readonly { price: number; text: Text; perks: Partial<PostPerks> }[];
}

const t = (cs: string, en: string): Text => ({ cs, en });

export const COURSE: readonly PostCourse[] = [
  {
    id: 'run',
    name: t('Rychlé tlapky', 'Quick paws'),
    steps: [
      { price: 1, text: t('Běháš a šplháš o kousek rychleji.', 'You run and climb a little faster.'), perks: { run: 1.04, climb: 1.12 } },
      { price: 2, text: t('Po kmeni vyběhneš jako po schodech.', 'You run up a trunk as if it were a staircase.'), perks: { run: 1.07, climb: 1.3 } },
      { price: 2, text: t('Nejrychlejší tlapky v celém lese.', 'The quickest paws in the whole forest.'), perks: { run: 1.11, climb: 1.45 } },
    ],
  },
  {
    id: 'jump',
    name: t('Pružné nohy', 'Springy legs'),
    steps: [
      { price: 2, text: t('Vyskočíš o kousek výš.', 'You jump a little higher.'), perks: { jump: 1.1 } },
      { price: 3, text: t('Skáčeš, jako by ti v tlapkách byly pružiny.', 'You jump as if there were springs in your paws.'), perks: { jump: 1.2 } },
    ],
  },
  {
    id: 'glide',
    name: t('Široká blána', 'A wide sail'),
    steps: [
      { price: 1, text: t('Při plachtění klesáš pomaleji.', 'You sink more slowly when you glide.'), perks: { sink: 0.92 } },
      { price: 2, text: t('Doplachtíš dál a rychleji.', 'You glide farther and faster.'), perks: { sink: 0.86, glide: 1.05 } },
      { price: 3, text: t('Plachtíš jako list, kterému se nechce na zem.', 'You glide like a leaf that does not want to touch the ground.'), perks: { sink: 0.78, glide: 1.08 } },
    ],
  },
  {
    id: 'pockets',
    name: t('Plné kapsy', 'Full pockets'),
    steps: [
      { price: 1, text: t('Uneseš o šišku víc a oříšky k tobě přiletí z větší dálky.', 'You carry one more cone, and nuts come to you from farther away.'), perks: { cones: 1, magnet: 1.3 } },
      { price: 2, text: t('Uneseš pět šišek a oříšky k tobě letí samy.', 'You carry five cones, and nuts fly to you by themselves.'), perks: { cones: 2, magnet: 1.7 } },
    ],
  },
  {
    id: 'express',
    name: t('Expresní pošta', 'Express mail'),
    steps: [
      { price: 2, text: t('Expres vydrží o třetinu déle.', 'The express lasts a third longer.'), perks: { express: 1.3 } },
      { price: 3, text: t('Expres se nabíjí mnohem rychleji.', 'The express charges much faster.'), perks: { express: 1.3, charge: 1.4 } },
    ],
  },
  {
    id: 'quiet',
    name: t('Tichá chůze', 'Silent steps'),
    steps: [
      { price: 1, text: t('Lovcům trvá déle, než si tě všimnou.', 'Hunters need longer to notice you.'), perks: { quiet: 1.3 } },
      { price: 2, text: t('Ze sítě se vysmekneš dvakrát rychleji.', 'You slip out of a net twice as fast.'), perks: { quiet: 1.4, escape: 2 } },
      { price: 3, text: t('Kolem lovců projdeš skoro jako stín.', 'You walk past the hunters almost like a shadow.'), perks: { quiet: 1.9, escape: 2.4 } },
    ],
  },
  {
    id: 'cover',
    name: t('Doporučeně', 'Registered mail'),
    steps: [
      { price: 2, text: t('Jedna rána nebo síť ti neublíží. S každou vyřešenou úlohou se ochrana obnoví.', 'One blow or net does no harm. The protection comes back with every solved task.'), perks: { shields: 1 } },
      { price: 4, text: t('Dvě ochrany místo jedné.', 'Two protections instead of one.'), perks: { shields: 2 } },
    ],
  },
];

export type Learned = Partial<Record<CourseId, number>>;

/** Stamps that everything learned so far has cost. */
export const courseCost = (learned: Learned): number => COURSE.reduce((sum, { id, steps }) => sum + steps.slice(0, learned[id] ?? 0).reduce((n, step) => n + step.price, 0), 0);

/** What the learned steps add up to. */
export const coursePerks = (learned: Learned): Partial<PostPerks>[] =>
  COURSE.flatMap(({ id, steps }) => {
    const step = steps[(learned[id] ?? 0) - 1];
    return step ? [step.perks] : [];
  });
