/**
 * Development only: a straight way with every look of every kind, one after another, and a plain scenery
 * that fits every level (cave, pond, town, storm by the names of the zones or by the chapter).
 *   fly.html?level=gallery&show=wall.web&far=45      45 units in front of a look (see `PLACES`)
 *   fly.html?level=gallery&s=1200
 *   fly.html?level=rapids&plain                      a level in the plain scenery
 */
import * as THREE from 'three';

import { fbm, noise3, smooth } from '../core/noise';
import type { Flight } from '../game/flight';
import { action, hole } from '../game/levels/kit';
import type { ChapterId, Entity, LevelDef, Section, Spawn } from '../game/types';
import { G } from '../view/globals';
import { blendMood, LevelScenery, type Mood, ribbon, type RibbonPart, type SceneryContext } from '../view/scenery';
import { transform } from '../view/scatter';
import { NIGHT_SKY } from '../view/sky';
import { surface } from '../view/surface';
import { POND_WATER, Water } from '../view/water';

/** Where everything stands: "kind.look" and its distance from the start. */
export const PLACES: { name: string; s: number }[] = [];

const GAP = 62;
type Home = 'cave' | 'pond' | 'town' | 'storm';
interface Exhibit {
  name: string;
  spawn: (at: number) => readonly Spawn[];
}

const three = [hole(-4.6, 1.2, 2.5, 2.2), hole(4.2, -1, 2.8, 2.4)];
const wall = (look: string, holes = three, more: Partial<Extract<Spawn, { kind: 'wall' }>> = {}): Exhibit => ({ name: `wall.${look}${more.brittle ? '.brittle' : ''}${more.move ? '.move' : ''}`, spawn: (at) => [{ kind: 'wall', at, look, holes, ...more }] });
const hoop = (look: string): Exhibit => ({ name: `hoop.${look}`, spawn: (at) => [{ kind: 'hoop', at, x: 0, y: 0, radius: 3.6, thick: 0.7, look }] });
const rotor = (look: string, arms = 4, more: Partial<Extract<Spawn, { kind: 'rotor' }>> = {}): Exhibit => ({ name: `rotor.${look}`, spawn: (at) => [{ kind: 'rotor', at, x: 0, y: 0, arms, long: 5.4, radius: 0.6, speed: 0.16, phase: 0.06, look, ...more }] });
const jet = (look: string, from: 'floor' | 'roof' | 'left' | 'right' = 'floor', radius = 1.7): Exhibit => ({
  name: `jet.${look}.${from}`,
  // Side by side: quiet, about to burst out, and on (at the time 1 s, see `at` in fly.ts).
  spawn: (at) => (from === 'floor' || from === 'roof' ? [-5.6, 0, 5.6] : [-2.6, 0, 2.6]).map((v, i): Spawn => ({ kind: 'jet', at: from === 'floor' || from === 'roof' ? at : at + i * 9, x: from === 'floor' || from === 'roof' ? v : 0, y: from === 'floor' || from === 'roof' ? 0 : v, radius, period: 4, on: 1.6, phase: [0.35, 0.72, 0.05][i] as number, from, look })),
});
const ball = (look: string, radius = 1.8, more: Partial<Extract<Spawn, { kind: 'ball' }>> = {}): Exhibit => ({ name: `ball.${look}${more.cross ? '.cross' : ''}${more.rush ? '.rush' : ''}`, spawn: (at) => [{ kind: 'ball', at, x: 0, y: 0, radius, look, ...more }] });
const post = (look: string, more: Partial<Extract<Spawn, { kind: 'post' }>> = {}): Exhibit => ({ name: `post.${look}`, spawn: (at) => [{ kind: 'post', at, x: 2.6, radius: 1.6, look, ...more }] });
const beam = (look: string): Exhibit => ({ name: `beam.${look}`, spawn: (at) => [{ kind: 'beam', at, y: 1.5, radius: 1.1, look }] });
const drop = (look: string): Exhibit => ({ name: `fall.${look}`, spawn: (at) => [{ kind: 'fall', at, x: 2, radius: 1.4, top: 1.6, look }] });
const crossing = (look: string, radius: number, high = 0): Exhibit => ball(look, radius, { x: -15, y: high ? -4 : 0, cross: { x: 15, ...(high ? { y: -4 } : {}), time: 4, high } });

