import * as THREE from 'three';

import type { Flight } from '../../game/flight';
import { FIGURES } from '../../game/levels/paper';
import type { Entity, FlightEvent, Hole } from '../../game/types';
import type { HazardHooks } from '../hazards';
import { G } from '../globals';
import { blendMood, LevelScenery, type SceneryContext } from '../scenery';
import { Book } from './paper-book';
import { slit } from './paper-craft';
import { Ending } from './paper-end';
import { NightPage, Runner } from './paper-guests';
import { PAPER, readyPaper } from './paper-kit';
import { Land } from './paper-land';
import { furnish } from './paper-rooms';
import { Valley } from './paper-secret';
import { PaperSky } from './paper-sky';
import { Snips } from './paper-snips';
import { dragonRing, pinwheel, thing } from './paper-things';
import { knife, Shears } from './paper-tools';
import { BEFORE, type Figure, Leaf, LEAN } from './paper-turn';
import { type Theme, WORLDS } from './paper-worlds';

/** Flight 3 of the library: a pop-up book as large as a hill. Everything in it is folded out of paper. */

/** A piece of the way in one world. */
interface Room {
  theme: Theme;
  from: number;
  to: number;
  /** Towards the moon of this world. */
  moon: THREE.Vector3;
}

/** A page that is turned: where one flies through it, and what is behind it. */
interface Turn {
  leaf: Leaf;
  at: number;
  /** It begins to rise so far ahead, and stands upright so far ahead. */
  rises: number;
  stands: number;
  /** From here on it covers the whole view, and the world behind it may be there. */
  opens: number;
  before: Theme;
  after: Theme;
}

/** Worlds one after another in the parts of the way in which pages are turned: in front of the first page, and behind each of them. */
const TURNED: Readonly<Record<string, readonly Theme[]>> = {
  turn: ['clouds', 'violet', 'teal', 'rose', 'fair'],
  leafing: ['night', 'meadow', 'fair', 'woods', 'clouds', 'garden', 'cut', 'still'],
  blank: ['still', 'blank'],
};

/** The book tells its own story, in letters that stand up on the page: text, place in its part of the way, x, height. */
const TALE: Readonly<Record<string, readonly (readonly [text: string, at: number, x: number, tall: number])[]>> = {
  meadow: [['Byl jednou jeden les.', 34, 0, 7]],
  woods: [['Vstával, jen když', 22, -4, 6.4], ['šel někdo kolem.', 36, 4, 6.4]],
  cut: [['Pak přišly nůžky.', 40, 0, 7.4]],
  garden: [['Zatáhni, a uvidíš!', 40, 0, 6.8]],
  clouds: [['A nahoře bylo moře.', 44, 0, 7]],
  fair: [['Za stránkou', 30, -3, 6.4], ['hrála pouť.', 44, 4, 6.4]],
  night: [['Pak někdo zhasl.', 42, 0, 7]],
  blank: [['A potom', 292, 0, 8.4]],
};

const colorsOf = (...list: string[]): THREE.Color[] => list.map((tone) => new THREE.Color(tone));
const CONFETTI = colorsOf('#ff7a5c', '#ffd24a', '#6cc8a4', '#8aa8f0', '#f4a0c8', '#f8f0dc', '#58b0b8', '#f8f0dc');
const SHEETS = colorsOf('#fbf2dc', '#f4e8cc', '#fff8ea');

const { smoothstep, smootherstep, lerp } = THREE.MathUtils;

/** Angle of a page at its hinge, and how far its free end is ahead of that; `ahead`: distance to the place where one flies through it. */
function turning(ahead: number, { rises, stands }: Turn): readonly [angle: number, curl: number] {
  const upright = Math.PI / 2;
  if (ahead >= rises) return [0, 0];
  if (ahead > stands) {
    const t = (rises - ahead) / (rises - stands);
    return [upright * smootherstep(t, 0, 1), 1.25 * Math.sin(Math.PI * Math.min(1, t * 0.88)) ** 1.2 + 0.1 * t];
  }
  if (ahead > 0) {
    const t = 1 - ahead / stands;
    return [lerp(upright, LEAN, smoothstep(t, 0, 1)), 0.55 * (1 - t) ** 1.4];
  }
  if (ahead > -9) return [LEAN - ahead * 0.004, 0];
  const t = Math.min(1, (-9 - ahead) / 34);
  return [lerp(LEAN + 0.036, Math.PI, t * t), -0.8 * Math.sin(Math.PI * t)];
}

export class PaperScenery extends LevelScenery implements HazardHooks {
  private readonly land: Land;
  private readonly rooms: Room[] = [];
  private readonly turns: Turn[] = [];
  private readonly heaven = new PaperSky();
  private readonly shears: Shears;
  private readonly book: Book | null = null;
  private ending: Ending | null = null;
  private readonly page: NightPage;
  private readonly runners: Runner[] = [];
  private readonly valley: Valley | null = null;
  private readonly snips = new Snips();

