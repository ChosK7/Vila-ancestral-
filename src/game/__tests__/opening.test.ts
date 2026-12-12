import { describe, expect, test } from 'bun:test';
import { FIRST_NIGHT_EVENT, INITIAL_STATE } from '../../data/initialData';
import { CAMPFIRE_WOOD_COST, canLightCampfire, resolveFirstNight } from '../OpeningSystem';
import { processGameTimeTick } from '../GameClock';
import { isFarmEstablished } from '../../three/ThreeVillageScene';
import { GameState } from '../../types/game';

function dayOneState(overrides: Partial<GameState>): GameState {
  return { ...INITIAL_STATE, ...overrides };
}

describe('acender a primeira fogueira', () => {
  test('custa 6 madeiras', () => {
    expect(CAMPFIRE_WOOD_COST).toBe(6);
    expect(canLightCampfire(6)).toBe(true);
    expect(canLightCampfire(5)).toBe(false);
    expect(canLightCampfire(0)).toBe(false);
  });

  test('o estado inicial começa sem fogueira, sem madeira e sem cabana', () => {
    expect(INITIAL_STATE.campfireLit).toBe(false);
    expect(INITIAL_STATE.resources.wood).toBe(0);
    expect(INITIAL_STATE.resources.stone).toBe(0);
    expect(INITIAL_STATE.buildings.hut?.count).toBe(0);
    expect(INITIAL_STATE.resources.food).toBeGreaterThan(0);
  });
});

describe('resolução da primeira noite', () => {
  test('antes das 21:30 nada acontece', () => {
    expect(resolveFirstNight({ turn: 1, gameHour: 20, campfireLit: true })).toBe(null);
    expect(resolveFirstNight({ turn: 1, gameHour: 20, campfireLit: false })).toBe(null);
  });

  test('às 21:30 do dia 1 com fogo, dispara o evento dos olhos', () => {
    expect(resolveFirstNight({ turn: 1, gameHour: 21.5, campfireLit: true })).toBe('eyes-event');
  });

  test('às 21:30 do dia 1 sem fogo, é derrota pelas trevas', () => {
    expect(resolveFirstNight({ turn: 1, gameHour: 21.5, campfireLit: false })).toBe(
      'darkness-gameover'
    );
  });

  test('depois de resolvida, não dispara de novo', () => {
    expect(
      resolveFirstNight({ turn: 1, gameHour: 22, campfireLit: true, firstNightResolved: true })
    ).toBe(null);
  });

  test('no dia 2 já não vale', () => {
    expect(resolveFirstNight({ turn: 2, gameHour: 22, campfireLit: false })).toBe(null);
  });
});

describe('evento Olhos na Escuridão', () => {
  test('tem duas opções com efeitos válidos', () => {
    expect(FIRST_NIGHT_EVENT.id).toBe('first_night_eyes');
    expect(FIRST_NIGHT_EVENT.imageTheme).toBe('darkness');
    expect(FIRST_NIGHT_EVENT.options).toHaveLength(2);
    const state = dayOneState({});
    const morale = FIRST_NIGHT_EVENT.options[0].action(state);
    expect(morale.villagers?.[0].morale).toBeGreaterThan(state.villagers[0].morale);
    const knowledge = FIRST_NIGHT_EVENT.options[1].action(state);
    expect(knowledge.resources?.knowledge).toBe(state.resources.knowledge + 10);
  });
});

describe('tick do relógio na noite 1', () => {
  const noopDayAdvance = (prev: GameState): GameState => prev;

  test('sem fogueira às 21:30, começa a cinemática da escuridão (o game over só vem depois dela)', () => {
    const next = processGameTimeTick(
      dayOneState({ gameHour: 21.499, campfireLit: false, introSeen: true }),
      noopDayAdvance
    );
    expect(next.darknessCinematic).toBe(true);
    expect(next.isGameOver).toBe(false);
    expect(next.gameOverReason).toBeUndefined();
    expect(next.firstNightResolved).toBe(true);
  });

  test('com fogueira às 21:30, abre o evento e o jogo continua', () => {
    const next = processGameTimeTick(
      dayOneState({ gameHour: 21.499, campfireLit: true, introSeen: true }),
      noopDayAdvance
    );
    expect(next.isGameOver).toBe(false);
    expect(next.activeEvent?.id).toBe('first_night_eyes');
    expect(next.firstNightResolved).toBe(true);
  });

  test('save antigo sem o campo campfireLit conta como fogueira acesa', () => {
    const next = processGameTimeTick(
      dayOneState({ gameHour: 21.499, campfireLit: undefined as unknown as boolean, introSeen: true }),
      noopDayAdvance
    );
    expect(next.isGameOver).toBe(false);
    expect(next.activeEvent?.id).toBe('first_night_eyes');
  });
});

describe('início da manhã e introdução', () => {
  test('o jogo começa às 06:00, com o dia pela frente', () => {
    // Dia de 3 min: das 06:00 às 21:30 são ~116 s reais para juntar
    // as 6 madeiras da fogueira. Às 15:30 seriam só ~45 s.
    expect(INITIAL_STATE.gameHour).toBe(6.0);
    expect(INITIAL_STATE.resources.wood).toBe(0);
    expect(INITIAL_STATE.nightAccelerated).toBe(false);
  });

  test('o relógio fica parado enquanto a introdução está aberta', () => {
    const noopDayAdvance = (prev: GameState): GameState => prev;
    const state = dayOneState({ gameHour: 6.0, introSeen: false });
    const next = processGameTimeTick(state, noopDayAdvance);
    expect(next).toBe(state);
    expect(next.gameHour).toBe(6.0);
  });

  test('depois de fechar a introdução, o relógio anda', () => {
    const noopDayAdvance = (prev: GameState): GameState => prev;
    const next = processGameTimeTick(
      dayOneState({ gameHour: 6.0, introSeen: true }),
      noopDayAdvance
    );
    expect(next.gameHour).toBeGreaterThan(6.0);
  });
});

describe('cinemática da escuridão', () => {
  test('o estado inicial não está na cinemática', () => {
    expect(INITIAL_STATE.darknessCinematic).toBe(false);
    expect(INITIAL_STATE.isGameOver).toBe(false);
  });
});

describe('a fazenda só existe depois da primeira moradia', () => {
  test('sem cabana nem casa de pedra, não há fazenda', () => {
    expect(isFarmEstablished(INITIAL_STATE.buildings)).toBe(false);
  });

  test('com a primeira cabana, a fazenda aparece', () => {
    const buildings = {
      ...INITIAL_STATE.buildings,
      hut: { ...INITIAL_STATE.buildings.hut, count: 1 },
    };
    expect(isFarmEstablished(buildings)).toBe(true);
  });

  test('uma casa de pedra também conta como moradia', () => {
    const buildings = {
      ...INITIAL_STATE.buildings,
      stone_dwelling: { ...INITIAL_STATE.buildings.stone_dwelling, count: 1 },
    };
    expect(isFarmEstablished(buildings)).toBe(true);
  });
});