const HOMES: Record<Home, readonly Exhibit[]> = {
  cave: [
    wall('rock', [hole(-3.6, 0, 2.6, 2.4, true), hole(3.8, 1, 2.6, 2.4, true)]), wall('planks', [hole(-4.4, 0.6, 2.8, 2.5), hole(3.8, -1.4, 2.7, 2.4)]), wall('boards', [hole(-6, 2.6, 2.1, 1.9), hole(6, -2.4, 2.1, 1.9)], { brittle: true }), wall('crystal'), wall('crystal', [hole(0, 0, 3, 2.6, true)], { brittle: true }),
    hoop('rust'), rotor('root'), rotor('drill', 3), jet('geyser'), jet('steam', 'left', 1.5), jet('steam', 'floor', 1.5), jet('spores'),
    post('stalagmite', { top: 2.4 }), post('stalactite', { bottom: -2 }), post('pillar'), post('mushroom', { top: 1.5 }), post('tooth_rock', { top: 0.5 }), post('tooth_iron', { bottom: 0.5 }), beam('rib'), beam('timber'), beam('pipe'),
    ball('crystal'), ball('trunk', 1.9, { rush: 14 }), ball('minecart', 1.9), crossing('minecart', 1.9), drop('crystal'), drop('stone'),
    { name: 'door.open', spawn: (at) => [{ kind: 'door', at, x: 0, y: 0, secret: 0 }] }, { name: 'door.dash', spawn: (at) => [{ kind: 'door', at, x: 0, y: 0, secret: 1, needs: 'dash' }] }, { name: 'door.turbo', spawn: (at) => [{ kind: 'door', at, x: 0, y: 0, secret: 2, needs: 'turbo' }] },
    { name: 'bugs.gun', spawn: (at) => [{ kind: 'bugs', pattern: 'line', at, count: 3, x: 0, y: 1, size: 3.4, gun: true }] }, { name: 'bugs.gold', spawn: (at) => [{ kind: 'bugs', pattern: 'line', at, count: 1, x: 1, y: 1, gold: true }] }, { name: 'bugs.vee', spawn: (at) => [{ kind: 'bugs', pattern: 'vee', at, count: 7, x: 0, y: 1, size: 2.3 }] },
  ],
  pond: [
    wall('web', [hole(-4.6, 1.2, 2.5, 2.2), hole(4.4, -1.4, 2.4, 2.2)], { brittle: true }), wall('reeds'), wall('reeds', [hole(0, 0, 2.6, 2.4, true)], { move: { x: 3, period: 5 } }), hoop('rope'), rotor('paddle', 6), rotor('sail'), jet('bubbles'), jet('spores'),
    post('trunk', { top: 2 }), post('tooth_wood', { top: 0.5 }), beam('branch'), ball('millstone', 2.2), crossing('millstone', 2.2), crossing('carp', 1.7, 7), ball('barrel', 1.6, { rush: 12 }), ball('log', 1.8),
  ],
  town: [
    wall('facade', [hole(-4.6, 1, 2.6, 2.4), hole(4.4, -1, 2.7, 2.5)]), wall('laundry'), wall('brass', [hole(-4, 1, 2.6, 2.6, true), hole(4.4, -1, 2.5, 2.5, true)]), wall('gate'), hoop('cog'), hoop('lampions'), rotor('hand', 2), rotor('halberd', 3), jet('sparks'), jet('smoke'), jet('steam', 'right', 1.5),
    post('chimney', { top: 1.5 }), post('pendulum'), post('chain', { bottom: -1 }), beam('bridge'), beam('rope'), ball('lampion', 1.5), crossing('cart', 2), ball('rocket', 1.2, { rush: 22 }), ball('kite', 1.7, { move: { x: 3, y: 1.5, period: 5 } }), ball('chandelier', 2), ball('cannonball', 1.2, { rush: 20 }), ball('crate', 1.6), drop('sack'), drop('crate'),
    // Of paper, from the third flight of the library.
    wall('cut_moon', [hole(-3.1, 0, 2.1, 2.5, true)]), wall('cut_star', [hole(0, 0, 2.9, 2.7, true)]), wall('cut_leaf', [hole(0, 0, 2.5, 4.2, true)]), wall('cut_bat', [hole(0, 0, 2.7, 2, true)]), hoop('dragon'), rotor('pinwheel'),
    post('papertree'), post('bloom', { top: 2.8 }), post('mound', { top: -0.8 }), post('cloudlet', { bottom: 0.8 }), post('scissors', { top: -1 }), post('scarecrow', { top: 2.2 }), post('stork', { top: 2.2 }), post('hedge'), post('stick', { top: 0 }), post('horse', { bottom: -2.4 }), post('blackpine', { top: 3 }),
    // From the river of ink, the second flight of the library.
    wall('stencil', [hole(-3.6, 0, 3.1, 3.1, true), hole(5, -0.4, 2.2, 2.2, true)]), wall('blotter', [hole(-5, 0.8, 2.6, 2.4)], { brittle: true }), wall('bottleneck', [hole(0, 0, 3, 3, true)]), hoop('unseen'), jet('ink'), jet('ink', 'roof'),
    post('pencil', { top: 2 }), post('quill'), post('swing', { bottom: -2.2 }), post('compass'), post('nib_up', { top: 0 }), post('nib_down', { bottom: 0 }), post('rocker', { top: -0.4 }), post('wax', { top: 1 }), beam('pencil'), beam('ruler'), beam('nib'),
    ball('cork', 1.3), crossing('boat', 2), ball('shaving', 1.8), crossing('letter', 1.7, 7), crossing('bottle', 1.6, 6), drop('dart'), drop('bottle'),
    // From the den of Captain Kaňka.
    wall('pigeonholes', [hole(-3.4, 0.2, 3.3, 3), hole(5.2, -1, 2.8, 2.5)]), wall('waxfall', [hole(-2.8, 0.2, 3.4, 3)]), wall('inkfall', [hole(-2.6, 0, 3.8, 3.3)]), hoop('coil'), jet('inkjet'), jet('wax'), jet('tap', 'roof'),
    post('press', { bottom: 0.5 }), post('piston', { top: -0.2 }), post('candle', { top: 3 }), post('ham', { bottom: -2.3 }), post('pile', { top: 2.4 }), beam('belt'), beam('waxstick'), beam('sausages'), drop('stamp'), drop('waxdrop'), drop('quill'),
    crossing('parcel', 1.8), crossing('jar', 1.9), crossing('cork', 1.3, 9), ball('seal', 2.6), ball('ladle', 2), ball('blotlet', 1.8, { rush: 8 }), ball('paperball', 1.9, { rush: 9 }),
    beam('bough'), beam('garland'), beam('washing'), beam('wolf'), ball('plane', 1.4, { rush: 15 }), crossing('crane', 2), ball('serpent', 1.5), crossing('rabbit', 2.4, 7), ball('loose', 1.8), drop('knife'),
  ],
  storm: [
    wall('cloud', [hole(-4.4, 0.8, 2.8, 2.6, true), hole(4.4, -0.8, 2.8, 2.6, true)]), wall('hull', [hole(-4.4, 1, 2.6, 2.4), hole(4.4, -1, 2.5, 2.5, true)]), wall('crystal'), hoop('storm'), hoop('thorns'), rotor('propeller', 3, { speed: 0.5 }), jet('bolt', 'roof'), jet('gust', 'left', 1.8),
    { name: 'door.cloud', spawn: (at) => [{ kind: 'door', at, x: 0, y: 0, secret: 3 }] },
    ball('islet', 2.6), ball('balloon', 1.6), crossing('balloon', 1.6), ball('kite', 1.7), post('mast', { top: 2 }), post('anchor', { bottom: -1 }), drop('icicle'), ball('nonsense', 1.7), post('nonsense'), beam('nonsense'), wall('nonsense'), hoop('nonsense'), rotor('nonsense'), jet('nonsense'),
  ],
};