  constructor(context: SceneryContext) {
    super(context, 40, 330, 110);
    readyPaper();
    this.land = new Land(context, this.scatter, (model, s, place) => this.inTheWay(model, s, place));
    this.shears = new Shears(context, (s) => this.snipped(s));
    this.plan();
    this.group.add(this.land.group, this.heaven.mesh, this.shears.group, this.snips.mesh);
    for (const { leaf } of this.turns) this.group.add(leaf.mesh);
    const { land } = this;
    this.page = this.guests();
    this.rooms.forEach(({ theme, from, to }, i) => {
      if (theme === 'shore') return;
      const cover = theme === 'cover';
      // The book lies a little behind the place where its part of the way begins.
      const start = cover ? from + 12 : i === 0 ? from - 160 : from;
      const blank = theme === 'blank';
      if (blank) {
        this.ending = new Ending(land, WORLDS.blank.page, from, to);
        this.group.add(this.ending.group);
      }
      const end = blank ? (this.ending as Ending).start : i === this.rooms.length - 1 ? to + 300 : to;
      land.quick = to - from < 130;
      if (cover) land.bareUntil = from + 200;
      const small = cover || this.rooms[i - 1]?.theme === 'cover';
      land.ground(start, end, { ...WORLDS[theme].page, ...(small ? { half: 186 } : {}) });
      furnish(land, theme, start, end);
    });
    const over = this.rooms.findIndex(({ theme }) => theme === 'cover');
    if (over > 0) {
      this.book = new Book(land, (this.rooms[over] as Room).from);
      this.group.add(this.book.group);
    }
    land.build();
    const secret = context.level.secrets?.[0];
    if (secret) {
      this.valley = new Valley(context.assets, secret.sections);
      this.group.add(this.valley.group);
    }
    // Paper throws its shadows itself; it is no caster for the shadow of the moon.
    this.scatter.build(undefined, false);
    this.finish();
    context.sky.mesh.visible = false;
    this.look(this.rooms[0] as Room, 1);
  }

  /** Rooms and turning pages, as the script wants them. */
  private plan(): void {
    const { path, level } = this.c;
    const add = (theme: Theme, from: number, to: number): void => {
      const last = this.rooms.at(-1);
      if (last?.theme === theme) last.to = to;
      else this.rooms.push({ theme, from, to, moon: new THREE.Vector3() });
    };
    level.sections.forEach(({ zone, length, spawn = [] }, i) => {
      const start = path.starts[i] as number;
      const worlds = TURNED[zone];
      const walls = spawn.filter((e) => e.kind === 'wall' && e.look in FIGURES);
      if (!worlds || walls.length === 0) {
        add(zone in WORLDS ? (zone as Theme) : 'meadow', start, start + length);
        return;
      }
      const close = zone === 'leafing';
      let from = start;
      walls.forEach((wall, k) => {
        if (wall.kind !== 'wall') return;
        const at = start + wall.at;
        const [before, after] = [worlds[k] as Theme, worlds[k + 1] as Theme];
        const [first, own] = [wall.holes[0] as Hole, (FIGURES[wall.look] as readonly Hole[])[0] as Hole];
        const [rises, stands] = close ? [100, 35] : [160, 45];
        add(before, from, at + BEFORE);
        from = at + BEFORE;
        const leaf = new Leaf(path, {
          hinge: from, long: 170, half: 190, lift: 0.14 * (walls.length - k),
          look: { ...WORLDS[before].page, light: WORLDS[after].lamp, pins: before === 'night' ? 1 : 0 },
          figure: { kind: wall.look.slice(4) as Figure, x: first.x - own.x, y: first.y - own.y },
        });
        this.turns.push({ leaf, at, rises, stands, opens: stands + 14, before, after });
      });
      add(worlds[walls.length] as Theme, from, start + length);
    });
    for (const { from, moon, theme } of this.rooms) {
      const [right, up] = WORLDS[theme].moonAt ?? [14, 21];
      const heading = path.heading(Math.max(0, from + 90)) + THREE.MathUtils.degToRad(right);
      const e = THREE.MathUtils.degToRad(up);
      moon.set(Math.sin(heading) * Math.cos(e), Math.sin(e), -Math.cos(heading) * Math.cos(e));
    }
  }

