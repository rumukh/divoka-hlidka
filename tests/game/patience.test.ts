import { describe, expect, it } from 'vitest';

import { patiently } from '../../src/core/patience';

describe('loading with patience', () => {
  const failing = (times: number): { calls: number; load: () => Promise<string> } => {
    const source = {
      calls: 0,
      load: async (): Promise<string> => {
        source.calls++;
        if (source.calls <= times) throw new Error(`failure ${source.calls}`);
        return 'here';
      },
    };
    return source;
  };

  it('survives a connection that drops twice', async () => {
    const source = failing(2);
    await expect(patiently(source.load, [1, 1])).resolves.toBe('here');
    expect(source.calls).toBe(3);
  });

  it('gives up in the end and says why', async () => {
    const source = failing(9);
    await expect(patiently(source.load, [1, 1])).rejects.toThrow('failure 3');
  });
});
