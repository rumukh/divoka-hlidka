import type { Text } from '../learn/types';
import type { PostGoal } from './progress';

/** Medals for good work: things to be proud of. Each one is booked once and pays nuts. */
export interface PostFeat {
  id: string;
  name: Text;
  text: Text;
  goal: PostGoal;
  nuts: number;
}

const feat = (id: string, what: PostGoal['what'], goal: number, nuts: number, cs: string, en: string, textCs: string, textEn: string): PostFeat => ({ id, name: { cs, en }, text: { cs: textCs, en: textEn }, goal: { what, goal }, nuts });

export const POST_FEATS: readonly PostFeat[] = [
  feat('first', 'rounds', 1, 50, 'První obchůzka', 'First round', 'Projdi poprvé celou obchůzku.', 'Finish a whole round for the first time.'),
  feat('woods', 'round:crowns', 1, 100, 'Les má poštu', 'The forest has its mail', 'Uteč kuně a doruč dopisy v celém lese.', 'Escape the marten and deliver the letters in the whole forest.'),
  feat('streets', 'round:station', 1, 100, 'Městečko čte', 'The town is reading', 'Rozdej poštu v celém městečku.', 'Deliver the mail in the whole town.'),
  feat('peaks', 'round:aurora', 1, 100, 'Pošta na konci světa', 'Mail at the end of the world', 'Dones poštu až pod polární záři.', 'Take the mail to the northern lights.'),
  feat('eve', 'round:eve', 1, 300, 'Všechno doručeno', 'Everything delivered', 'Doruč i ten poslední dopis.', 'Deliver even the very last letter.'),

  feat('letters1', 'letters', 40, 60, 'Plná brašna', 'A full bag', 'Najdi 40 dopisů.', 'Find 40 letters.'),
  feat('letters2', 'letters', 150, 150, 'Dopis za dopisem', 'Letter after letter', 'Najdi 150 dopisů.', 'Find 150 letters.'),
  feat('letters3', 'letters', 400, 300, 'Hora dopisů', 'A mountain of letters', 'Najdi 400 dopisů.', 'Find 400 letters.'),
  feat('nuts', 'nuts', 5000, 150, 'Zásoby na zimu', 'Winter supplies', 'Nasbírej 5 000 oříšků.', 'Collect 5,000 nuts.'),
  feat('combo1', 'combo', 25, 60, 'V jednom tahu', 'In one go', 'Udělej kombo 25.', 'Make a combo of 25.'),
  feat('combo2', 'combo', 50, 200, 'Nezastavitelná pošta', 'Unstoppable mail', 'Udělej kombo 50.', 'Make a combo of 50.'),

  feat('glide1', 'farthest', 60, 80, 'Jako list ve větru', 'Like a leaf in the wind', 'Doplachti v jednom kuse 60 metrů.', 'Glide 60 metres in one go.'),
  feat('glide2', 'farthest', 200, 200, 'Až na druhý konec údolí', 'Across the whole valley', 'Doplachti v jednom kuse 200 metrů.', 'Glide 200 metres in one go.'),
  feat('glided', 'glided', 10000, 200, 'Deset kilometrů vzduchem', 'Ten kilometres by air', 'Naplachti dohromady 10 000 metrů.', 'Glide 10,000 metres altogether.'),
  feat('climbed', 'climbed', 1000, 120, 'Kilometr do výšky', 'A kilometre upwards', 'Vyšplhej dohromady 1 000 metrů.', 'Climb 1,000 metres altogether.'),

  feat('dizzy', 'dizzy', 40, 80, 'Přesná muška', 'A good shot', 'Tref lovce šiškou čtyřicetkrát.', 'Hit hunters with a cone forty times.'),
  feat('unseen1', 'unseen', 10, 60, 'Jako myška', 'Quiet as a mouse', 'Projdi kolem deseti lovců tak, že tě nikdo neuvidí.', 'Walk past ten hunters without being seen.'),
  feat('unseen2', 'unseen', 60, 200, 'Stín lesa', 'Shadow of the forest', 'Projdi kolem šedesáti lovců tak, že tě nikdo neuvidí.', 'Walk past sixty hunters without being seen.'),
  feat('sprung', 'sprung', 25, 100, 'Sklapla naprázdno', 'Snapped at nothing', 'Spusť šiškou 25 pastí.', 'Set off 25 traps with a cone.'),
  feat('freed', 'freed', 6, 150, 'Dveře dokořán', 'Doors wide open', 'Pusť z klecí šest zvířat.', 'Let six animals out of their cages.'),
  feat('near', 'near', 60, 80, 'O chlup', 'By a whisker', 'Proběhni šedesátkrát těsně kolem nebezpečí.', 'Run very close past a danger sixty times.'),
  feat('escapes', 'escapes', 4, 100, 'Rychlejší než lavina', 'Faster than an avalanche', 'Uteč čtyřikrát, aniž tě něco dohoní.', 'Escape four times without being caught.'),
  feat('race', 'races', 1, 100, 'Králové střech', 'Champions of the roofs', 'Poraz Zrzku v závodě.', 'Beat Zrzka in the race.'),
  feat('clean1', 'clean', 1, 100, 'Bez škrábnutí', 'Not a scratch', 'Projdi obchůzku bez jediné rány, sítě a pádu.', 'Finish a round without a single blow, net or fall.'),
  feat('clean2', 'clean', 6, 250, 'Nedotknutelná pošta', 'Untouchable mail', 'Projdi šest obchůzek bez jediné rány, sítě a pádu.', 'Finish six rounds without a single blow, net or fall.'),

  feat('tasks1', 'firstTry', 50, 80, 'Bystrá hlava', 'Quick mind', 'Vyřeš v poštovní službě 50 úloh hned napoprvé.', 'Solve 50 tasks at the first try while on duty.'),
  feat('tasks2', 'firstTry', 150, 200, 'Hlava celé pošty', 'Brain of the post office', 'Vyřeš v poštovní službě 150 úloh hned napoprvé.', 'Solve 150 tasks at the first try while on duty.'),
  feat('streak', 'streak', 15, 150, 'Patnáct v řadě', 'Fifteen in a row', 'Vyřeš patnáct úloh za sebou bez chyby.', 'Solve fifteen tasks in a row without a mistake.'),
  feat('pages1', 'pages', 5, 80, 'Listovní tajemství', 'Postal secrecy', 'Přečti pět dopisů bez obálky.', 'Read five letters without an envelope.'),
  feat('pages2', 'pages', 15, 200, 'Celá hromádka', 'The whole pile', 'Přečti patnáct dopisů bez obálky.', 'Read fifteen letters without an envelope.'),

  feat('stamps1', 'stamps', 12, 100, 'Sbírka známek', 'A stamp collection', 'Najdi 12 vzácných známek.', 'Find 12 rare stamps.'),
  feat('stamps2', 'stamps', 36, 400, 'Album je plné', 'The album is full', 'Najdi všech 36 vzácných známek.', 'Find all 36 rare stamps.'),
  feat('hollows', 'hollows', 12, 300, 'Všechny dutiny', 'Every hollow', 'Objev tajnou dutinu v každé obchůzce.', 'Discover the secret hollow in every round.'),
  feat('gold', 'gold', 12, 300, 'Zlatá pošta', 'Golden mail', 'Získej v každé obchůzce aspoň zlato.', 'Win at least gold in every round.'),
  feat('badges', 'badges', 40, 300, 'Kabát plný odznaků', 'A coat full of badges', 'Získej 40 odznaků.', 'Win 40 badges.'),
  feat('modes', 'night', 6, 200, 'Noční směna', 'Night shift', 'Projdi v noci šest obchůzek.', 'Walk six rounds at night.'),
  feat('days', 'days', 7, 200, 'Týden ve službě', 'A week on duty', 'Rozdej sedmkrát denní poštu.', 'Deliver the daily mail seven times.'),
];
