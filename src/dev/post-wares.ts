import * as THREE from 'three';

import { COLLEAGUE_LOOKS, DEFAULT_POST_LOOK, POST_LOOKS, type PostLook } from '../round/looks';
import type { ColleagueId } from '../round/crew';
import { G } from '../view/globals';
import { BUILDS } from '../view/round/squirrel-builds';
import { gearOf } from '../view/round/squirrel-clothes';
import { Squirrel, STANDING } from '../view/round/squirrel';
import type { Stage } from '../view/stage';

/**
 * Development only: photographs of everything in the wardrobe of world 2, taken from the models of the game. `tools/post-wares.mjs` opens
 * this page and writes them to `public/img`. Every thing is seen in front of black and in front of white; what differs is transparent.
 */

const SIZE = 192;

/** Pieces that a thing is made of, besides the one with its name. */
const MORE: Readonly<Record<string, readonly string[]>> = { scarf: ['post_neck_scarf_end_1', 'post_neck_scarf_end_2'], stripes: ['post_neck_stripes_end_1', 'post_neck_stripes_end_2'] };

/** From where it looks best: turned to the side and seen from above, in degrees. */
const VIEW: Readonly<Record<string, readonly [turn: number, down: number]>> = { hat: [24, 10], bag: [20, 8], neck: [14, 14] };

export interface Ware {
  /** Name of the picture. */
  file: string;
  slot: string;
  id: string;
  who: ColleagueId;
}

export const WARES: readonly Ware[] = [
  ...POST_LOOKS.filter(({ slot }) => slot !== 'trail').map(({ slot, id }): Ware => ({ file: `post-${slot}-${id}`, slot, id, who: 'vlocka' })),
  ...(['assapan', 'zrzka', 'vakoveverka', 'poletucha'] as const).map((who): Ware => ({ file: `post-fur-${COLLEAGUE_LOOKS[who].fur}`, slot: 'fur', id: COLLEAGUE_LOOKS[who].fur, who })),
];

function light(): void {
  G.uMoonDir.value.set(0.5, 0.62, 0.72).normalize();
  G.uMoonColor.value.setRGB(1.55, 1.4, 1.2);
  G.uAmbientTop.value.setRGB(0.62, 0.68, 0.86);
  G.uAmbientBottom.value.setRGB(0.5, 0.4, 0.34);
  G.uHaze.value.set(0, 0, -100, 1);
  G.uSparkPower.value = 0;
  G.uShadowOn.value = 0;
  G.uSnow.value = 0;
  for (const color of G.uLampColor.value) color.setRGB(0, 0, 0);
}

/** One thing, ready to be photographed, and how to put it away again. */
function build(stage: Stage, { slot, id, who }: Ware): { root: THREE.Object3D; free(): void } {
  const model = stage.assets.scene('squirrel');
  if (slot !== 'fur') {
    const root = new THREE.Group();
    for (const name of [`post_${slot}_${id}`, ...(MORE[id] ?? [])]) root.add(gearOf(model, name));
    return { root, free: () => undefined };
  }
  const look: PostLook = { ...DEFAULT_POST_LOOK, fur: id, hat: null, bag: null, neck: null };
  const hero = new Squirrel(model, { look, who, shells: 40 });
  for (let i = 0; i < 40; i++) hero.update(1 / 60, { ...STANDING, calm: 1, gaze: new THREE.Vector3(-0.3, 1, 4) });
  return { root: hero.root, free: () => hero.dispose() };
}

function frame(camera: THREE.PerspectiveCamera, root: THREE.Object3D, { slot, who }: Ware): void {
  const box = new THREE.Box3().setFromObject(root);
  const middle = box.getCenter(new THREE.Vector3());
  const [turn, down] = VIEW[slot] ?? [16, 4];
  let reach = box.getSize(new THREE.Vector3()).length() * 0.5;
  if (slot === 'fur') {
    // Only her head.
    const { size } = BUILDS[who];
    middle.set(0, 0.95 * size, 0.05);
    reach = 0.5 * size;
  }
  camera.fov = 18;
  camera.aspect = 1;
  const far = (reach * (slot === 'fur' ? 1 : 0.9)) / Math.tan(THREE.MathUtils.degToRad(9));
  const a = THREE.MathUtils.degToRad(turn);
  const b = THREE.MathUtils.degToRad(down);
  camera.position.set(Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)).multiplyScalar(far).add(middle);
  camera.up.set(0, 1, 0);
  camera.lookAt(middle);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
}

/** The picture as a data address. */
export function photograph(stage: Stage, ware: Ware): string {
  const { renderer, post, camera } = stage;
  const canvas = renderer.domElement;
  const scene = new THREE.Scene();
  const { root, free } = build(stage, ware);
  scene.add(root);
  scene.updateMatrixWorld(true);
  light();
  frame(camera, root, ware);
  Object.assign(post.settings, { bloom: 0, rays: 0, speed: 0, dof: 0, vignette: 0, flash: 0, fade: 0, exposure: 0.92, saturation: 1.16, contrast: 1.06 });
  post.settings.lift.setRGB(0, 0, 0);
  const shot = (white: boolean): Uint8ClampedArray => {
    scene.background = new THREE.Color(white ? 4 : 0, white ? 4 : 0, white ? 4 : 0);
    post.render(scene, camera);
    const page = new OffscreenCanvas(canvas.width, canvas.height).getContext('2d', { willReadFrequently: true }) as OffscreenCanvasRenderingContext2D;
    page.drawImage(canvas, 0, 0);
    return page.getImageData(0, 0, canvas.width, canvas.height).data;
  };
  const black = shot(false);
  const white = shot(true);
  const full = [white[0] ?? 255, white[1] ?? 255, white[2] ?? 255] as const;
  const out = new ImageData(canvas.width, canvas.height);
  for (let i = 0; i < black.length; i += 4) {
    let through = 0;
    for (let c = 0; c < 3; c++) through += ((white[i + c] as number) - (black[i + c] as number)) / (full[c] as number) / 3;
    const alpha = Math.min(1, Math.max(0, 1 - through));
    for (let c = 0; c < 3; c++) out.data[i + c] = alpha > 0.004 ? (black[i + c] as number) / alpha : 0;
    out.data[i + 3] = alpha * 255;
  }
  const large = document.createElement('canvas');
  large.width = canvas.width;
  large.height = canvas.height;
  large.getContext('2d')?.putImageData(out, 0, 0);
  const small = document.createElement('canvas');
  small.width = small.height = SIZE;
  const pen = small.getContext('2d') as CanvasRenderingContext2D;
  pen.imageSmoothingQuality = 'high';
  const [x, y, size] = ware.slot === 'fur' ? [0, 0, canvas.width] : around(out);
  pen.drawImage(large, x, y, size, size, 0, 0, SIZE, SIZE);
  free();
  return small.toDataURL('image/webp', 0.8);
}

/** The smallest square around everything that can be seen, with a little air. */
function around({ data, width, height }: ImageData): [x: number, y: number, size: number] {
  let [left, right, top, bottom] = [width, 0, height, 0];
  for (let i = 3, k = 0; i < data.length; i += 4, k++) {
    if ((data[i] as number) < 30) continue;
    const x = k % width;
    const y = Math.floor(k / width);
    [left, right, top, bottom] = [Math.min(left, x), Math.max(right, x), Math.min(top, y), Math.max(bottom, y)];
  }
  const size = Math.max(right - left, bottom - top) * 1.06;
  return [(left + right - size) / 2, (top + bottom - size) / 2, size];
}
