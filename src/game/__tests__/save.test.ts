import { describe, expect, test } from 'bun:test';
import { FIRST_NIGHT_EVENT, INITIAL_STATE } from '../../data/initialData';
import {
  clearSavedGame,
  inspectSavedGame,
  FACILITY_POSITIONS_STORAGE_KEY,
  GAME_SAVE_STORAGE_KEY,
  loadFacilityPositions,
  loadGameState,
  parseFacilityPositionsSave,
  parseGameStateSave,
  SAVE_SCHEMA_VERSION,
  saveFacilityPositions,
  saveGameState,
  SaveStorage,
  serializeFacilityPositions,
  serializeGameState,
} from '../SaveSystem';

function fakeStorage(initial: Record<string, string> = {}) {
  const data = { ...initial };
  const storage: SaveStorage = {
    getItem: (key) => data[key] ?? null,
    setItem: (key, value) => {
      data[key] = value;
    },
    removeItem: (key) => {
      delete data[key];
    },
  };
  return { data, storage };
}

describe('save versionado do jogo', () => {
  test('grava envelope com schemaVersion e lê de volta', () => {
    const state = {
      ...INITIAL_STATE,
      turn: 12,
      resources: { ...INITIAL_STATE.resources, wood: 9 },
    };
    const raw = serializeGameState(state);
    const envelope = JSON.parse(raw);

    expect(envelope.schemaVersion).toBe(SAVE_SCHEMA_VERSION);
    expect(envelope.state.turn).toBe(12);

    const loaded = parseGameStateSave(raw);
    expect(loaded.turn).toBe(12);
    expect(loaded.resources.wood).toBe(9);
    expect(loaded.villagers.map((v) => v.name)).toEqual(['Enki', 'Inanna']);
  });

  test('migra save antigo cru e aplica as migrações da abertura/setores', () => {
    const legacy = {
      ...INITIAL_STATE,
      turn: 40,
      resources: { ...INITIAL_STATE.resources, food: 33 },
    } as Record<string, unknown>;
    delete legacy.campfireLit;
    delete legacy.firstNightResolved;
    delete legacy.quarryDiscovered;
    delete legacy.clayDiscovered;

    const loaded = parseGameStateSave(JSON.stringify(legacy));

    expect(loaded.turn).toBe(40);
    expect(loaded.resources.food).toBe(33);
    expect(loaded.campfireLit).toBe(true);
    expect(loaded.firstNightResolved).toBe(true);
    expect(loaded.quarryDiscovered).toBe(true);
    expect(loaded.clayDiscovered).toBe(true);
  });

  test('save antigo com isTimePaused true não trava o relógio', () => {
    const loaded = parseGameStateSave(
      JSON.stringify({ ...INITIAL_STATE, isTimePaused: true })
    );
    expect(loaded.isTimePaused).toBe(false);
  });

  test('save corrompido volta ao início limpo', () => {
    for (const raw of ['{quebrado', 'null', '42', '"texto"', '{}']) {
      const loaded = parseGameStateSave(raw);
      expect(loaded.turn).toBe(INITIAL_STATE.turn);
      expect(loaded.gameHour).toBe(INITIAL_STATE.gameHour);
      expect(loaded.villagers).toHaveLength(2);
    }
  });

  test('versão desconhecida volta ao início limpo', () => {
    const loaded = parseGameStateSave(
      JSON.stringify({
        schemaVersion: SAVE_SCHEMA_VERSION + 1,
        state: { ...INITIAL_STATE, turn: 99 },
      })
    );
    expect(loaded.turn).toBe(INITIAL_STATE.turn);
  });

  test('campos inválidos são saneados sem perder o restante do save', () => {
    const loaded = parseGameStateSave(
      JSON.stringify({
        schemaVersion: SAVE_SCHEMA_VERSION,
        state: {
          ...INITIAL_STATE,
          turn: 7,
          gameHour: 'meia-noite',
          resources: { food: 20, wood: 'muita' },
          villagers: [
            INITIAL_STATE.villagers[0],
            { id: 123, name: null },
            'não é aldeão',
          ],
          unlockedJobs: ['farmer', 'astronauta'],
          journal: 'não é lista',
        },
      })
    );

    expect(loaded.turn).toBe(7);
    expect(loaded.gameHour).toBe(INITIAL_STATE.gameHour);
    expect(loaded.resources.food).toBe(20);
    expect(loaded.resources.wood).toBe(INITIAL_STATE.resources.wood);
    expect(loaded.villagers.map((v) => v.name)).toEqual(['Enki']);
    expect(loaded.unlockedJobs).toEqual(['farmer']);
    expect(loaded.journal).toEqual(INITIAL_STATE.journal);
  });

  test('evento ativo é restaurado pelo id canônico', () => {
    const loaded = parseGameStateSave(
      JSON.stringify({
        ...INITIAL_STATE,
        activeEvent: { id: FIRST_NIGHT_EVENT.id, title: 'cópia serializada' },
      })
    );
    expect(loaded.activeEvent).toBe(FIRST_NIGHT_EVENT);
    expect(typeof loaded.activeEvent?.options[0].action).toBe('function');

    const unknown = parseGameStateSave(
      JSON.stringify({
        ...INITIAL_STATE,
        activeEvent: { id: 'evento-que-nao-existe' },
      })
    );
    expect(unknown.activeEvent).toBeNull();
  });

  test('load/save/clear usam as chaves existentes', () => {
    const { data, storage } = fakeStorage();
    saveGameState({ ...INITIAL_STATE, turn: 3 }, storage);
    expect(data[GAME_SAVE_STORAGE_KEY]).toContain('schemaVersion');
    expect(loadGameState(storage).turn).toBe(3);

    data[FACILITY_POSITIONS_STORAGE_KEY] = '{}';
    clearSavedGame(storage);
    expect(data[GAME_SAVE_STORAGE_KEY]).toBeUndefined();
    expect(data[FACILITY_POSITIONS_STORAGE_KEY]).toBeUndefined();
  });
});