const sections: Section[] = [];
let start = 0;
for (const [home, list] of Object.entries(HOMES) as [Home, readonly Exhibit[]][]) {
  const spawn: Spawn[] = [];
  let at = 90;
  for (const exhibit of list) {
    spawn.push(...exhibit.spawn(at));
    PLACES.push({ name: PLACES.some((p) => p.name === exhibit.name) ? `${exhibit.name}.${home}` : exhibit.name, s: start + at });
    at += GAP + (exhibit.name.startsWith('jet') ? 14 : 0);
  }
  const length = at + 20;
  sections.push(action(home, length, { width: 10, height: 5.6 }, spawn));
  start += length;
}
// Wind, and everything that comes from behind.
for (const [zone, look] of [['cave', 'flood'], ['storm', 'hurricane'], ['pond', 'catfish'], ['pond', 'swarm'], ['storm', 'avalanche']] as const) {
  sections.push(action(zone, 160, { chase: { look, gap: 30, pace: 1 } }), action(zone, 60, {}));
  PLACES.push({ name: `chase.${look}`, s: start + 60 });
  start += 220;
}
for (const [zone, x, y] of [['pond', 6, 0], ['storm', -7, 1], ['cave', 5, 0]] as const) {
  sections.push(action(zone, 160, { wind: { x, y } }), action(zone, 60, {}));
  PLACES.push({ name: `wind.${zone}`, s: start + 80 });
  start += 220;
}
sections.push(action('storm', 260, { foe: { who: 'komarula', attacks: [{ at: 20, kind: 'fan', count: 7 }, { at: 60, kind: 'curtain' }, { at: 110, kind: 'spiral', count: 20 }, { at: 170, kind: 'aim', count: 5 }] } }), action('storm', 300, {}));
PLACES.push({ name: 'shots', s: start + 110 });