  /** The page on its line, animals that run along, slits for everything that slides, and the lines of the tale. */
  private guests(): NightPage {
    const { land } = this;
    const { path, level } = this.c;
    const readings: { from: number; to: number; hangs: boolean }[] = [];
    const told = new Set<string>();
    level.sections.forEach(({ zone, length, challenges = [], spawn = [] }, i) => {
      const from = path.starts[i] as number;
      if (challenges.some(({ skills }) => skills.some((skill) => skill.startsWith('read.')))) readings.push({ from, to: from + length, hangs: zone === 'garden' });
      for (const e of spawn) {
        if (e.kind !== 'post' || !e.move?.x) continue;
        const far = Math.abs(e.move.x);
        if (e.look === 'scarecrow' || e.look === 'stork') land.put(slit(this.c.assets, far, e.x + e.move.x > 0 ? 1 : -1), from + e.at, e.x, { shade: false });
        // Two halves of a hedge share one slit on each side.
        if (e.look === 'hedge' && Math.abs(e.x) < 7) land.put(slit(this.c.assets, far + 2, e.x > 0 ? 1 : -1), from + e.at, e.x + Math.sign(e.x) * 1.9, { shade: false });
      }
      if (challenges.length > 0) return;
      const tale = TALE[zone];
      if (tale && !told.has(zone)) for (const [text, at, x, tall] of tale) land.write(text, from + at, { x, tall, tone: zone === 'blank' ? '#1c2a6c' : WORLDS[zone as Theme].lamp, ...(zone === 'night' ? { edge: '#22304c' } : {}) });
      told.add(zone);
    });
    for (const { theme, from, to } of this.rooms) {
      if (theme !== 'woods' && theme !== 'meadow') continue;
      if (to - from < 380) continue;
      const task = theme === 'meadow' ? 172 : 0;
      const runner = new Runner(land, theme === 'meadow' ? 'fox' : 'deer', theme === 'meadow' ? -1 : 1, from + task + 74, from + task + 350, from + 5);
      this.runners.push(runner);
      this.group.add(runner.group);
    }
    const page = new NightPage(land, readings);
    this.group.add(page.group);
    return page;
  }

  private roomAt(s: number): Room {
    return this.rooms.find((room) => s < room.to) ?? (this.rooms.at(-1) as Room);
  }

  // ------------------------------------------------------------------------------ the light

  /** Light, sky and moon go towards those of a room; `k` = 1 sets them at once. */
  private look({ theme, moon }: Room, k: number): void {
    blendMood(WORLDS[theme].mood, k, this.c.post);
    this.heaven.blend(WORLDS[theme].sky, k);
    G.uMoonDir.value.lerp(moon, k).normalize();
  }

  private light(s: number, dt: number): void {
    const turn = this.turns.find(({ at, opens }) => s > at - opens && s < at + BEFORE);
    if (turn) {
      // Behind the page it is already another world; in front of it the light follows.
      const { at, opens, before } = turn;
      const room = this.roomAt(at + BEFORE + 1);
      blendMood(WORLDS[before].mood, 1, this.c.post);
      this.look(room, 1 - smoothstep(at - s, 4, opens));
      this.heaven.blend(WORLDS[room.theme].sky, 1);
      G.uMoonDir.value.copy(room.moon);
      return;
    }
    const room = this.roomAt(s + 10);
    // Where a page has not been turned yet, the light stays as it is.
    const waits = this.turns.some(({ at }) => s < at && s + 10 >= at + BEFORE);
    if (!waits) this.look(room, 1 - Math.exp(-dt * 1.4));
  }

  // --------------------------------------------------------------------------- obstacles

  override obstacle(e: Entity): THREE.Object3D | null {
    if (e.look === 'scissors') return this.shears.model(e);
    if (e.look === 'knife') return knife(e.high, e.radius);
    const { theme } = this.roomAt(e.s);
    return thing(this.c.assets, e, theme, WORLDS[theme], Math.round((Math.abs(e.baseX) - 16) / 2.7));
  }

  hazard(e: Entity): THREE.Object3D | null {
    if (e.kind === 'hoop' && e.look === 'dragon') return dragonRing(this.c.assets, e.long, e.radius);
    if (e.kind === 'rotor' && e.look === 'pinwheel') return pinwheel(this.c.assets, Math.round(e.s / 22), e.long, e.radius, e.spin);
    // Pages that are turned belong to the land.
    if (e.kind === 'wall' && e.look in FIGURES) return new THREE.Group();
    return null;
  }

  /** A snippet that begins at a place beside the way. */
  private snippet(s: number, x: number, y: number, velocity: THREE.Vector3, size: number, life: number, colors: readonly THREE.Color[] = CONFETTI): void {
    const from = new THREE.Vector3();
    this.c.path.point(s, x, y, from);
    this.snips.add({ from, velocity, color: colors[Math.floor(Math.random() * colors.length)] as THREE.Color, size, life });
  }

  /** The scissors have closed: what they have cut off falls down. */
  private snipped(s: number): void {
    const velocity = new THREE.Vector3();
    for (let i = 0; i < 30; i++) {
      velocity.set((Math.random() - 0.5) * 15, Math.random() * 7 - 1, (Math.random() - 0.5) * 15);
      this.snippet(s, (Math.random() - 0.5) * 18, (Math.random() - 0.5) * 1.4, velocity, 0.14 + Math.random() * 0.22, 3 + Math.random() * 3);
    }
  }

