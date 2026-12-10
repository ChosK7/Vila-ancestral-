import { describe, expect, test } from 'bun:test';
import { hasSeenHints, markHintsSeen, HINTS_STORAGE_KEY } from '../../utils/hints';
import { INITIAL_STATE } from '../../data/initialData';
import { findPlacementBlocker, DEFAULT_FACILITY_CONFIGS } from '../../three/ThreeVillageScene';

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

describe('nome da vila', () => {
  test('novo jogo começa com o nome destravado (uma alteração permitida)', () => {
    expect(INITIAL_STATE.playerNameLocked).toBe(false);
    expect(INITIAL_STATE.playerName).toBe('Líder da Vila');
  });
});

describe('regra de posicionamento (mover instalações)', () => {
  const positions = {
    campfire: { x: 0, z: -0.8 },
    wheat: { x: -6.5, z: 4.0 },
    shelter_1: { x: -2.8, z: -1.8 },
    shelter_2: { x: -2.8, z: 1.8 },
    longhouse: { x: 0, z: -1.0 },
  };
  const placed = ['campfire', 'wheat', 'shelter_1', 'shelter_2', 'longhouse'];

  test('toda instalação tem um raio de ocupação', () => {
    for (const [id, cfg] of Object.entries(DEFAULT_FACILITY_CONFIGS)) {
      expect(cfg.radius, id).toBeGreaterThan(0);
    }
  });

  test('não deixa colocar a moradia em cima da fogueira', () => {
    expect(findPlacementBlocker(0.5, -0.5, 'shelter_1', positions, placed)).toBe('campfire');
  });

  test('não deixa colocar o trigo em cima da casa longa', () => {
    expect(findPlacementBlocker(4, -1, 'wheat', positions, placed)).toBe('longhouse');
  });

  test('local livre passa', () => {
    expect(findPlacementBlocker(10, 10, 'shelter_1', positions, placed)).toBeNull();
  });

  test('a própria posição atual não bloqueia', () => {
    expect(findPlacementBlocker(-2.8, 1.8, 'shelter_2', positions, placed)).toBeNull();
  });

  test('construção ainda não erguida não bloqueia', () => {
    const ghostPositions = { ...positions, ziggurat: { x: 0, z: -14 } };
    expect(findPlacementBlocker(0, -13, 'shelter_1', ghostPositions, placed)).toBeNull();
  });
});
