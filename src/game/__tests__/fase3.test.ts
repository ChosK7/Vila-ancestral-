import { describe, expect, test } from 'bun:test';
import { hasSeenHints, markHintsSeen, HINTS_STORAGE_KEY } from '../../utils/hints';

function fakeStorage(): { getItem(k: string): string | null; setItem(k: string, v: string): void; data: Record<string, string> } {
  const store = {
    data: {} as Record<string, string>,
    getItem(k: string) {
      return this.data[k] ?? null;
    },
    setItem(k: string, v: string) {
      this.data[k] = v;
    },
  };
  return store;
}

describe('dicas da cena 3D', () => {
  test('dicas aparecem até serem dispensadas uma vez', () => {
    const storage = fakeStorage();
    expect(hasSeenHints(storage)).toBe(false);
    markHintsSeen(storage);
    expect(hasSeenHints(storage)).toBe(true);
    expect(storage.data[HINTS_STORAGE_KEY]).toBe('1');
  });

  test('sem armazenamento, as dicas não quebram', () => {
    expect(hasSeenHints(null)).toBe(false);
    expect(hasSeenHints(undefined)).toBe(false);
    markHintsSeen(null);
  });
});
