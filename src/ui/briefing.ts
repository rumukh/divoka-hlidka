import { badgesFor } from '../game/badges';
import { batOf } from '../game/crew';
import { LEVELS } from '../game/levels';
import { type ModeId, MODES } from '../game/modes';
import type { Patrol } from '../game/patrol';
import { type HeroId, type LevelId, numberOf } from '../game/types';
import type { SkillId } from '../learn/types';
import type { Pause, Pilot } from '../save/save';
import { batName, portrait } from './cast';
import { h, icon, photo } from './dom';
import { dust, medalSvg, modeIcon, pin } from './drawings';
import { header } from './screens';
import { number, t, tr } from './strings';
import { haul } from './treasures';
import { prose } from './words';

/** The last look before a flight: what it is like, what can be won, how and with whom to fly. */

export interface BriefingActions {
  /** `resume`: goes on where the flight was broken off. */
  fly(mode: ModeId, resume: boolean): void;
  /** Another bat takes over. */
  pick(bat: HeroId): void;
  sound(id: string): void;
  back(): void;
}

/** Quick change among the bats that have joined. Alone, nobody has to choose. */
function riders(pilot: Pilot, actions: Pick<BriefingActions, 'pick' | 'sound'>): HTMLElement | null {
  if (pilot.crew.length < 2) return null;
  const row = h('div', { class: 'riders' });
  const talent = h('p', { class: 'talent' });
  const draw = (): void => {
    talent.replaceChildren(h('b', {}, `${batName(pilot, pilot.bat)}: `), prose(batOf(pilot.bat).talent));
    for (const button of row.children) button.classList.toggle('on', button.getAttribute('data-bat') === pilot.bat);
  };
  row.append(
    ...pilot.crew.map((bat) =>
      h('button', { class: 'rider', 'data-bat': bat, 'aria-label': batName(pilot, bat), onclick: () => {
        actions.pick(bat);
        actions.sound('ui_move');
        draw();
      } }, portrait(bat)),
    ),
  );
  draw();
  return h('div', { class: 'choice' }, h('h3', {}, t('whoFlies')), row, talent);
}

/** The ways to fly once more, each with what it is like and what it brings. */
function ways(pilot: Pilot, id: LevelId, chosen: ModeId, pick: (mode: ModeId) => void): HTMLElement | null {
  const p = pilot.levels[id];
  if (!p?.medal) return null;
  const text = h('p', { class: 'talent' });
  const buttons = (['normal', ...MODES.map((m) => m.id)] as ModeId[]).map((mode) => {
    const info = MODES.find((m) => m.id === mode);
    const done = info !== undefined && p.modes.includes(info.id);
    return h(
      'button',
      { class: `btn way-to${done ? ' done' : ''}`, 'data-mode': mode, onclick: () => {
        pick(mode);
        draw(mode);
      } },
      modeIcon(mode),
      info ? tr(info.name) : t('modeNormal'),
      done ? icon('check') : null,
    );
  });
  const draw = (mode: ModeId): void => {
    const info = MODES.find((m) => m.id === mode);
    for (const b of buttons) {
      b.classList.toggle('on', b.dataset.mode === mode);
      b.classList.toggle('ghost', b.dataset.mode !== mode);
    }
    const [before, after] = t('modePrize').split('{n}') as [string, string];
    const prize = info ? (p.modes.includes(info.id) ? [' ', h('b', {}, t('modeDone'))] : [' ', before, dust(info.dust), after]) : [];
    text.replaceChildren(info ? prose(info.text) : t('modeNormalText'), ...prize);
  };
  draw(chosen);
  return h('div', { class: 'choice' }, h('h3', {}, t('wayToFly')), h('div', { class: 'ways' }, ...buttons), text);
}

