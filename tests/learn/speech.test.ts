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
    // Dates
    ['Dnes je 27. října.', 'Dnes je dvacátého sedmého října.'],
    ['Za kolik dní bude 3. listopadu?', 'Za kolik dní bude třetího listopadu?'],
    ['Kolik dní to je od 23. do 30. září?', 'Kolik dní to je od dvacátého třetího do třicátého září?'],
    ['Z Borku jede 3. vlak ve 14:35.', 'Z Borku jede třetí vlak ve čtrnáct hodin třicet pět minut.'],
    ['Klára jde na poštu ve středu v 9:41.', 'Klára jde na poštu ve středu v devět hodin čtyřicet jedna minut.'],
    // Large numbers, prices and sums on paper
    ['Které číslo je hned za 205\u00A0030?', 'Které číslo je hned za dvě stě pět tisíc třicet?'],
    ['999\u00A0999 + 1 = 1\u00A0000\u00A0000', 'devět set devadesát devět tisíc devět set devadesát devět plus jedna rovná se milion'],
    ['Zaplatí 1\u00A0250 Kč.', 'Zaplatí tisíc dvě stě padesát korun.'],
    ['Dopis do 50 g stojí 30 Kč.', 'Dopis do padesáti gramů stojí třicet korun.'],
    ['Kolik je 1\u00A0003 − 257?', 'Kolik je tisíc tři minus dvě stě padesát sedm?'],
    ['437 : 5 = 87 a zbudou 2.', 'čtyři sta třicet sedm děleno pěti rovná se osmdesát sedm a zbudou dva.'],
    // Points and lines
    ['Úsečka AB začíná v bodě A a končí v bodě B.', 'Úsečka á bé začíná v bodě á a končí v bodě bé.'],
    ['Na kterém obrázku je polopřímka LK?', 'Na kterém obrázku je polopřímka el ká?'],
    ['Bod X je průsečík přímek m a n.', 'Bod iks je průsečík přímek em a en.'],
    ['Bod C leží na přímce p i na přímce q.', 'Bod cé leží na přímce pé i na přímce kvé.'],
    ['Přejeď prstem od bodu A k bodu B.', 'Přejeď prstem od bodu á k bodu bé.'],
    ['Najdi nejdřív střed S. Kde je?', 'Najdi nejdřív střed es. Kde je?'],
    ['Přímka a úsečka. A je to.', 'Přímka a úsečka. A je to.'],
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

  it('spells the names of points and lines', () => {
    const lines = COMBINATIONS.filter(({ skill }) => skill === 'geometry.lines').flatMap((combination) => draw(combination, 60)).flatMap(texts);
    for (const { cs } of lines) expect(toSpeech(cs, 'cs'), cs).not.toMatch(/\p{L} [A-Z]{1,3}(?!\p{L})|(?<!\p{L})[e-hl-np-rt](?!\p{L})/u);
  });

  it('leaves no signs to an English voice', () => {
    for (const { en } of all) expect(toSpeech(en, 'en'), en).not.toMatch(/[−·=□„“”()]|\d (?:cm|mm|km|kg|min|m|g|h)(?!\p{L})/u);
  });
});
