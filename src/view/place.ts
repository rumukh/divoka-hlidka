import * as THREE from 'three';

import { emptyFrame, type FlightPath, type Frame } from '../core/path';

const frame: Frame = emptyFrame();
const basis = new THREE.Matrix4();
const right = new THREE.Vector3();
const up = new THREE.Vector3();
const back = new THREE.Vector3();

/** Places an object in path space, looking at the player (or along the flight). */
export function place(object: THREE.Object3D, path: FlightPath, s: number, x: number, y: number, forward = false): void {
  path.frame(s, frame);
  object.position.set(frame.px + frame.rx * x + frame.ux * y, frame.py + frame.ry * x + frame.uy * y, frame.pz + frame.rz * x + frame.uz * y);
  const k = forward ? -1 : 1;
  basis.makeBasis(right.set(frame.rx * k, frame.ry * k, frame.rz * k), up.set(frame.ux, frame.uy, frame.uz), back.set(-frame.tx * k, -frame.ty * k, -frame.tz * k));
  object.quaternion.setFromRotationMatrix(basis);
}