  /** What is in the air: confetti where the scissors are at work, loose sheets where somebody leafs through the book. */
  private weather(flight: Flight, dt: number): void {
    const { s, wind } = flight;
    const zone = this.zone(s + 20);
    const asked = flight.challenge !== null;
    const gust = Math.hypot(wind.x, wind.y);
    PAPER.uGust.value.set(0.4 + gust * 0.22, wind.x * 0.1);
    const velocity = new THREE.Vector3();
    const { path, level } = this.c;
    const quiet = (at: number): boolean => !!level.sections[path.section(at)]?.challenges?.length;
    if (zone === 'cut') {
      for (let n = dt * (asked ? 14 : 30); Math.random() < n; n--) {
        velocity.set((Math.random() - 0.5) * 4, -1.5 - Math.random() * 2, (Math.random() - 0.5) * 4);
        const at = s + 14 + Math.random() * 70;
        // Where something is asked it falls beside the answers, never in front of them.
        const free = quiet(at) ? 15 : 0;
        this.snippet(at, (Math.random() < 0.5 ? 1 : -1) * (free + Math.random() * (24 - free * 0.5)), 6 + Math.random() * 12, velocity, 0.13 + Math.random() * 0.2, 7);
      }
    } else if (zone === 'leafing' && gust > 0.6) {
      const f = this.c.path.frame(s, this.frame);
      for (let n = dt * 26; Math.random() < n; n--) {
        const at = s + 10 + Math.random() * 60;
        // The last ones have to be down before anything is asked.
        if (quiet(at + 45)) continue;
        const blow = wind.x * (5 + Math.random() * 5);
        velocity.set(f.rx * blow, 2 + Math.random() * 5, f.rz * blow);
        this.snippet(at, -Math.sign(wind.x) * (8 + Math.random() * 20), (Math.random() - 0.5) * 16, velocity, Math.random() < 0.3 ? 0.9 + Math.random() * 0.6 : 0.16 + Math.random() * 0.2, 4, Math.random() < 0.6 ? SHEETS : CONFETTI);
      }
    }
  }

  // ------------------------------------------------------------------------------ update

  override update(dt: number, flight: Flight, camera: THREE.PerspectiveCamera): void {
    super.update(dt, flight, camera);
    const { s } = flight;
    const heading = this.c.path.heading(s);
    PAPER.uAhead.value.set(Math.sin(heading), -Math.cos(heading));
    let end = 1e5;
    let risen = 1e5;
    for (const turn of this.turns) {
      const { leaf, at, opens } = turn;
      const ahead = at - s;
      const { hinge } = leaf.spec;
      if (ahead > opens) end = Math.min(end, hinge - s);
      leaf.mesh.visible = ahead < 340 && ahead > -52;
      if (!leaf.mesh.visible) continue;
      const [angle, curl] = turning(ahead, turn);
      leaf.pose(angle, curl, ahead < turn.rises && ahead > 4 ? Math.min(1, ahead / 40) : 0);
      leaf.update(dt);
    }
    if (this.book && s < this.book.hinge + 300) {
      const [seen, up] = this.book.update(s, G.uTime.value);
      [end, risen] = [Math.min(end, seen - s), up - s];
    }
    PAPER.uEnd.value.set(end, Math.min(end, risen));
    this.land.update(s, end, dt);
    this.shears.update(flight);
    this.page.update(flight, dt, G.uTime.value);
    for (const runner of this.runners) runner.update(s, G.uTime.value);
    this.ending?.update(s);
    this.weather(flight, dt);
    this.snips.update();
    this.light(s, dt);
  }

  override event(event: FlightEvent, flight: Flight): void {
    this.page.handle(event, flight);
    if (event.type === 'door' && this.valley && this.group.parent) {
      // In the passage this scenery is hidden, so the valley moves out of it for as long as he is there.
      if (event.phase === 'enter') this.valley.enter(this.group.parent, flight);
      else {
        this.valley.leave(this.group);
        this.land.shine();
      }
    }
    if (event.type !== 'smash') return;
    const e = flight.entities.find(({ id }) => id === event.id);
    const turn = this.turns.find(({ at }) => e?.kind === 'wall' && Math.abs(at - e.s) < 0.5);
    turn?.leaf.rip(flight.x, flight.y);
  }

  override dispose(): void {
    super.dispose();
    this.land.dispose();
    this.snips.dispose();
    this.book?.dispose();
    this.ending?.dispose();
    this.page.dispose();
    this.valley?.dispose();
    for (const { leaf } of this.turns) leaf.dispose();
  }
}
