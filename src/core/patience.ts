/** Loads something. When the connection fails for a moment, it gets two more chances. */
export async function patiently<T>(load: () => Promise<T>, waits: readonly number[] = [700, 2500]): Promise<T> {
  for (const wait of waits) {
    try {
      return await load();
    } catch {
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
  }
  return load();
}