describe('resumo do save para a tela de título', () => {
  test('sem save, o menu não oferece Continuar', () => {
    const { storage } = fakeStorage();
    expect(inspectSavedGame(storage)).toBeNull();
  });

  test('save válido vira resumo com dia, estação e aldeões', () => {
    const { storage } = fakeStorage();
    saveGameState(
      { ...INITIAL_STATE, turn: 23, year: 2, seasonIndex: 3, dayOfSeason: 4 },
      storage
    );
    const summary = inspectSavedGame(storage);
    expect(summary?.turn).toBe(23);
    expect(summary?.year).toBe(2);
    expect(summary?.seasonIndex).toBe(3);
    expect(summary?.dayOfSeason).toBe(4);
    expect(summary?.villagersCount).toBe(2);
    expect(summary?.playerName).toBe(INITIAL_STATE.playerName);
  });

  test('save antigo cru também aparece no menu', () => {
    const { storage } = fakeStorage({
      [GAME_SAVE_STORAGE_KEY]: JSON.stringify({ ...INITIAL_STATE, turn: 9 }),
    });
    expect(inspectSavedGame(storage)?.turn).toBe(9);
  });

  test('save corrompido ou de versão futura não oferece Continuar', () => {
    const corrupt = fakeStorage({ [GAME_SAVE_STORAGE_KEY]: '{quebrado' });
    expect(inspectSavedGame(corrupt.storage)).toBeNull();

    const future = fakeStorage({
      [GAME_SAVE_STORAGE_KEY]: JSON.stringify({
        schemaVersion: SAVE_SCHEMA_VERSION + 1,
        state: { ...INITIAL_STATE, turn: 99 },
      }),
    });
    expect(inspectSavedGame(future.storage)).toBeNull();
  });
});

describe('posições das instalações versionadas', () => {
  const defaults = {
    campfire: { x: 0, z: -0.8 },
    wheat: { x: -6.5, z: 4 },
  };

  test('grava envelope e lê de volta', () => {
    const positions = {
      campfire: { x: 1, z: 2 },
      wheat: { x: -6.5, z: 4 },
    };
    const raw = serializeFacilityPositions(positions);
    expect(JSON.parse(raw).schemaVersion).toBe(SAVE_SCHEMA_VERSION);
    expect(parseFacilityPositionsSave(raw, defaults)).toEqual(positions);
  });

  test('migra registro antigo e completa posições ausentes', () => {
    const loaded = parseFacilityPositionsSave(
      JSON.stringify({ campfire: { x: 3, z: -2 } }),
      defaults
    );
    expect(loaded.campfire).toEqual({ x: 3, z: -2 });
    expect(loaded.wheat).toEqual(defaults.wheat);
  });

  test('corrompido, versão desconhecida e coordenadas inválidas caem no padrão', () => {
    expect(parseFacilityPositionsSave('{quebrado', defaults)).toEqual(defaults);
    expect(
      parseFacilityPositionsSave(
        JSON.stringify({
          schemaVersion: SAVE_SCHEMA_VERSION + 1,
          positions: { campfire: { x: 9, z: 9 } },
        }),
        defaults
      )
    ).toEqual(defaults);
    expect(
      parseFacilityPositionsSave(
        JSON.stringify({ campfire: { x: 'longe', z: 2 } }),
        defaults
      )
    ).toEqual(defaults);
  });

  test('load/save usam a chave existente', () => {
    const { data, storage } = fakeStorage();
    saveFacilityPositions({ campfire: { x: 2, z: 2 } }, storage);
    expect(data[FACILITY_POSITIONS_STORAGE_KEY]).toContain('schemaVersion');
    expect(loadFacilityPositions(defaults, storage).campfire).toEqual({
      x: 2,
      z: 2,
    });
  });
});
