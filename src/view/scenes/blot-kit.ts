import type * as THREE from 'three';

import type { Random } from '../../core/rng';
import type { FlightPath } from '../../core/path';
import type { Side } from '../jets';
import type { SceneryContext } from '../scenery';
import type { Splash } from './blot-ink';
import type { Burrow } from './blot-shell';

/** What the rooms of the den need from the scenery that they stand in. */

export interface Putting {
  /** Light model for far away. */
  far?: string;
  color?: THREE.Color;
  variant?: string;
  /** Throws a shadow. */
  cast?: boolean;
  /** Something small: all its parts in one piece, and only seen from near. */
  small?: boolean;
  /** Colour of its cloth, for small things. */
  tint?: string;
}

/** A column of ink for the eye alone. */
export interface Spring {
  s: number;
  x: number;
  radius: number;
  period: number;
  on: number;
  phase: number;
}

export type Live = (t: number, s: number, dt: number) => void;
export type { Side };

/** Something solid that the script puts in the way, by its place on the whole way. */
export interface Placed {
  look: string;
  s: number;
  x: number;
  y: number;
  radius: number;
  /** Jets: where they come from. */
  from: Side;
}

export interface Site {
  readonly assets: SceneryContext['assets'];
  readonly path: FlightPath;
  readonly quality: SceneryContext['quality'];
  readonly rng: Random;
  readonly burrow: Burrow;
  /** Everything of a look between two places. */
  placed(look: string, from: number, to: number): readonly Placed[];
  /** A place in the world: beside the way (to the right) and straight up from it. */
  spot(s: number, x: number, y: number, out?: THREE.Vector3): THREE.Vector3;
  /** The same as a matrix; turn 0 looks back at the player. */
  place(s: number, x: number, y: number, turn?: number, scale?: number | [number, number, number], tiltX?: number, tiltZ?: number): THREE.Matrix4;
  /** One of many copies of a model. */
  put(model: string, s: number, place: THREE.Matrix4, options?: Putting): void;
  /** A thing of its own, drawn while the hero is near: `far` ahead of it and `reach` around it. */
  stand(node: THREE.Object3D, s: number, reach?: number, far?: number, cast?: boolean): void;
  /** Called in every frame while the hero is between the two places. */
  each(from: number, to: number, live: Live): void;
  /** Called at a moment that the script names. */
  on(cue: string, act: () => void): void;
  lamp(position: THREE.Vector3, color: string, radius: number, power: number, flicker?: number, halo?: number): void;
  halo(position: THREE.Vector3, size: number, color: string, power?: number): void;
  shaft(s: number, from: THREE.Vector3, to: THREE.Vector3, color: string, power: number, wide: number): void;
  mist(places: readonly { position: THREE.Vector3; size: number }[], color: string, power: number): void;
  /** Seconds since the beginning, as the shaders count them. */
  now(): number;
  /** A surface of ink along the way, in pieces: `half` its width, `y` its height below the way. */
  flood(from: number, to: number, half: number, y: number): THREE.Object3D[];
  /** A spring of ink beside the way that hurts nobody. */
  geyser(spring: Spring): void;
  /** Drops of ink or wax. */
  splash(splash: Splash): void;
  sound(id: string, options?: { gain?: number; delay?: number; pan?: number; rate?: number }): void;
}

/** A part of the way with everything that belongs to one room. */
export interface Span {
  from: number;
  to: number;
  /** -1 where the night patrol flies the room in a mirror. */
  side: 1 | -1;
}
