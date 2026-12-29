import { describe, expect, it } from 'vitest';
import { MONTHS, NOUNS, UNITS, count, figure, fraction, fractionOf, from, inNum, many, num, ofThem, ordinal, past, plural, times, timesSpoken, toNum, typo, verb, withNum, words } from '../../src/learn/czech';
import { countEn, fractionOfEn, timesAsMany, timesEn } from '../../src/learn/english';
import { plain } from './truth';

const shown = (text: string): string => text.replace(/\u00A0/g, '_');

describe('Czech nouns after numbers', () => {
  it('has three forms: one, two to four, five and more', () => {
    expect([1, 2, 4, 5, 21, 100].map(plural)).toEqual([0, 1, 1, 2, 2, 2]);
    expect([1, 3, 5].map((n) => plain(count(n, NOUNS.mosquito)))).toEqual(['1 komár', '3 komáři', '5 komárů']);
    expect([1, 3, 5].map((n) => plain(count(n, NOUNS.mosquito, 'acc')))).toEqual(['1 komára', '3 komáry', '5 komárů']);
    expect([1, 3, 5].map((n) => plain(count(n, NOUNS.window)))).toEqual(['1 okno', '3 okna', '5 oken']);
    expect([1, 2, 5].map((n) => plain(count(n, NOUNS.firefly, 'acc')))).toEqual(['1 světlušku', '2 světlušky', '5 světlušek']);
    expect(plain(count(3, NOUNS.child))).toBe('3 děti');
    expect(plain(count(5, NOUNS.bat, 'loc'))).toBe('5 netopýrech');
    expect(plain(count(4, NOUNS.cube, 'gen'))).toBe('4 kostek');
    expect(many(NOUNS.frog)).toBe('žab');
  });

  it('keeps the number and its noun together, also above a thousand', () => {
    expect(shown(count(1000, UNITS.g))).toBe('1_000_gramů');
    expect(shown(num(12500))).toBe('12_500');
  });

  it('gives every noun complete forms', () => {
    for (const [key, noun] of Object.entries({ ...NOUNS, ...UNITS })) {
      expect(noun.nom, key).toHaveLength(3);
      expect(noun.acc, key).toHaveLength(3);
      for (const form of [...noun.nom, ...noun.acc, noun.loc, ...noun.en]) expect(form, key).toMatch(/^[\p{L} ]+$/u);
      // Only animate masculine and feminine nouns change in the accusative.
      if (noun.gender === 'mi' || noun.gender === 'n') expect(noun.acc, key).toEqual(noun.nom);
      if (noun.gender === 'ma') expect(noun.acc[0], key).not.toBe(noun.nom[0]);
    }
  });
});

describe('Czech verbs after numbers', () => {
  it('is singular for one and for five and more', () => {
    expect([1, 2, 4, 5, 12].map((n) => verb(n, 'zbývá', 'zbývají'))).toEqual(['zbývá', 'zbývají', 'zbývají', 'zbývá', 'zbývá']);
  });

  it('agrees in the past tense', () => {
    expect([1, 3, 5].map((n) => past(n, NOUNS.mosquito, 'letěl'))).toEqual(['letěl', 'letěli', 'letělo']);
    expect([1, 3, 5].map((n) => past(n, NOUNS.firefly, 'svítil'))).toEqual(['svítila', 'svítily', 'svítilo']);
    expect([1, 3, 5].map((n) => past(n, NOUNS.window, 'svítil'))).toEqual(['svítilo', 'svítila', 'svítilo']);
    expect([1, 3].map((n) => past(n, NOUNS.lampion, 'visel'))).toEqual(['visel', 'visely']);
    expect(past(3, NOUNS.child, 'přišel', 'přišl')).toBe('přišly');
  });

  it('uses "jich" only next to five and more', () => {
    expect([3, 5].map(ofThem)).toEqual(['', 'jich ']);
  });
});