const passage = (theme: 'crystal' | 'grotto' | 'cellar' | 'cloud'): NonNullable<LevelDef['secrets']>[number] => ({
  theme,
  sections: [
    action('secret', 330, { width: 6.4, height: 4.6, turn: 60, climb: -6 }, { kind: 'dust', pattern: 'helix', at: 36, count: 22, amp: 2.6, gap: 2.8 }, ...[0, 1, 2, 3].map((i): Spawn => ({ kind: 'post', at: 118 + i * 34, x: i % 2 ? -1.8 : 1.8, radius: 1.1, look: 'crystal' })), { kind: 'ring', at: 262 }),
    { zone: 'secret', length: 155, width: 8, height: 5, challenges: [{ mechanic: 'lock', skills: ['calc.muldiv'], gold: true }] },
    action('secret', 190, { width: 6.4, height: 4.6, turn: -50, climb: 6 }, { kind: 'dust', pattern: 'ring', at: 40, count: 14, amp: 3 }, { kind: 'dust', pattern: 'helix', at: 92, count: 26, amp: 2.4, gap: 2.8 }),
  ],
});

export const GALLERY: LevelDef = {
  id: 'patrol',
  chapter: 'cave',
  name: { cs: 'Galerie', en: 'Gallery' },
  motto: { cs: '', en: '' },
  music: 'cave',
  ambience: 'amb_cave',
  skills: [],
  par: 1,
  swift: 1,
  sections,
  secrets: [passage('crystal'), passage('grotto'), passage('cellar'), passage('cloud')],
};

