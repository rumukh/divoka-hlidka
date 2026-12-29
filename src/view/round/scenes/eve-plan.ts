import * as THREE from 'three';

import { fbm } from '../../../core/noise';
import type { Random } from '../../../core/rng';
import type { Land } from '../../../round/land';
import type { Assets } from '../../assets';
import { Scatter, transform } from '../../scatter';
import type { House } from '../../scenes/town-kit';
import { CHRISTMAS, lightHouse } from '../town';

/**
 * The town as a whole. She comes to the square twice, sees it from the hill, from the roofs and from the top of the tree: so everything that is
 * far away from the way is built once, with few triangles, and is always there.
 */

const KINDS: readonly House[] = ['house_a', 'house_b', 'house_c', 'house_d', 'house_e', 'house_f', 'house_g', 'house_h'];
/** Houses stand so far apart, and so far from the way: nearer ones are built beside it with all their details. */
const [WIDE, DEEP] = [17.5, 23];
const CLEAR = 37;
/** The square around the tree stays empty; the town ends so far from the way. */
export const SQUARE = 78;
const EDGE = 175;

export interface PlanSite {
  assets: Assets;
  land: Land;
  random: Random;
  /** Material of the ground beside the way. */
  ground: THREE.Material;
  tree: THREE.Vector3;
  /** Circles in which nothing may be built. */
  holes: readonly { at: THREE.Vector3; r: number }[];
  /** Way position at which the town begins, and the height of its streets. */
  from: number;
  base: number;
}

/** Snow between the houses, all over the town. */
function field({ land, ground, base }: PlanSite): THREE.Mesh {
  const box = new THREE.Box2();
  const p = new THREE.Vector3();
  for (let s = 0; s <= land.path.length; s += 20) {
    land.path.point(s, 0, 0, p);
    box.expandByPoint(new THREE.Vector2(p.x, p.z));
  }
  // So far that nobody sees where it ends, not even from the top of the tree.
  box.expandByScalar(1400);
  const [cols, rows] = [40, 64];
  const g = new THREE.PlaneGeometry(1, 1, cols, rows);
  const place = g.getAttribute('position');
  const color = new Float32Array(place.count * 3);
  const normal = new Float32Array(place.count * 3);
  for (let i = 0; i < place.count; i++) {
    const x = box.min.x + (place.getX(i) + 0.5) * (box.max.x - box.min.x);
    const z = box.min.y + (0.5 - place.getY(i)) * (box.max.y - box.min.y);
    place.setXYZ(i, x, base - 0.5, z);
    color.fill(0.94 + 0.12 * fbm(x * 0.02, 5, z * 0.02, 3), i * 3, i * 3 + 3);
    normal[i * 3 + 1] = 1;
  }
  g.setAttribute('color', new THREE.BufferAttribute(color, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  g.setAttribute('aWay', new THREE.BufferAttribute(new Float32Array(place.count), 1));
  g.computeBoundingSphere();
  const mesh = new THREE.Mesh(g, ground);
  mesh.name = 'field';
  mesh.userData.own = true;
  return mesh;
}

/** Everything of the town that is not beside the way. */
export function townPlan(site: PlanSite): THREE.Group {
  const { assets, land, random, tree, holes, from, base } = site;
  const { path } = land;
  const root = new THREE.Group();
  root.add(field(site));
  const houses = new Scatter(assets, 1e6, 1e6, 1e6);
  const box = new THREE.Box2();
  const p = new THREE.Vector3();
  const line: { s: number; x: number; z: number }[] = [];
  // On the hill there are no houses.
  for (let s = 0; s <= path.length + 60; s += 6) {
    path.point(s, 0, 0, p);
    line.push({ s, x: p.x, z: p.z });
    if (s >= from) box.expandByPoint(new THREE.Vector2(p.x, p.z));
  }
  box.expandByScalar(EDGE);
  const { walls, roofs } = CHRISTMAS;
  const touch = ['#ffffff', '#fff0e0', '#e8eeff', '#ffe6e2'] as const;
  let row = 0;
  for (let z = box.min.y; z < box.max.y; z += DEEP) {
    row++;
    for (let x = box.min.x + (row % 2) * 8; x < box.max.x; x += WIDE) {
      const [px, pz] = [x + random.range(-2, 2), z + random.range(-3, 3)];
      let near = Infinity;
      let at = 0;
      for (const each of line) {
        const d = Math.hypot(each.x - px, each.z - pz);
        if (d < near) [near, at] = [d, each.s];
      }
      if (at < from) continue;
      const heading = path.heading(at);
      const far = Math.hypot(tree.x - px, tree.z - pz);
      // Fewer and fewer houses towards the edge of the town.
      if (near < CLEAR || far < SQUARE + 24 || near > EDGE * random.range(0.66, 1) || random.next() < 0.1 || holes.some(({ at: hole, r }) => Math.hypot(hole.x - px, hole.z - pz) < r)) continue;
      const i = random.int(0, KINDS.length - 1);
      const k = random.int(0, 1);
      const turn = -heading + random.pick([0, Math.PI / 2, Math.PI, -Math.PI / 2]) + random.range(-0.12, 0.12);
      houses.add(lightHouse(assets, KINDS[i] as House, CHRISTMAS, walls[(i + k * 3) % walls.length] as string, roofs[(i + k) % roofs.length] as string), 0, transform(px, base - 0.6, pz, turn, [1, random.range(0.88, 1.2), 1]), { color: new THREE.Color(random.pick(touch)) });
    }
  }
  houses.build(undefined, false);
  houses.update(0);
  root.add(houses.group);
  return root;
}
