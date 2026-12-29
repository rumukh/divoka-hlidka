import type { Text } from '../learn/types';
import type { PostPerks } from './perks';
import type { PostGoal } from './progress';

/** The postwoman and her colleagues from all over the world. Each of them moves in a way of her own; they join when their quest is done. */
export type ColleagueId = 'vlocka' | 'assapan' | 'vakoveverka' | 'poletucha' | 'zrzka';

export interface Colleague {
  id: ColleagueId;
  /** null: called as the child has named her. */
  name: string | null;
  species: Text;
  latin: string;
  /** Where they live, and something true about them. */
  home: Text;
  fact: Text;
  /** What she does better than the others. */
  talent: Text;
  perks: Partial<PostPerks>;
  /** Bars on her card, 1 to 5. */
  bars: { run: number; jump: number; glide: number; nose: number };
  /** null: there from the start. */
  goal: PostGoal | null;
  /** The same in words. */
  quest: Text;
}

const t = (cs: string, en: string): Text => ({ cs, en });

export const COLLEAGUES: readonly Colleague[] = [
  {
    id: 'vlocka',
    name: null,
    species: t('Poletuška slovanská', 'Siberian flying squirrel'),
    latin: 'Pteromys volans',
    home: t('Od Finska přes Sibiř až po Japonsko', 'From Finland across Siberia to Japan'),
    fact: t('Nelétá, ale plachtí: mezi předními a zadními tlapkami má kožní blánu. Doplachtí i přes padesát metrů.', 'It does not fly but glide: there is a flap of skin between its front and back legs. It can glide more than fifty metres.'),
    talent: t('Umí od všeho trochu a lovci si jí hned tak nevšimnou.', 'She is good at everything, and the hunters do not notice her easily.'),
    perks: { quiet: 1.25 },
    bars: { run: 3, jump: 3, glide: 3, nose: 3 },
    goal: null,
    quest: t('Tvoje pošťačka. Je s tebou od začátku.', 'Your postwoman. She has been with you from the start.'),
  },
  {
    id: 'assapan',
    name: 'Maple',
    species: t('Poletuška severní', 'Northern flying squirrel'),
    latin: 'Glaucomys sabrinus',
    home: t('Lesy Kanady a Spojených států', 'The forests of Canada and the United States'),
    fact: t('Ráda jí houby. Jejich výtrusy roznáší po lese, a tím pomáhá stromům růst.', 'It loves to eat fungi. It spreads their spores all over the forest and so helps the trees to grow.'),
    talent: t('Je nejrychlejší ze všech, na zemi i na kmeni.', 'She is the quickest of all, on the ground and on a trunk.'),
    perks: { run: 1.08, climb: 1.35 },
    bars: { run: 5, jump: 3, glide: 2, nose: 3 },
    goal: { what: 'parts', goal: 1 },
    quest: t('Rozdej poštu v celém lese.', 'Deliver the mail in the whole forest.'),
  },
  {
    id: 'zrzka',
    name: 'Zrzka',
    species: t('Veverka obecná', 'Red squirrel'),
    latin: 'Sciurus vulgaris',
    home: t('České lesy a parky', 'Czech forests and parks'),
    fact: t('Plachtit neumí. Na podzim si zahrabává oříšky a spoustu z nich už nikdy nenajde. Rostou z nich nové stromy.', 'It cannot glide. In autumn it buries nuts and never finds many of them again. New trees grow from them.'),
    talent: t('Vyskočí nejvýš. Místo plachtění má deštník.', 'She jumps the highest. Instead of gliding she uses an umbrella.'),
    perks: { jump: 1.28, sink: 1.12 },
    bars: { run: 4, jump: 5, glide: 1, nose: 3 },
    goal: { what: 'races', goal: 1 },
    quest: t('Poraz ji v závodě po střechách.', 'Beat her in the race over the roofs.'),
  },
  {
    id: 'vakoveverka',
    name: 'Eukalypta',
    species: t('Vakoveverka létavá', 'Sugar glider'),
    latin: 'Petaurus breviceps',
    home: t('Austrálie', 'Australia'),
    fact: t('Není to veverka, ale vačnatec: mláďata nosí ve vaku jako klokan. Miluje sladkou mízu.', 'It is not a squirrel but a marsupial: it carries its young in a pouch like a kangaroo. It loves sweet sap.'),
    talent: t('Oříšky k ní letí z veliké dálky a unese o šišku víc.', 'Nuts come flying to her from far away, and she carries one more cone.'),
    perks: { magnet: 2, cones: 1 },
    bars: { run: 3, jump: 3, glide: 3, nose: 5 },
    goal: { what: 'letters', goal: 60 },
    quest: t('Najdi 60 ztracených dopisů.', 'Find 60 lost letters.'),
  },
  {
    id: 'poletucha',
    name: 'Sakura',
    species: t('Poletucha bělolící', 'Japanese giant flying squirrel'),
    latin: 'Petaurista leucogenys',
    home: t('Horské lesy Japonska', 'The mountain forests of Japan'),
    fact: t('I s ocasem měří skoro metr. V Japonsku se jí říká musasabi a doplachtí víc než sto metrů.', 'It is nearly a metre long, tail included. In Japan it is called musasabi, and it can glide more than a hundred metres.'),
    talent: t('Plachtí ze všech nejdál.', 'She glides the farthest of all.'),
    perks: { sink: 0.74, glide: 1.06, run: 0.97 },
    bars: { run: 2, jump: 3, glide: 5, nose: 3 },
    goal: { what: 'parts', goal: 3 },
    quest: t('Dones poštu až na vrcholky hor.', 'Take the mail up to the mountain tops.'),
  },
];

export const colleague = (id: ColleagueId): Colleague => COLLEAGUES.find((c) => c.id === id) as Colleague;