describe('Czech number words', () => {
  it('declines', () => {
    expect(words(2, 'nom', 'f')).toBe('dvě');
    expect(words(3, 'ins')).toBe('třemi');
    expect(words(24, 'gen')).toBe('dvaceti čtyř');
    expect(words(21, 'nom', 'ma')).toBe('dvacet jedna');
    expect(words(200)).toBe('dvě stě');
    expect(words(340, 'gen')).toBe('tří set čtyřiceti');
    expect(words(1000, 'gen')).toBe('tisíce');
    expect(words(2050)).toBe('dva tisíce padesát');
    expect(words(205_030)).toBe('dvě stě pět tisíc třicet');
    expect(words(340_002, 'gen')).toBe('tří set čtyřiceti tisíc dvou');
    expect(words(1_000_000, 'gen')).toBe('milionu');
  });

  it('knows multiples, ordinals, fractions and names of numbers', () => {
    expect([1, 2, 3, 12, 48].map(times)).toEqual(['jednou', 'dvakrát', 'třikrát', 'dvanáctkrát', '48krát']);
    expect(timesSpoken(48)).toBe('čtyřicetosmkrát');
    expect([ordinal(1), ordinal(3, 'locM'), ordinal(5), ordinal(6, 'genF'), ordinal(7, 'accF')]).toEqual(['první', 'třetím', 'pátý', 'šesté', 'sedmou']);
    expect([ordinal(3, 'genM'), ordinal(21, 'genM'), ordinal(27, 'genM'), ordinal(30, 'genM'), ordinal(31, 'genM')]).toEqual(['třetího', 'dvacátého prvního', 'dvacátého sedmého', 'třicátého', 'třicátého prvního']);
    expect(MONTHS).toHaveLength(12);
    expect([fraction(3), fraction(4, 'acc'), fraction(2, 'gen')]).toEqual(['třetina', 'čtvrtinu', 'poloviny']);
    expect([fractionOf(1, 3), fractionOf(2, 3), fractionOf(5, 6)]).toEqual(['jedna třetina', 'dvě třetiny', 'pět šestin']);
    expect([figure(4), figure(6, 'acc'), figure(4, 'dat')]).toEqual(['čtyřka', 'šestku', 'čtyřce']);
  });

  it('adds a vowel to prepositions where the number is hard to say', () => {
    expect([2, 4, 5, 8, 12, 16, 20, 36, 60, 80, 100, 1000].map((n) => `${from(n)} ${n}`)).toEqual([
      'ze 2', 'ze 4', 'z 5', 'z 8', 'ze 12', 'ze 16', 'ze 20', 'ze 36', 'ze 60', 'z 80', 'ze 100', 'z 1000',
    ]);
    // The first word counts: dvanáct tisíc, sto dvacet tisíc, osm set.
    expect([12_345, 120_000, 800, 482, 5_026].map((n) => `${from(n)} ${n}`)).toEqual(['ze 12345', 'ze 120000', 'z 800', 'ze 482', 'z 5026']);
    expect([3, 5, 6, 20].map((n) => `${inNum(n)} ${n}`)).toEqual(['ve 3', 'v 5', 'v 6', 've 20']);
    expect([4, 7, 9].map((n) => `${withNum(n)} ${n}`)).toEqual(['se 4', 'se 7', 's 9']);
    expect([2, 15, 40].map((n) => `${toNum(n)} ${n}`)).toEqual(['ke 2', 'k 15', 'ke 40']);
  });
});

describe('Czech typography', () => {
  it.each([
    ['Kolik je 3 · (4 + 5)?', 'Kolik je 3_·_(4_+_5)?'],
    ['45 − 15 : 5 = □', '45_−_15_:_5_=_□'],
    ['Provázek měří 1 m 20 cm.', 'Provázek měří 1_m_20_cm.'],
    ['Tlapka má 12 komárů.', 'Tlapka má 12_komárů.'],
    ['Letí k rybníku a v noci u lesa.', 'Letí k_rybníku a_v_noci u_lesa.'],
    ['Zkouška: 6 · 7 = 42', 'Zkouška: 6_·_7_=_42'],
    ['Rezek – ten hubený – spí.', 'Rezek_– ten hubený_– spí.'],
    ['Číslo 5 je málo.', 'Číslo 5 je málo.'],
  ])('%s', (before, after) => {
    expect(shown(typo(before))).toBe(after);
  });
});

describe('English for parents', () => {
  it('counts and compares', () => {
    expect([1, 5].map((n) => plain(countEn(n, NOUNS.mosquito)))).toEqual(['1 mosquito', '5 mosquitoes']);
    expect([1, 2, 3].map(timesEn)).toEqual(['once', 'twice', 'three times']);
    expect([timesAsMany(3, false), timesAsMany(2, true), timesAsMany(3, true), timesAsMany(48, true)]).toEqual(['three times as many', 'half as many', 'a third as many', '48 times fewer']);
    expect(fractionOfEn(2, 3)).toBe('two thirds');
  });
});