const dark = (ambient: string, low: string, haze: number, exposure = 1.2): Mood => ({ ambientTop: ambient, ambientBottom: '#1d1a4a', moon: '#8fa8ff', moonPower: 0, hazeLow: low, hazeHigh: low, hazeMoon: '#000000', haze, mist: 0, mistHeight: 0, mistFall: 0.1, exposure });
const MOODS: Record<Home, Mood> = {
  cave: dark('#4a62b4', '#1f3380', 0.0095),
  pond: { ambientTop: '#33479a', ambientBottom: '#10203a', moon: '#a9c2ff', moonPower: 1.1, hazeLow: '#1f4a86', hazeHigh: '#0c1a48', hazeMoon: '#5d86c4', haze: 0.0032, mist: 0, mistHeight: 0, mistFall: 0.1, exposure: 1.1 },
  town: { ambientTop: '#4a4aa4', ambientBottom: '#3a2650', moon: '#b0b8ff', moonPower: 1.05, hazeLow: '#3c3a8c', hazeHigh: '#181448', hazeMoon: '#7a78c8', haze: 0.003, mist: 0, mistHeight: 0, mistFall: 0.1, exposure: 1.12 },
  storm: { ambientTop: '#5a4aa4', ambientBottom: '#2a1648', moon: '#b8b0ff', moonPower: 1, hazeLow: '#3c2a78', hazeHigh: '#140c38', hazeMoon: '#6a5cc4', haze: 0.0034, mist: 0, mistHeight: 0, mistFall: 0.1, exposure: 1.16 },
};

/** Which of the four places a zone looks like. The library has a town around it. */
function homeOf(zone: string, chapter: ChapterId): Home {
  return zone in MOODS ? (zone as Home) : chapter === 'library' ? 'town' : chapter;
}

/** A tunnel for caves, water for the pond, a street for the town, and nothing but sky for the storm. */
export class PlainScenery extends LevelScenery {
  private readonly tubes: { mesh: THREE.Mesh; start: number; end: number }[] = [];
  private readonly land: RibbonPart[] = [];
  private readonly water: Water | null = null;
  private readonly level: number;

  constructor(context: SceneryContext) {
    super(context, 60, 330, 200);
    const { path, level, assets } = context;
    let lowest = Infinity;
    for (let s = 0; s < path.length; s += 10) lowest = Math.min(lowest, path.frame(s, this.frame).py - this.frame.height);
    this.level = lowest - 3;
    level.sections.forEach((section, i) => {
      const from = path.starts[i] as number;
      const home = homeOf(section.zone, level.chapter);
      if (home === 'cave') this.tube(from - 4, from + section.length + 4);
      if (home === 'town') this.land.push(...ribbon(path, { from, to: from + section.length, step: 8, columns: [-140, -90, -60, -40, -26, -14, 0, 14, 26, 40, 60, 90, 140], height: (_s, x) => this.level - 22 + Math.abs(x) * 0.04, material: surface('cobble'), uv: true, tint: () => new THREE.Color('#8a86b0') }));
    });
    for (const part of this.land) this.group.add(part.mesh);
    if (level.sections.some((s) => homeOf(s.zone, level.chapter) === 'pond')) {
      const f = path.frame(path.length / 2, this.frame);
      const g = new THREE.PlaneGeometry(900, path.length + 800, 30, 60).rotateX(-Math.PI / 2).translate(f.px, this.level, f.pz);
      this.water = new Water(g, this.level, POND_WATER, 0);
      this.group.add(this.water.mesh);
    }
    for (let s = 20; s < path.length; s += 26) {
      const home = homeOf(this.zone(s), level.chapter);
      const f = path.frame(s, this.frame);
      const side = Math.round(s / 26) % 2 ? 1 : -1;
      if (home === 'cave' && assets.has('crystal_b')) {
        const p = this.at(s, side * (f.width + 2.5), -f.height - 1.5);
        this.scatter.add('crystal_b', s, transform(p.x, p.y, p.z, s, 0.9), { color: new THREE.Color(side > 0 ? '#1fd1c1' : '#8f5bff') });
        this.lamp(p.add(new THREE.Vector3(0, 3, 0)), side > 0 ? '#1fd1c1' : '#8f5bff', 26, 1.2, 0.1, 6);
      }
      if (home === 'town' && assets.has('house_a')) {
        const p = this.at(s, side * 34, 0);
        this.scatter.add((['house_a', 'house_b', 'house_d', 'house_f'] as const)[Math.round(s / 26) % 4] as string, s, transform(p.x, this.level - 22, p.z, -path.heading(s) - (side * Math.PI) / 2, 1.2));
      }
      if (home === 'pond' && assets.has('willow')) {
        const p = this.at(s, side * 60, 0);
        this.scatter.add('willow', s, transform(p.x, this.level, p.z, s, 1.1));
      }
      if (home === 'storm' && assets.has('islet_a')) {
        const p = this.at(s, side * 46, -8);
        this.scatter.add('islet_a', s, transform(p.x, p.y, p.z, s, 1.2));
      }
    }
    this.finish();
    context.sky.mesh.visible = true;
    context.sky.look(NIGHT_SKY);
    this.moonAt(0, 28, 24);
    blendMood(MOODS[homeOf(this.zone(1), level.chapter)], 1, context.post);
  }

