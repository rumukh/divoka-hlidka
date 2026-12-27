import type { Task } from '../learn/types';

/**
 * Where the task card lies, shared by the page (which draws it) and the camera (which keeps the
 * actors out from under it).
 */

/** What an explanation covers in the lower left corner: its right and its upper edge in screen coordinates (-1 to 1). */
export interface Cover {
  right: number;
  top: number;
}

/** Pictures and pages get a card on the left side; the action moves to the right. */
export function sideCard(task: Task, aspect: number): boolean {
  return aspect > 1.25 && (!!task.figure || !!task.page) && (task.mechanic === 'pick' || task.mechanic === 'tunnel' || task.mechanic === 'lock');
}

/** How far the picture moves to the right next to a side card, as a part of its width. */
export const sideShift = (task: Task): number => (task.mechanic === 'lock' ? 0.1 : task.page ? 0.16 : 0.145);

/** Lower edge of the card in screen coordinates (1 = top of the picture, -1 = bottom). */
export function cardEdge(task: Task, aspect: number): number {
  if (sideCard(task, aspect)) return 0.74;
  if (task.page) return -0.1;
  if (task.figure) return task.figure.kind === 'paper' ? 0.36 : 0.1;
  if (task.story) return 0.36;
  return task.mechanic === 'chain' ? 0.44 : 0.5;
}
