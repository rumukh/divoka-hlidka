import { describe, expect, it } from 'vitest';
import { LESSONS } from '../../src/learn/lessons';
import { toSpeech } from '../../src/learn/speech';
import { COMBINATIONS, draw, texts } from './checks';

describe('toSpeech in Czech', () => {
  it.each([
    // Operators and gaps
    ['Kolik je 6 · 4?', 'Kolik je šest krát čtyři?'],
    ['47 + 28 = 75', 'čtyřicet sedm plus dvacet osm rovná se sedmdesát pět'],
    ['Kolik je 28 : 4?', 'Kolik je dvacet osm děleno čtyřmi?'],
    ['36 : □ = 9', 'třicet šest děleno kolika rovná se devět'],
    ['□ + 8 = 15', 'kolik plus osm rovná se patnáct'],
    ['100 − 36', 'sto minus třicet šest'],
    ['(2 + 4) · 3', 'závorka dva plus čtyři, konec závorky, krát tři'],
    ['Zkouška: 23 + 8 = 31.', 'Zkouška: dvacet tři plus osm rovná se třicet jedna.'],
    // Units
    ['2 m = □ cm', 'dva metry rovná se kolik centimetrů'],
    ['1 m 20 cm', 'jeden metr dvacet centimetrů'],
    ['Do 1 kg chybí 300 g.', 'Do jednoho kilogramu chybí tři sta gramů.'],
    ['1 kg = 1\u00A0000 g', 'jeden kilogram rovná se tisíc gramů'],
    ['Stojí 1 Kč, 2 Kč, 5 Kč.', 'Stojí jednu korunu, dvě koruny, pět korun.'],
    ['Od 35 cm do 1 m', 'Od třiceti pěti centimetrů do jednoho metru'],
    // Time
    ['Rezek vyletí v 19:40 a vrátí se ve 20:15.', 'Rezek vyletí v devatenáct hodin čtyřicet minut a vrátí se ve dvacet hodin patnáct minut.'],
    ['Od 19:10 do 19:45', 'Od devatenácti hodin deseti minut do devatenácti hodin čtyřiceti pěti minut'],
    ['Je 1:05.', 'Je jedna hodina pět minut.'],
    ['Je 8:00.', 'Je osm hodin.'],
    // Case and gender
    ['Na leknínu sedí 2 žáby a 1 komár.', 'Na leknínu sedí dvě žáby a jeden komár.'],
    ['Chytil 1 žábu a 21 komárů.', 'Chytil jednu žábu a dvacet jedna komárů.'],
    ['Kolik je polovina ze 12?', 'Kolik je polovina ze dvanácti?'],
    ['Na 3 větvích visí po 5 netopýrech.', 'Na třech větvích visí po pěti netopýrech.'],
    ['ve 4 řadách', 've čtyřech řadách'],
    ['Číslo mezi 40 a 50.', 'Číslo mezi čtyřiceti a padesáti.'],
    ['Tady jsou 4 celé a 2 půlky.', 'Tady jsou čtyři celé a dvě půlky.'],
    ['Kolikrát se 9 vejde do 50?', 'Kolikrát se devět vejde do padesáti?'],
    ['Od 1 se 8 odečíst nedá.', 'Od jedné se osm odečíst nedá.'],
    ['Kolikrát se 100 g vejde do 400 g?', 'Kolikrát se sto gramů vejde do čtyř set gramů?'],
    ['Tlapka dělí 12 komárů mezi 4 kamarády.', 'Tlapka dělí dvanáct komárů mezi čtyři kamarády.'],
    ['Mezi 5 lampiony jsou jen 4 mezery.', 'Mezi pěti lampiony jsou jen čtyři mezery.'],
    ['Porovnej to se 3\u00A0020 g.', 'Porovnej to se třemi tisíci dvaceti gramy.'],
    ['48krát', 'čtyřicetosmkrát'],
    ['V 5. obrazci', 'V pátém obrazci'],
    // Punctuation
    ['Vlnka – ta malá – letí.', 'Vlnka, ta malá, letí.'],
    ['„Myslím si číslo,“ houká Hůkalka.', 'Myslím si číslo, houká Hůkalka.'],
    ['Leť do tunelu ANO.', 'Leť do tunelu ano.'],
  ])('%s', (written, spoken) => {
    expect(toSpeech(written, 'cs')).toBe(spoken);
  });
});

describe('toSpeech in English', () => {
  it.each([
    ['What is 6 · 4?', 'What is 6 times 4?'],
    ['28 : 4 = 7', '28 divided by 4 equals 7'],
    ['□ + 8 = 15', 'what plus 8 equals 15'],
    ['1 h 20 min', '1 hour 20 minutes'],
    ['It is 7:30.', 'It is 7:30.'],
    ['There are 5 – look!', 'There are 5, look!'],
  ])('%s', (written, spoken) => {
    expect(toSpeech(written, 'en')).toBe(spoken);
  });
});

describe('everything that is read aloud', () => {
  const all = [...COMBINATIONS.flatMap((combination) => draw(combination, 30)).flatMap(texts), ...LESSONS.flatMap(({ title, steps }) => [title, ...steps.map(({ text }) => text)])];

  it('leaves no digits, signs or abbreviations to a Czech voice', () => {
    for (const { cs } of all) {
      const spoken = toSpeech(cs, 'cs');
      expect(spoken, cs).not.toMatch(/[\d+−·=<>□()„“/]|(?<!\p{L})(?:cm|mm|km|kg|min|Kč|m|g|h)(?!\p{L})|\s{2}|\s[.,!?]/u);
    }
  });

  it('leaves no signs to an English voice', () => {
    for (const { en } of all) expect(toSpeech(en, 'en'), en).not.toMatch(/[−·=□„“”()]|\d (?:cm|mm|km|kg|min|m|g|h)(?!\p{L})/u);
  });
});
