import type * as THREE from 'three';

import type { Random } from '../../../core/rng';
import type { Round } from '../../../round/round';
import type { Assets } from '../../assets';
import type { People } from '../people';
import type { Room, Side } from './lodge-rooms';

/** What those who furnish the rooms of the lodge get from the scenery. */
export interface LodgeSite {
  readonly random: Random;
  /** Way positions of a zone, all its stretches together, and the height of its floor at the start. */
  span(zone: string): { from: number; to: number; floor: number };
  /** Real height of what she walks on. */
  ground(s: number): number;
  /** World position at a real height. */
  point(s: number, x: number, y: number): THREE.Vector3;
  /**
   * A new room from one way position to another: half its width, and its height. `seen`: it is drawn while she is between these places.
   * `moonlit`: the moon shines in through the windows, so walls and ceiling throw shadows; otherwise the light comes from the lamps.
   */
  room(from: number, to: number, half: number, top: number, o: { seen: readonly [number, number]; floor?: number; moonlit?: boolean }): Room;
  lamp(at: THREE.Vector3, color: THREE.ColorRepresentation, radius: number, power?: number, flicker?: number, halo?: number): void;
  /** Something with a light of its own, in the space of a wall or of the room. */
  shine(room: Room, mesh: THREE.Mesh, side: Side | undefined, x: number, y: number, z: number): void;
  /** Is called for every picture as long as she is between these places. */
  tick(from: number, to: number, update: (now: number, dt: number, round: Round) => void): void;
  /** Something that moves by itself: it is brought to its place, with -Z along the way, and shown while she is between two places. */
  loose(root: THREE.Object3D, at: readonly [s: number, x: number, y: number], from: number, to: number): void;
  /** Brings it to another place. */
  set(root: THREE.Object3D, s: number, x: number, y: number): void;
  /** Plants a tree outside. */
  grow(model: string, s: number, x: number, size: number, far?: string): void;
  /** Those who wait for a letter, as soon as they are there. */
  people(): People | null;
  readonly assets: Assets;
  /** A named moment of the script, a bell or a lever, and 'left closet' when the letter for somebody in that zone has been handed over. */
  on(name: string, act: (round: Round) => void): void;
  sound(id: string, options?: { gain?: number; delay?: number; pan?: number; rate?: number }): void;
}