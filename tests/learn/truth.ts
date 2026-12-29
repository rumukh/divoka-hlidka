/**
 * A second opinion: works out the right answer of a task from what the child can read and see,
 * without looking at how the generator made it. Every sentence pattern the generators use is
 * understood here on its own, so a wrong direction ("o 4 více než…") or a wrong number shows up.
 */

import type { ClockFigure, Figure, GridFigure, Task } from '../../src/learn/types';
import { POST_SOLVERS } from './truth-post';

/** Plain spaces, and thousands without a gap. */
export const plain = (text: string): string => text.replace(/\u00A0/g, ' ').replace(/(\d) (?=\d{3}(?!\d))/g, '$1');

export const numbers = (text: string): number[] => (plain(text).match(/\d+/g) ?? []).map(Number);

const only = (text: string): number => {
  const found = numbers(text);
  if (found.length !== 1) throw new Error(`one number expected in "${text}"`);
  return found[0] as number;
};

// ---------------------------------------------------------------------------------------------
// Arithmetic
// ---------------------------------------------------------------------------------------------

/** Evaluates "3 · (4 + 5) − 2"; NaN when a division leaves a remainder. */
export function evaluate(expression: string): number {
  const tokens = plain(expression).match(/\d+|[+−·:()]|\S/g) ?? [];
  let at = 0;
  const sum = (): number => {
    let value = product();
    while (tokens[at] === '+' || tokens[at] === '−') value = tokens[at++] === '+' ? value + product() : value - product();
    return value;
  };
  const product = (): number => {
    let value = atom();
    while (tokens[at] === '·' || tokens[at] === ':') {
      if (tokens[at++] === '·') value *= atom();
      else {
        const divisor = atom();
        value = divisor !== 0 && value % divisor === 0 ? value / divisor : NaN;
      }
    }
    return value;
  };
  const atom = (): number => {
    const token = tokens[at++];
    if (token === '(') {
      const value = sum();
      if (tokens[at++] !== ')') throw new Error(`bracket in "${expression}"`);
      return value;
    }
    if (!token || !/^\d+$/.test(token)) throw new Error(`cannot read "${expression}"`);
    return Number(token);
  };
  const value = sum();
  if (at !== tokens.length) throw new Error(`cannot read "${expression}"`);
  return value;
}

/** Both sides (or all parts) of an equation agree. */
export const holds = (equation: string): boolean => new Set(equation.split('=').map(evaluate)).size === 1;

/** The only whole number that makes an equation with □ true. */
export function fillIn(equation: string): number {
  const fits: number[] = [];
  for (let n = 0; n <= 600; n++) if (holds(plain(equation).replace('□', String(n)))) fits.push(n);
  if (fits.length !== 1) throw new Error(`${fits.length} solutions of "${equation}"`);
  return fits[0] as number;
}

/** "437 : 5 = 87 a zbudou 2": the whole, the divisor, the result and the remainder. */
const WITH_REST = /(\d+) : (\d+) = (\d+)(?: a zbud(?:e|ou) |, remainder )(\d+)/g;
/** Is every division with a remainder right, and the remainder smaller than the divisor? */
export const divides = (text: string): boolean =>
  [...plain(text).matchAll(WITH_REST)].every(([, whole, divisor, result, rest]) => Number(result) * Number(divisor) + Number(rest) === Number(whole) && Number(rest) < Number(divisor));