export function briefingScreen(pilot: Pilot, id: LevelId, pause: Pause | null, skillName: (id: SkillId) => string, actions: BriefingActions): HTMLElement {
  const level = LEVELS[id];
  const p = pilot.levels[id];
  let mode: ModeId = pause?.mode ?? 'normal';
  const badges = badgesFor(id).map((b) => {
    const have = p?.badges.includes(b.id) ?? false;
    const soFar = b.id === 'swift' && !have && p?.air ? ` ${t('soFar', { n: Math.ceil(p.air) })}` : '';
    return h('li', { class: have ? 'have' : '' }, pin(b.id, have, '', b.sign), h('span', {}, h('b', {}, tr(b.name)), ` ${prose(b.text).replace('{n}', String(level.swift))}${soFar}`));
  });
  const start = pause
    ? [
        h('button', { class: 'btn', onclick: () => actions.fly(mode, false) }, icon('again'), t('fromStart')),
        h('button', { class: 'btn gold big', 'data-first': true, onclick: () => actions.fly(pause.mode, true) }, icon('play'), t('goOn')),
      ]
    : [h('button', { class: 'btn gold big', 'data-first': true, onclick: () => actions.fly(mode, false) }, icon('play'), t('fly'))];
  return h(
    'div',
    { class: 'screen brief' },
    h('div', { class: 'backdrop' }, photo(`chapter-${level.chapter}`, 'map')),
    header('', actions.back),
    h(
      'div',
      { class: 'panel board' },
      h(
        'div',
        { class: 'look' },
        photo(`level-${id}`, 'wing'),
        h('span', { class: 'num' }, String(numberOf(id))),
        p?.medal ? h('span', { class: 'medal', html: medalSvg(p.medal) }) : null,
        h('div', { class: 'under' }, haul(id, p?.gems ?? 0), p?.best ? h('span', { class: 'best' }, h('small', {}, t('best')), number(p.best)) : null),
      ),
      h(
        'div',
        { class: 'about' },
        h('h2', {}, tr(level.name)),
        h('p', { class: 'motto' }, prose(level.motto)),
        h('p', { class: 'skills' }, h('b', {}, `${t('practises')}: `), [...new Set(level.skills)].slice(0, 5).map(skillName).join(', ')),
        h('ul', { class: 'to-win' }, ...badges),
      ),
      h(
        'div',
        { class: 'how' },
        ways(pilot, id, mode, (next) => {
          mode = next;
        }),
        riders(pilot, actions),
        h('div', { class: 'start' }, pause ? h('p', {}, t('endedAfter', { n: pause.at.challenges })) : null, ...start),
      ),
    ),
  );
}

/** The same before the night patrol: what is special tonight. */
export function patrolScreen(pilot: Pilot, patrol: Patrol, night: number, actions: BriefingActions): HTMLElement {
  const { row, best, day } = pilot.patrol;
  const flown = day === night;
  const going = flown ? row : day === night - 1 ? row + 1 : 1;
  return h(
    'div',
    { class: 'screen brief night' },
    h('div', { class: 'backdrop' }, photo(`chapter-${patrol.chapter}`, 'lantern')),
    header('', actions.back),
    h(
      'div',
      { class: 'panel board' },
      h('div', { class: 'look omen' }, photo(`level-${patrol.level.scenery ?? patrol.chapter}`, 'lantern'), h('span', { class: 'lamp' }, icon(OMEN_SIGNS[patrol.omen.id]))),
      h(
        'div',
        { class: 'about' },
        h('h2', {}, t('patrol')),
        h('p', { class: 'motto' }, prose({ cs: t('patrolAbout'), en: t('patrolAbout') })),
        h('div', { class: 'tonight' }, h('small', {}, t('tonight')), h('b', {}, tr(patrol.omen.name)), h('p', {}, prose(patrol.omen.text))),
        h(
          'ul',
          { class: 'numbers' },
          h('li', {}, icon('moonstone'), t('patrolRow', { n: going })),
          best ? h('li', {}, icon('cup'), `${t('patrolBest')}: ${number(best)}`) : null,
          h('li', { class: flown ? 'have' : '' }, icon(flown ? 'check' : 'star'), t(flown ? 'patrolDone' : 'patrolBonus')),
        ),
      ),
      h('div', { class: 'how' }, riders(pilot, actions), h('div', { class: 'start' }, h('button', { class: 'btn gold big', 'data-first': true, onclick: () => actions.fly('normal', false) }, icon('play'), t('patrolGo')))),
    ),
  );
}

export const OMEN_SIGNS: Record<Patrol['omen']['id'], string> = { gold: 'bug', wind: 'wind', dark: 'dark', swift: 'wild', swarms: 'swarm', armour: 'helmet' };