  private tube(from: number, to: number): void {
    const { path } = this.c;
    const n = 60;
    const step = 2.5;
    const rows = Math.ceil((to - from) / step);
    const position: number[] = [];
    const color: number[] = [];
    const index: number[] = [];
    const one = new THREE.Color('#7a72ab');
    const two = new THREE.Color('#4e5796');
    const tone = new THREE.Color();
    const p = new THREE.Vector3();
    for (let j = 0; j <= rows; j++) {
      const s = from + j * step;
      const f = path.frame(s, this.frame);
      const [a, b] = [f.width + 4, f.height + 3.4];
      for (let i = 0; i <= n; i++) {
        const angle = (i / n) * Math.PI * 2;
        const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
        let r = 1 / (Math.abs(cos / a) ** 2.5 + Math.abs(sin / b) ** 2.5) ** 0.4;
        const rough = fbm(cos * 5 + 7, sin * 5, s * 0.075, 3);
        r *= 1.12 + 0.18 * fbm(cos * 2.2 + s * 0.045, sin * 2.2, s * 0.021, 3);
        r += 0.7 + 0.8 * rough;
        path.point(s, cos * r, sin * r, p);
        position.push(p.x, p.y, p.z);
        tone.copy(one).lerp(two, noise3(p.x * 0.05, p.y * 0.05, p.z * 0.05)).multiplyScalar(0.98 - 0.42 * smooth(0, 0.6, rough));
        color.push(tone.r, tone.g, tone.b);
        if (i < n && j < rows) {
          const q = j * (n + 1) + i;
          index.push(q, q + 1, q + n + 1, q + 1, q + n + 2, q + n + 1);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
    g.setIndex(index);
    g.computeVertexNormals();
    g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, surface('rock', 'cave'));
    mesh.userData.own = true;
    this.tubes.push({ mesh, start: from, end: to });
    this.group.add(mesh);
  }

  override obstacle(_e: Entity): THREE.Object3D | null {
    return null;
  }

  wallStyle(e: Entity): { cave: boolean } {
    return { cave: homeOf(this.zone(e.s), this.c.level.chapter) === 'cave' };
  }

  override update(dt: number, flight: Flight, camera: THREE.PerspectiveCamera): void {
    super.update(dt, flight, camera);
    const { s } = flight;
    const home = homeOf(this.zone(s + 8), this.c.level.chapter);
    blendMood(MOODS[home], 1 - Math.exp(-dt * 3), this.c.post);
    this.c.sky.mesh.visible = home !== 'cave';
    this.c.clear.copy(G.uHazeLow.value);
    for (const t of this.tubes) t.mesh.visible = t.end > s - 40 && t.start < s + 400;
    if (this.water) this.water.mesh.visible = home === 'pond';
  }

  override dispose(): void {
    super.dispose();
    this.water?.dispose();
  }
}