/** Equations without □ in running text: "Zkouška: 7 · 8 = 56, a to je moc." */
export function equations(text: string): string[] {
  // A colon in prose ("Zkouška: 3 + 4") has no space before it; it ends what stands to its left.
  const found = plain(text).replace(WITH_REST, '').replace(/(\S): /g, '$1; ').match(/[(\d□][\d□()+−·: ]*(?:= ?[\d□(][\d□()+−·: ]*)+/g) ?? [];
  return found.map((each) => each.replace(/[\s:+−·(]+$/, '')).filter((each) => !each.includes('□') && /[+−·]| : /.test(each) && /=\s*\S/.test(each));
}

// ---------------------------------------------------------------------------------------------
// Number words
// ---------------------------------------------------------------------------------------------

const WORDS: Record<string, number> = {
  jeden: 1, jedna: 1, jedno: 1, jednu: 1, jedné: 1, dva: 2, dvě: 2, dvou: 2, dvěma: 2, tři: 3, tří: 3, třech: 3, třemi: 3, čtyři: 4, čtyř: 4, čtyřech: 4, čtyřmi: 4,
  pět: 5, pěti: 5, šest: 6, šesti: 6, sedm: 7, sedmi: 7, osm: 8, osmi: 8, devět: 9, devíti: 9, deset: 10, deseti: 10, jedenáct: 11, dvanáct: 12,
};
const ORDINALS: Record<string, number> = {
  první: 1, druh: 2, třetí: 3, čtvrt: 4, pát: 5, šest: 6, sedm: 7, osm: 8, devát: 9, desát: 10, jedenáct: 11, dvanáct: 12, jedné: 1,
};
const PARTS: Record<string, number> = { polovin: 2, třetin: 3, čtvrtin: 4, pětin: 5, šestin: 6, sedmin: 7, osmin: 8, devítin: 9, desetin: 10 };

export const word = (text: string): number => {
  const value = WORDS[text.toLowerCase()];
  if (value === undefined) throw new Error(`no number: "${text}"`);
  return value;
};
/** "třetí", "čtvrtý", "páté" */
const ordinal = (text: string): number => {
  const low = text.toLowerCase();
  const value = ORDINALS[low] ?? ORDINALS[low.replace(/(ý|á|é|ou|ém)$/, '')];
  if (value === undefined) throw new Error(`no ordinal: "${text}"`);
  return value;
};
const KRAT: Record<string, number> = { jednou: 1, dvakrát: 2, třikrát: 3, čtyřikrát: 4, pětkrát: 5, šestkrát: 6, sedmkrát: 7, osmkrát: 8, devětkrát: 9, desetkrát: 10, jedenáctkrát: 11, dvanáctkrát: 12 };
/** "třikrát", "48krát" */
function krat(text: string): number | undefined {
  const digits = /(\d+)krát/.exec(text);
  if (digits) return Number(digits[1]);
  const found = /\p{L}+krát/u.exec(text.toLowerCase());
  return found ? KRAT[found[0]] : undefined;
}
/** "tři čtvrtiny" → [3, 4], "třetina" → [1, 3] */
function fraction(text: string): [number, number] | undefined {
  const found = /(?:(\p{L}+) )?(polovin|třetin|čtvrtin|pětin|šestin|sedmin|osmin|devítin|desetin)\p{L}*/iu.exec(text);
  if (!found) return undefined;
  const count = WORDS[(found[1] ?? '').toLowerCase()] ?? 1;
  return [count, PARTS[(found[2] as string).toLowerCase()] as number];
}

// ---------------------------------------------------------------------------------------------
// The answer of each skill
// ---------------------------------------------------------------------------------------------

export type Truth = number | string | boolean;

export interface Read {
  task: Task;
  story: string;
  prompt: string;
  figure: Figure | undefined;
  /** Prompt of a tunnel: a statement. */
  claim: boolean;
}

/** What the figure, the story and the prompt say; undefined for sentences left to other checks. */
export function solve(task: Task): Truth | undefined {
  const read: Read = {
    task,
    story: plain(task.story?.cs ?? ''),
    prompt: plain(task.prompt.cs),
    figure: task.figure,
    claim: task.mechanic === 'tunnel',
  };
  return (SOLVERS[task.skill] ?? POST_SOLVERS[task.skill])?.(read);
}

/** The number a statement claims; the last one that is not part of the question. */
export const claimed = (text: string): number => numbers(text).at(-1) as number;
export const answer = (read: Read, value: number, said = claimed(read.prompt)): Truth => (read.claim ? said === value : value);

const SOLVERS: Partial<Record<Task['skill'], (read: Read) => Truth | undefined>> = {
  'calc.addsub': calculation,
  'calc.muldiv': calculation,
  'calc.order': calculation,
  'unknown.box': ({ prompt }) => fillIn((/[(\d□][^?]*$/.exec(prompt.replace(/^[^?:]*[?:] /, '')) as RegExpExecArray)[0]),
  'unknown.think': secret,
  'compare.more': comparison,
  'compare.times': comparison,
  'compare.which': comparison,
  'parts.of': share,
  'story.steps': steps,
  'story.share': division,
  'pattern.sequence': ({ prompt }) => nextMembers(prompt, numbers(prompt.replace(/^.*\? /, '')).slice(0), 1)[0] as number,
  'pattern.figure': growth,
  'units.time': time,
  'units.length': lengths,
  'units.mass': masses,
  'geometry.grid': squares,
  'geometry.cubes': cubes,
  'geometry.line': line,
  'data.chart': data,
};

function calculation(read: Read): Truth {
  const { prompt, story } = read;
  if (story === '') return read.claim ? holds(prompt) : evaluate((/Kolik je (.*)\?/.exec(prompt) as RegExpExecArray)[1] as string);
  const [a, b] = numbers(story) as [number, number];
  if (/^(Na|V) každ/.test(story)) return answer(read, a * b);
  return answer(read, /zhasn|chytí|roznese|vyš(?:el|la)/.test(story) ? a - b : a + b);
}

/** "Když ho vynásobím třemi, vyjde mi 21." */
function secret({ story }: Read): number {
  const said = story.slice(story.indexOf('„', 5));
  const moves: ((n: number) => number)[] = [];
  const part = fraction(said);
  if (part) moves.push((n) => n / part[1]);
  for (const found of said.matchAll(/přičtu (\d+)|odečtu (\d+)|zvětším o (\d+)|zmenším o (\d+)|vynásobím (\p{L}+)|vydělím (\p{L}+)|(\p{L}+krát) zvětším|(\p{L}+krát) zmenším/gu)) {
    const [, plus, minus, up, down, times, divided, bigger, smaller] = found;
    if (plus ?? up) moves.push((n) => n + Number(plus ?? up));
    if (minus ?? down) moves.push((n) => n - Number(minus ?? down));
    if (times) moves.push((n) => n * word(times));
    if (divided) moves.push((n) => n / word(divided));
    if (bigger) moves.push((n) => n * (krat(bigger) as number));
    if (smaller) moves.push((n) => n / (krat(smaller) as number));
  }
  const end = claimed(said);
  const fits = Array.from({ length: 2000 }, (_, i) => i + 1).filter((n) => moves.reduce((value, move) => move(value), n) === end);
  if (moves.length === 0 || fits.length !== 1) throw new Error(`${fits.length} secret numbers in "${story}"`);
  return fits[0] as number;
}

/** "o 4 více", "třikrát méně", "o třetinu více": what it makes of n. */
function relation(text: string): (n: number) => number {
  const fewer = /méně/.test(text);
  const amount = /o (\d+) (?:více|méně)/.exec(text);
  if (amount) return (n) => (fewer ? n - Number(amount[1]) : n + Number(amount[1]));
  const factor = krat(text);
  if (factor) return (n) => (fewer ? n / factor : n * factor);
  const part = fraction(text);
  if (part) return (n) => (fewer ? n - n / part[1] : n + n / part[1]);
  throw new Error(`no relation in "${text}"`);
}

/** Who is meant: the name or the place at the start of a sentence or behind the verb. */
const VERB = /(?<!\p{L})(?:chytila?|nasbírala?|roznesla?|má|svítí|spí|visí|sedí|leží)(?!\p{L})/u;
const NAME = '(?:Rezek|Fousek|Vrápek|Vlnka|Šiška|Tlapka|Kuňka|Skokan|Ema|Klára|Matěj|Vojta|Zrzka|Křikla|Pytlík|Buřt|Razítko|[Nn]a poště|[Nn]a nádraží|[Vv]e vlaku|[Nn]a dubu|[Nn]a buku|[Nn]a jedli|[Vv]e sklepě|[Nn]ad rybníkem|[Nn]ad loukou|[Uu] mlýna|[Vv] zahradě|[Vv]e škole|[Vv] hostinci|[Nn]a radnici|[Vv]e mlýně|[Vv] dutém dubu|[Vv]e věži|[Vv] jeskyni|[Nn]a půdě|[Vv] Dlouhé ulici|[Nn]a náměstí|[Nn]a mostě|[Vv] rákosí|[Nn]a břehu|[Nn]a leknínech)';
const names = (text: string): string[] => (text.match(new RegExp(NAME, 'g')) ?? []).map((name) => name.toLowerCase());

function comparison(read: Read): Truth {
  const { story, prompt } = read;
  const [first, second] = story.split(/(?<=\.) /) as [string, string];
  const amounts = new Map<string, number>();
  const known = claimed(first);
  let both: string[];
  if (/dohromady/.test(first)) {
    // "Fousek a Rezek chytili dohromady 32 můr. Rezek jich chytil o 4 více."
    both = names(first);
    const [bigger] = names(second);
    const other = both.find((name) => name !== bigger) as string;
    const change = relation(second);
    const small = Array.from({ length: known }, (_, i) => i).filter((n) => n + change(n) === known);
    if (small.length !== 1) throw new Error(`${small.length} ways to split "${story}"`);
    amounts.set(other, small[0] as number).set(bigger as string, change(small[0] as number));
  } else if (/^To je/.test(second)) {
    // "Vlnka chytila 12 komárů. To je o 4 více než Rezek."
    const [subject] = names(first);
    const [other] = names(second);
    both = [subject as string, other as string];
    const change = relation(second);
    const fits = Array.from({ length: 1000 }, (_, i) => i).filter((n) => change(n) === known);
    if (fits.length !== 1) throw new Error(`${fits.length} answers for "${story}"`);
    amounts.set(subject as string, known).set(other as string, fits[0] as number);
  } else {
    both = [names(first)[0] as string, names(second)[0] as string];
    amounts.set(both[0] as string, known).set(both[1] as string, /(?:více|méně)\.$/.test(second) ? relation(second)(known) : claimed(second));
  }
  const total = amounts.get(both[0] as string)! + amounts.get(both[1] as string)!;
  const asked = names(prompt);
  if (/dohromady/i.test(prompt)) return answer(read, total);
  const [subject, other] = asked as [string, string?];
  const own = amounts.get(subject) as number;
  if (own === undefined || !VERB.test(prompt)) throw new Error(`who? "${prompt}"`);
  if (other === undefined) return answer(read, own);
  const rest = amounts.get(other) as number;
  const fewer = /méně/.test(prompt);
  const [big, small] = fewer ? [rest, own] : [own, rest];
  const factor = krat(prompt);
  if (/^Kolikrát/.test(prompt)) return big / small;
  if (factor !== undefined) return big / small === factor;
  return answer(read, big - small);
}

function share(read: Read): Truth {
  const { story, prompt } = read;
  if (story === '') {
    const [count, parts] = fraction(prompt) as [number, number];
    const [whole, said] = numbers(prompt) as [number, number?];
    return answer(read, (whole * count) / parts, said);
  }
  const [count, parts] = fraction(story) as [number, number];
  const [known] = numbers(story) as [number];
  if (/To je/.test(story)) return answer(read, (known * parts) / count);
  if (/o \p{L}+ (?:více|méně)/u.test(story)) return answer(read, relation(story)(known));
  const part = (known * count) / parts;
  return answer(read, /zbude|zbudou|nesvítí|nespí|neblik|zůstan|dál|nevylet/i.test(prompt) ? known - part : part);
}

function steps(read: Read): Truth | undefined {
  const { story, prompt } = read;
  const n = numbers(story.replace(/v osm hodin/i, '').replace(/v devět/i, ''));
  const [a, b, c, d] = n as [number, number, number, number];
  const patterns: [RegExp, () => number][] = [
    [/dostane \d+ a potom dá/, () => a + b - c],
    [/K večeři jich/, () => a + b - c],
    [/odletí a \d+ nových přiletí/, () => a - b + c],
    [/oken\. V osm hodin/, () => a - b - c],
    [/(?:krabič|pytlík|obál)\p{L}* a v každ/u, () => a * b + c],
    [/peče (?:koláče|perníky)/, () => a * b - c],
    [/(?:letí|leží) ve? \d+ řadách/, () => a * b - c],
    [/Na každ(?:é|ém) z.*(?:odletí|zhasne|zhasnou|odskočí)/, () => a * b - c],
    [/Na každ(?:é|ém) z.*(?:přiletí|přiskočí|rozsvítí)/, () => a * b + c],
    [/loděk|loďky|kabin/, () => a * b + c],
    [/^(?:Lampion|Čaj) stojí/, () => a + b * c],
    [/V kapse má ale jen/, () => a * b - c],
    [/Koupí \d+/, () => a - b * c],
    // Superfluous numbers: moths, cones, windows.
    [/každ(?:ou noc|ý den)/, () => c * a - d],
    [/^Věž má/, () => a - c - d],
  ];
  const found = patterns.find(([pattern]) => pattern.test(story));
  if (!found) throw new Error(`unknown story "${story}"`);
  if (/stojí celkem|jen svíčky/.test(prompt)) return undefined;
  return answer(read, found[1]());
}

function division(read: Read): Truth {
  const { story, prompt } = read;
  const n = numbers(story);
  const [a, b] = n as [number, number];
  const inWords = /do (\p{L}+) (?:krabiček|pytlů|obálek)/u.exec(story);
  if (inWords) return a / word(inWords[1] as string);
  if (/sešlo/.test(story)) {
    let minutes = 1;
    while (minutes % a !== 0 || minutes % b !== 0) minutes++;
    return minutes;
  }
  if (/přeskupí/.test(story)) return (a * b) / (n[2] as number);
  const [big, small] = a > b ? [a, b] : [b, a];
  if (/nejméně/.test(prompt)) return Math.ceil(big / small);
  if (/nejvíce/.test(prompt) || /dostane každé/.test(prompt)) return Math.floor(big / small);
  if (/zbude/.test(prompt)) return big % small;
  if (big % small !== 0) throw new Error(`does not divide: "${story}"`);
  return big / small;
}

/** Continues a sequence by the simplest rule that fits; a rule in the prompt goes first. */
export function nextMembers(prompt: string, given: readonly number[], howMany: number): number[] {
  const out = given.slice();
  const text = plain(prompt);
  const steps = given.slice(1).map((n, i) => n - (given[i] as number));
  const signed = [...text.matchAll(/([+−]) (\d+)/g)].map(([, sign, n]) => (sign === '+' ? Number(n) : -Number(n)));
  const same = (values: readonly number[]): boolean => values.every((v) => Math.abs(v - (values[0] as number)) < 1e-9);
  const ratios = given.slice(1).map((n, i) => n / (given[i] as number));
  const changes = steps.slice(1).map((n, i) => n - (steps[i] as number));
  let next: (i: number) => number;
  if (/Střídá se/.test(text)) {
    const start = steps[0] === signed[0] ? 0 : 1;
    next = (i) => (out.at(-1) as number) + (signed[(start + i - 1) % 2] as number);
  } else if (/Každý skok je o \d+ větší/.test(text)) next = () => 2 * (out.at(-1) as number) - (out.at(-2) as number) + only(text);
  else if (/dvakrát větší/.test(text)) next = () => 2 * (out.at(-1) as number);
  else if (same(steps)) next = () => (out.at(-1) as number) + (steps[0] as number);
  else if (same(ratios)) next = () => (out.at(-1) as number) * (ratios[0] as number);
  else if (same(changes)) next = () => 2 * (out.at(-1) as number) - (out.at(-2) as number) + (changes[0] as number);
  else if (steps.every((step, i) => i < 2 || step === steps[i - 2])) next = (i) => (out.at(-1) as number) + (steps[(i - 1) % 2] as number);
  else throw new Error(`no rule for ${given.join(', ')}`);
  while (out.length < given.length + howMany) out.push(next(out.length));
  return out.slice(given.length);
}

function growth(read: Read): Truth {
  const { prompt, figure } = read;
  if (figure?.kind !== 'pattern') throw new Error('no pattern');
  const shown = figure.members.map((member) => new Set(member.map(String)).size);
  const all = [...shown, ...nextMembers('', shown, 9)];
  const places = [...prompt.matchAll(/(první|druhý|třetí|čtvrtý|pátý|šestý|sedmý|osmý|devátý|desátý|jedenáctý|dvanáctý)/giu)].map(([text]) => ordinal(text));
  const of = (n: number): number => all[n - 1] as number;
  if (/^Kolikátý/.test(prompt)) return all.indexOf(only(prompt)) + 1;
  if (places.length === 2) return answer(read, of(places[0] as number) - of(places[1] as number));
  return answer(read, of(places[0] as number));
}

// ---------------------------------------------------------------------------------------------
// Units
// ---------------------------------------------------------------------------------------------

const minutesOf = (time: string): number => {
  const [hour, minute] = time.split(':').map(Number) as [number, number];
  return hour * 60 + minute;
};
const digital = (moment: number): string => `${Math.floor(moment / 60)}:${String(moment % 60).padStart(2, '0')}`;

/** "půl osmé", "čtvrt na osm", "tři čtvrtě na osm", "osm hodin" as minutes on a 12-hour dial. */
export function spokenTime(text: string): number | undefined {
  const quarter = /(tři čtvrtě|čtvrt) na (\p{L}+)/u.exec(text);
  if (quarter) return (word(quarter[2] as string) * 60 - (quarter[1] === 'čtvrt' ? 45 : 15)) % 720;
  const half = /půl (\p{L}+)/u.exec(text);
  if (half && half[1] !== 'hodiny') return (ordinal(half[1] as string) * 60 - 30) % 720;
  const full = /(\p{L}+) hodin[ay]?(?!\p{L})/u.exec(text);
  return full && WORDS[full[1] as string] ? ((WORDS[full[1] as string] as number) * 60) % 720 : undefined;
}

export const dial = ({ hour, minute }: Pick<ClockFigure, 'hour' | 'minute'>): number => (hour * 60 + minute) % 720;

/** "1 h 5 min", "tři čtvrtě hodiny", "hodina a půl", "2 hodiny" in minutes. */
function duration(text: string): number | undefined {
  if (/hodina a půl/i.test(text)) return 90;
  if (/tři čtvrtě hodiny/i.test(text)) return 45;
  if (/půl hodiny/i.test(text)) return 30;
  if (/čtvrt hodiny/i.test(text)) return 15;
  const mixed = /(\d+) h (\d+) min/.exec(text);
  if (mixed) return Number(mixed[1]) * 60 + Number(mixed[2]);
  const hours = /(\d+) (?:h|hodin\p{L}*)(?!\p{L})/u.exec(text);
  if (hours) return Number(hours[1]) * 60;
  const minutes = /(\d+) min/.exec(text);
  return minutes ? Number(minutes[1]) : undefined;
}

function time(read: Read): Truth | undefined {
  const { story, prompt, figure, claim } = read;
  const times = story.match(/\d{1,2}:\d{2}/g) ?? [];
  if (figure?.kind === 'clock' && !figure.to) {
    const spoken = spokenTime(prompt);
    return claim ? spoken === dial(figure) : digital(figure.hour * 60 + figure.minute);
  }
  if (times.length === 2) return answer(read, minutesOf(times[1] as string) - minutesOf(times[0] as string));
  if (times.length === 1) {
    // "Šiška přiletěla domů v 19:20. Letěla 30 minut."
    const start = digital(minutesOf(times[0] as string) - (duration(story.replace(/\d{1,2}:\d{2}/, '')) as number));
    return claim ? prompt.includes(` ${start}.`) : start;
  }
  if (story !== '') {
    const repeated = krat(story);
    if (repeated) {
      const each = Number((/krát (\d+) minut/.exec(story) ?? /na (\d+) minut/.exec(story) ?? [])[1]);
      const rest = /odpočívá/.test(story) ? (duration(story.slice(story.indexOf(' a '))) as number) : 0;
      const total = repeated * each + rest;
      const inHours = /hodin(?!ách)/.test(prompt.replace(/minut/, ''));
      return answer(read, inHours && !/minut/.test(prompt) ? total / 60 : total);
    }
    const more = /dalších (\d+) minut/.exec(story);
    if (more) return answer(read, (duration(story) as number) + Number(more[1]));
    throw new Error(`unknown story "${story}"`);
  }
  const asked = claim ? prompt.replace(/ (?:je|má|mají) \d+ minut\p{L}*\.$/u, '') : prompt.replace(/^Kolik minut (?:je|má|mají) /, '');
  const value = duration(asked);
  if (value === undefined) throw new Error(`no duration in "${prompt}"`);
  return answer(read, value);
}

const IN_MM: Record<string, number> = { mm: 1, cm: 10, m: 1000, km: 1_000_000 };
const IN_G: Record<string, number> = { g: 1, kg: 1000 };
const LONG: Record<string, string> = { kilometr: 'km', metr: 'm', centimetr: 'cm', milimetr: 'mm', kilogram: 'kg', gram: 'g', kilometrů: 'km', metrů: 'm', centimetrů: 'cm', milimetrů: 'mm', kilogramů: 'kg', gramů: 'g' };

/** "1 m 20 cm", "půl kilometru", "dva a půl metru" in the smallest unit. */
export function measure(text: string, scale: Record<string, number>): number {
  const phrase = /(?:(\p{L}+) a )?(půl|čtvrt|tři čtvrtě) (kilometr|metr|centimetr|kilogram)u/iu.exec(text);
  const part = { půl: 1 / 2, čtvrt: 1 / 4, 'tři čtvrtě': 3 / 4 } as Record<string, number>;
  if (phrase) return ((phrase[1] ? word(phrase[1]) : 0) + (part[(phrase[2] as string).toLowerCase()] as number)) * (scale[LONG[phrase[3] as string] as string] as number);
  const andHalf = /(kilometr|metr|kilogram) a půl/i.exec(text);
  if (andHalf) return 1.5 * (scale[LONG[(andHalf[1] as string).toLowerCase()] as string] as number);
  const found = [...text.matchAll(/(\d+) (km|kg|cm|mm|m|g)(?!\p{L})/gu)];
  if (found.length === 0) throw new Error(`no measure in "${text}"`);
  return found.reduce((total, [, n, unit]) => total + Number(n) * (scale[unit as string] as number), 0);
}

/** "Kolik centimetrů je 1 m 20 cm?" and "1 m 20 cm je 120 cm." */
function conversion(read: Read, scale: Record<string, number>): Truth | undefined {
  const { prompt, claim } = read;
  if (claim) {
    const sides = /^(.*?) (?:je|jsou) (\d+ \p{L}+)\.$/u.exec(prompt);
    return sides ? measure(sides[1] as string, scale) === measure(sides[2] as string, scale) : undefined;
  }
  const asked = /^Kolik (\p{L}+) je (.*)\?$/u.exec(prompt);
  return asked ? measure(asked[2] as string, scale) / (scale[LONG[asked[1] as string] as string] as number) : undefined;
}

function lengths(read: Read): Truth | undefined {
  const { story, prompt } = read;
  if (story === '') return conversion(read, IN_MM);
  const parts = story.split(/(?<=\.) /).map((each) => (/\d+ (?:km|cm|mm|m)(?!\p{L})/u.test(each) ? measure(each, IN_MM) : 0));
  const [a, b] = parts as [number, number];
  const unit = /centimetr|cm/.test(prompt) ? 10 : /milimetr|mm/.test(prompt) ? 1 : 1000;
  const value = ((): number => {
    if (/skočil do dálky/.test(story)) return 1000 - a;
    if (/Ke mlýnu/.test(story)) return a - b;
    if (/přiváže/.test(story)) return a + b;
    if (/odstřihne/.test(story)) return a - b;
    if (/rozstřihne/.test(story)) return a / (/na (\d+) stejn/.exec(story)?.[1] as unknown as number);
    if (/dva provázky/.test(story)) return b;
    if (/Mezi sousedními/.test(story)) return (numbers(story)[0] as number) * b - b;
    if (/měří/.test(story)) return a;
    throw new Error(`unknown story "${story}"`);
  })();
  return answer(read, value / unit);
}

function masses(read: Read): Truth | undefined {
  const { story, prompt, task } = read;
  const n = numbers(story);
  if (story === '') {
    if (/asi/.test(prompt)) return undefined;
    if (/více než|méně než/.test(prompt)) {
      const [left, right] = prompt.split(/(?:více|méně) než/).map((side) => measure(side, IN_G)) as [number, number];
      return /více než/.test(prompt) ? left > right : left < right;
    }
    if (/nejtěžší/.test(prompt) && task.mechanic === 'pick') {
      const labels = task.options.map(({ label }) => plain(label));
      return labels.reduce((best, label) => (measure(label, IN_G) > measure(best, IN_G) ? label : best));
    }
    return conversion(read, IN_G);
  }
  const kilo = 1000;
  const value = ((): number => {
    if (/sbírá/.test(story)) return kilo - (n[0] as number);
    if (/levé misce/.test(story)) return measure(story.split(',')[0] as string, IN_G) - measure(story.split(',')[1] as string, IN_G);
    if (/má v košíku/.test(story)) return (n[0] as number) + (n[1] as number);
    if (/Ježek Bodlík váží|Velký balík váží/.test(story)) return (n[0] as number) - (n[1] as number);
    if (/odsype/.test(story)) {
      const [bag, out] = story.split(/(?<=\.) /) as [string, string];
      return measure(bag, IN_G) - measure(out, IN_G);
    }
    if (/100 g/.test(story)) return ((n[1] as number) * measure(prompt, IN_G)) / 100;
    if (/^Kilogram/.test(story)) return ((n[0] as number) * measure(prompt, IN_G)) / kilo;
    if (/bedn/.test(story)) return ((n[1] as number) - (n[2] as number)) / (n[0] as number);
    if (/rovnováze/.test(story)) {
      const [left, right] = story.split(', vpravo') as [string, string];
      return measure(right, IN_G) / word((/leží (\p{L}+)/u.exec(left) as RegExpExecArray)[1] as string);
    }
    throw new Error(`unknown story "${story}"`);
  })();
  return answer(read, value);
}

// ---------------------------------------------------------------------------------------------
// Geometry
// ---------------------------------------------------------------------------------------------

/** Unit sides between a filled and an empty square. */
export function perimeter(cells: readonly (readonly [number, number])[]): number {
  const filled = new Set(cells.map(String));
  return cells.reduce((total, [x, y]) => total + [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => !filled.has(String([x + (dx as number), y + (dy as number)]))).length, 0);
}

function squares(read: Read): Truth {
  const { story, prompt, figure } = read;
  if (figure?.kind !== 'grid') {
    // A rectangular or square bed with a known fence.
    const [round, side] = numbers(story) as [number, number?];
    return side === undefined ? round / 4 : round / 2 - side;
  }
  const area = new Set(figure.cells.map(String)).size + (figure.halves?.length ?? 0) / 2;
  if (/chybí/.test(prompt)) return figure.width * figure.height - area;
  if (/plot|obvod/.test(prompt)) return perimeter(figure.cells);
  if (/větší/.test(prompt)) return area - new Set((figure.second ?? []).map(String)).size;
  return area;
}

/** Which cubes can be seen, found by painting every face on a grid of triangles. */
export function visibleCubes(heights: readonly (readonly number[])[]): number {
  const nearest = new Map<string, { depth: number; cube: string }>();
  heights.forEach((row, y) =>
    row.forEach((height, x) => {
      for (let z = 0; z < height; z++) {
        const low = x + y - 2 * z;
        for (const strip of [x - y - 1, x - y])
          for (const part of [-1, 0, 1]) {
            const key = `${strip} ${low + part}`;
            const depth = x + y + z;
            if ((nearest.get(key)?.depth ?? -1) < depth) nearest.set(key, { depth, cube: `${x} ${y} ${z}` });
          }
      }
    }),
  );
  return new Set([...nearest.values()].map(({ cube }) => cube)).size;
}

function cubes({ story, prompt, figure }: Read): Truth {
  if (figure?.kind !== 'cubes') throw new Error('no cubes');
  const all = figure.heights.flat().reduce((a, b) => a + b, 0);
  if (/není vidět/.test(prompt)) return all - visibleCubes(figure.heights);
  if (!/chybí/.test(prompt)) return all;
  const block = /(\p{L}+) na délku, (\p{L}+) na šířku a (\p{L}+) na výšku/u.exec(story);
  const cube = /(\p{L}+) na délku, na šířku i na výšku/u.exec(story);
  if (cube) return word(cube[1] as string) ** 3 - all;
  if (!block) throw new Error(`what size? "${story}"`);
  return word(block[1] as string) * word(block[2] as string) * word(block[3] as string) - all;
}

function line({ story, prompt, figure }: Read): Truth {
  if (figure?.kind !== 'numberline') throw new Error('no number line');
  if (/uprostřed|stejně daleko/.test(prompt)) {
    const [a, b] = numbers(prompt) as [number, number];
    return (a + b) / 2;
  }
  if (/šipka/.test(prompt)) return figure.mark as number;
  if (/podle šipky/.test(prompt)) {
    const [jump] = figure.jumps as [{ from: number; to: number }];
    return jump.to - jump.from;
  }
  const [start, jump] = numbers(story) as [number, number];
  const times = only(prompt);
  return /zpátky/.test(story) ? start - jump * times : start + jump * times;
}

// ---------------------------------------------------------------------------------------------
// Charts and tables
// ---------------------------------------------------------------------------------------------

const PLACES: Record<string, string> = {
  'v lese': 'les', 'na louce': 'louka', 'u rybníka': 'rybník', 'na mostě': 'most', 'v sadu': 'sad',
  'na poště': 'pošta', 'na nádraží': 'nádraží', 've škole': 'škola', 've mlýně': 'mlýn',
  'v pondělí': 'pondělí', 'v úterý': 'úterý', 've středu': 'středa', 've čtvrtek': 'čtvrtek', 'v pátek': 'pátek',
};

function data(read: Read): Truth {
  const { story, prompt, figure, claim } = read;
  const low = prompt.toLowerCase();
  /** Labels mentioned in a text, in the order in which they come. */
  const mentioned = (labels: readonly string[]): number[] =>
    labels
      .map((label, i) => ({ i, at: Math.max(low.indexOf(label.toLowerCase()), ...Object.entries(PLACES).map(([phrase, name]) => (name === label ? low.indexOf(phrase) : -1))) }))
      .filter(({ at }) => at >= 0)
      .sort((a, b) => a.at - b.at)
      .map(({ i }) => i);

  if (figure?.kind === 'table') {
    const labels = figure.rows.map(([name]) => String(name));
    const rows = figure.rows.map(([, ...cells]) => cells.map((cell) => Number(plain(String(cell)))));
    const column = /první/.test(low) ? 0 : 1;
    if (/za obě|za oba/.test(low)) return answer(read, (rows[mentioned(labels)[0] as number] as number[]).reduce((a, b) => a + b));
    if (/všichni/.test(low)) return answer(read, rows.reduce((total, row) => total + (row[column] as number), 0));
    return answer(read, (rows[mentioned(labels)[0] as number] as number[])[column] as number);
  }
  if (figure?.kind !== 'chart') throw new Error('no chart');
  const labels = figure.bars.map(({ label }) => plain(label.cs));
  const values = figure.bars.map(({ value }) => value);
  const who = mentioned(labels);
  const v = (k: number): number => values[who[k] as number] as number;
  const total = values.reduce((a, b) => a + b, 0);

  if (/dvojice/.test(low)) {
    if (names(story).join() !== labels.join().toLowerCase()) throw new Error('the pairs do not stand in the order of the columns');
    const [a, b, c, d] = values as [number, number, number, number];
    return answer(read, a + b - c - d);
  }
  if (/druhý nejvyšší/.test(low)) return labels[values.indexOf(values.slice().sort((a, b) => b - a)[1] as number)] as string;
  if (/přesně/.test(low)) return labels[values.indexOf(only(prompt))] as string;
  if (/polovin/.test(low)) return v(0) * 2 === total;
  if (/dohromady stejně/.test(low)) return v(0) + v(1) === v(2);
  if (/nejvíce|nejméně/.test(low)) {
    const best = values.indexOf(/nejvíce/.test(low) ? Math.max(...values) : Math.min(...values));
    return claim ? who[0] === best : (labels[best] as string);
  }
  if (/^kolikrát/.test(low)) return v(0) / v(1);
  if (/krát více/.test(low)) return v(0) / v(1) === krat(low);
  if (/musí .* ještě/.test(low)) return v(1) - v(0);
  if (/více/.test(low)) return answer(read, v(0) - v(1));
  if (who.length === 2 && /dohromady/.test(low)) return answer(read, v(0) + v(1));
  if (/dohromady/.test(low)) return answer(read, total);
  return answer(read, v(0));
}

/** Is a picture of squares the same on both sides of an upright line? */
export function mirrored({ cells, second = [], width, axis = width / 2 }: GridFigure): boolean {
  const all = new Set([...cells, ...second].map(String));
  return [...cells, ...second].every(([x, y]) => all.has(String([2 * axis - 1 - x, y])));
}
