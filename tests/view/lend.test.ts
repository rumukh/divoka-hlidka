import { describe, expect, it } from 'vitest';

import { lend } from '../../src/view/actors';

describe('bodies of the answers', () => {
  const gates = ['a', 'b', 'c', 'd'];

  it('are different for every answer, even while those of the last task are still leaving', () => {
    const three = lend(gates, new Set(['b', 'a']), () => true).slice(0, 3);
    expect(three, 'the free ones first, then the one that has been leaving for longest').toEqual(['c', 'd', 'b']);
  });

  it('are free again as soon as nobody sees them', () => {
    expect(lend(gates, new Set(['b', 'a']), (gate) => gate !== 'a')).toEqual(['a', 'c', 'd', 'b']);
  });
});