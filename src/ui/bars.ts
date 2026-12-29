import { h, icon } from './dom';
import { number, t } from './strings';

/** Instruments that both worlds share: a race, something that comes from behind, and small words for things well done. */

/** A lead of so many units is as far as the heads are drawn apart. */
const APART = 26;

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));

export interface RaceState {
  state: 'race' | 'won' | 'lost';
  /** Places on the way: both runners, the start and the finish. */
  mine: number;
  his: number;
  from: number;
  to: number;
}

export class RaceBar {
  readonly root: HTMLElement;
  private readonly mine: HTMLElement;
  private readonly his: HTMLElement;
  private readonly say = h('b');
  private readonly left = h('small');

  constructor(
    me: Element,
    him: Element,
    private readonly name: string,
  ) {
    this.mine = h('span', { class: 'racer me' }, me);
    this.his = h('span', { class: 'racer' }, him);
    this.root = h('div', { class: 'gauge-of race' }, h('div', { class: 'lane' }, this.his, this.mine, h('span', { class: 'goal' }, icon('flag'))), h('div', { class: 'says' }, this.say, this.left));
  }

  update({ state, mine, his, from, to }: RaceState): void {
    const { root, say, left, name } = this;
    if (state !== 'race') {
      root.classList.add(state);
      say.textContent = t(state === 'won' ? 'raceWon' : 'raceLost', { name });
      left.textContent = '';
      return;
    }
    const share = clamp((mine - from) / Math.max(1, to - from), 0, 1);
    const lead = clamp((mine - his) / APART, -1, 1);
    // The way to the goal is long and the lead is short. Even a small one has to be seen at a glance.
    const place = 12 + share * 76;
    this.mine.style.left = `${place}%`;
    this.his.style.left = `${clamp(place - Math.sign(lead) * Math.sqrt(Math.abs(lead)) * 15, 4, 97)}%`;
    root.classList.toggle('ahead', lead >= 0);
    const text = lead >= 0 ? t('raceLead') : t('raceBehind', { name });
    if (say.textContent !== text) say.textContent = text;
    const far = `${number(Math.max(0, Math.round((to - Math.max(mine, his)) / 10) * 10))} m`;
    if (left.textContent !== far) left.textContent = far;
  }
}

export class ChaseBar {
  readonly root: HTMLElement;
  private readonly thing: HTMLElement;

  constructor(thing: Element, me: Element) {
    this.thing = h('span', { class: 'thing' }, thing);
    this.root = h('div', { class: 'gauge-of chase' }, h('div', { class: 'lane' }, this.thing, h('span', { class: 'racer me' }, me)));
  }

  /** `near`: 0 = far behind, 1 = it is there. */
  update(near: number): void {
    this.thing.style.left = `${near * 74}%`;
    this.root.style.setProperty('--near', near.toFixed(2));
  }
}

/** A few words at the edge of the picture. The same ones again only count up. */
export class Pops {
  readonly root = h('div', { class: 'pops' });
  private last: { text: string; node: HTMLElement; count: number } | null = null;

  add(text: string, sign: Element, value = '', kind = ''): void {
    const { last } = this;
    if (last?.text === text && last.node.isConnected) {
      last.count++;
      const node = last.node.cloneNode(true) as HTMLElement;
      last.node.replaceWith(node);
      last.node = node;
      const times = node.querySelector('em') ?? node.appendChild(h('em'));
      times.textContent = `×${last.count}`;
      this.end(node);
      return;
    }
    const node = h('div', { class: `pop ${kind}` }, sign, h('b', {}, text), value ? h('em', {}, value) : null);
    this.last = { text, node, count: 1 };
    this.root.append(node);
    while (this.root.children.length > 3) this.root.firstElementChild?.remove();
    this.end(node);
  }

  private end(node: HTMLElement): void {
    node.addEventListener('animationend', () => node.remove());
  }
}
