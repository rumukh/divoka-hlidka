import type { Text } from '../learn/types';
import type { Goal } from './progress';

/** Feats: things to be proud of. Each one is booked once and pays stardust. */
export interface Feat {
  id: string;
  name: Text;
  text: Text;
  goal: Goal;
  dust: number;
}

const feat = (id: string, what: Goal['what'], goal: number, dust: number, cs: string, en: string, textCs: string, textEn: string): Feat => ({ id, name: { cs, en }, text: { cs: textCs, en: textEn }, goal: { what, goal }, dust });

/** Those that belong to the library. Without Czech nobody can reach them. */
export const LIBRARY_FEATS: ReadonlySet<string> = new Set(['library', 'pages1', 'pages2', 'letters']);

export const FEATS: readonly Feat[] = [
  feat('first', 'flights', 1, 50, 'První let', 'First flight', 'Doleť poprvé do cíle.', 'Reach the end for the first time.'),
  feat('cave', 'level:mine', 1, 100, 'Ven z jeskyní', 'Out of the caves', 'Poraz kapitána Bodce.', 'Beat Captain Bodec.'),
  feat('pond', 'level:deep', 1, 100, 'Pán rybníka', 'Master of the pond', 'Poraz kapitána Šploucha.', 'Beat Captain Šplouch.'),
  feat('town', 'level:castle', 1, 100, 'Klíč od městečka', 'The key to the town', 'Poraz kapitána Kudlu.', 'Beat Captain Kudla.'),
  feat('storm', 'level:storm', 1, 300, 'Měsíc je zpátky', 'The moon is back', 'Poraz hraběnku Komárulu.', 'Beat Countess Komárula.'),
  feat('library', 'level:blot', 1, 150, 'Nový čtenář', 'A new reader', 'Poraz kapitána Kaňku.', 'Beat Captain Kaňka.'),

  feat('bugs1', 'bugs', 200, 60, 'Svačina', 'A snack', 'Chyť 200 komárů.', 'Catch 200 mosquitoes.'),
  feat('bugs2', 'bugs', 1000, 120, 'Hostina', 'A feast', 'Chyť 1 000 komárů.', 'Catch 1,000 mosquitoes.'),
  feat('bugs3', 'bugs', 3000, 250, 'Postrach komárů', 'Terror of the mosquitoes', 'Chyť 3 000 komárů.', 'Catch 3,000 mosquitoes.'),
  feat('formation1', 'formations', 10, 60, 'Celý roj', 'The whole swarm', 'Chyť 10 rojů do posledního komára.', 'Catch 10 swarms down to the last mosquito.'),
  feat('formation2', 'formations', 60, 150, 'Nikdo neuteče', 'Nobody gets away', 'Chyť 60 rojů do posledního komára.', 'Catch 60 swarms down to the last mosquito.'),
  feat('gold1', 'gold', 1, 60, 'Zlatokop', 'Gold digger', 'Dostihni zlatého komára.', 'Catch a golden mosquito.'),
  feat('gold2', 'gold', 12, 200, 'Zlatá horečka', 'Gold fever', 'Dostihni 12 zlatých komárů.', 'Catch 12 golden mosquitoes.'),
  feat('combo1', 'combo', 25, 60, 'V jednom tahu', 'In one go', 'Udělej kombo 25.', 'Make a combo of 25.'),
  feat('combo2', 'combo', 60, 200, 'Nezastavitelný let', 'Unstoppable', 'Udělej kombo 60.', 'Make a combo of 60.'),

  feat('near', 'near', 60, 80, 'O chlup', 'By a whisker', 'Proleť šedesátkrát těsně kolem překážky.', 'Fly very close past an obstacle sixty times.'),
  feat('passes', 'passes', 60, 80, 'Skrz ucho jehly', 'Through the eye of a needle', 'Proleť čistě šedesáti otvory.', 'Fly cleanly through sixty openings.'),
  feat('parries', 'parries', 25, 80, 'Pinkaná', 'Ping-pong', 'Odraz výpadem 25 kapek.', 'Knock 25 drops away with a dash.'),
  feat('smashed', 'smashed', 40, 80, 'Beran', 'Battering ram', 'Rozbij 40 překážek.', 'Break 40 obstacles.'),
  feat('escapes', 'escapes', 4, 100, 'Rychlejší než povodeň', 'Faster than the flood', 'Uteč čtyřikrát, aniž tě něco dohoní.', 'Escape four times without being caught.'),
  feat('race', 'races', 1, 100, 'Závodník', 'Racer', 'Poraz Rezka v závodě.', 'Beat Rezek in the race.'),
  feat('clean1', 'clean', 1, 100, 'Jako stín', 'Like a shadow', 'Dokonči let bez jediného škrábnutí.', 'Finish a flight without a scratch.'),
  feat('clean2', 'clean', 8, 250, 'Nedotknutelný', 'Untouchable', 'Dokonči osm letů bez jediného škrábnutí.', 'Finish eight flights without a scratch.'),

  feat('sums1', 'firstTry', 50, 80, 'Bystrá hlava', 'Quick mind', 'Vyřeš 50 úloh hned napoprvé.', 'Solve 50 tasks at the first try.'),
  feat('sums2', 'firstTry', 150, 200, 'Chodící kalkulačka', 'Walking calculator', 'Vyřeš 150 úloh hned napoprvé.', 'Solve 150 tasks at the first try.'),
  feat('streak', 'streak', 15, 150, 'Patnáct v řadě', 'Fifteen in a row', 'Vyřeš patnáct úloh za sebou bez chyby.', 'Solve fifteen tasks in a row without a mistake.'),
  feat('skills', 'skills', 8, 250, 'Skoro páťák', 'Nearly a fifth-grader', 'Dotáhni osm dovedností až na nejvyšší stupeň.', 'Take eight skills to the highest level.'),

  feat('pages1', 'pages', 4, 80, 'Čtenář', 'Reader', 'Přečti čtyři stránky Knihy nocí.', 'Read four pages of the Book of Nights.'),
  feat('pages2', 'pages', 24, 300, 'Od začátku do konce', 'From cover to cover', 'Přečti všech 24 stránek Knihy nocí.', 'Read all 24 pages of the Book of Nights.'),
  feat('letters', 'letters', 12, 200, 'Slovo ze zlata', 'A word of gold', 'Najdi všech 12 zlatých písmen.', 'Find all 12 golden letters.'),

  feat('secret1', 'passages', 1, 60, 'Tajná chodba', 'A secret passage', 'Najdi první tajnou chodbu.', 'Find your first secret passage.'),
  feat('secret2', 'secrets', 16, 300, 'Mapa v hlavě', 'A map in your head', 'Najdi všech 16 tajných chodeb.', 'Find all 16 secret passages.'),
  feat('stones', 'stones', 48, 300, 'Celý poklad', 'The whole treasure', 'Najdi všech 48 měsíčních kamenů.', 'Find all 48 moonstones.'),
  feat('badges', 'badges', 40, 200, 'Plná hruď', 'A chest full of badges', 'Získej 40 odznaků.', 'Earn 40 badges.'),
  feat('platinum', 'platinum', 8, 250, 'Platinová sbírka', 'Platinum collection', 'Získej osm platinových medailí.', 'Win eight platinum medals.'),
  feat('wild', 'wild', 4, 200, 'Divoká křídla', 'Wild wings', 'Zvládni čtyři divoké lety.', 'Finish four wild flights.'),
  feat('dark', 'dark', 4, 200, 'Vidím ušima', 'I see with my ears', 'Zvládni čtyři lety potmě.', 'Finish four flights in the dark.'),
  feat('mirror', 'mirror', 4, 200, 'Zrcadlo, zrcadlo', 'Mirror, mirror', 'Zvládni čtyři zrcadlové lety.', 'Finish four mirror flights.'),
  feat('nights', 'nights', 7, 200, 'Celý týden na hlídce', 'A whole week on patrol', 'Vyleť na noční hlídku v sedmi různých nocích.', 'Fly the night patrol on seven different nights.'),
];
