import { describe, expect, test } from 'bun:test';
import { FIRST_NIGHT_EVENT, INITIAL_STATE } from '../../data/initialData';
import {
  activateNightAcceleration,
  canAccelerateNight,
  GAME_HOURS_PER_SECOND,
  getNightAccelerationCost,
  isNightHour,
  NIGHT_ACCELERATION_MULTIPLIER,
  processGameTimeTick,
  REAL_DAY_DURATION_SECONDS,
  STEP_HOURS_PER_TICK,
} from '../GameClock';
import {
  calculateMealFoodCost,
  calculateProductionRates,
  WORK_GATHER_YIELD,
} from '../ResourceSystem';
import { GameState } from '../../types/game';

function state(overrides: Partial<GameState>): GameState {
  return {
    ...INITIAL_STATE,
    introSeen: true,
    campfireLit: true,
    firstNightResolved: true,
    turn: 2,
    ...overrides,
    resources: { ...INITIAL_STATE.resources, ...(overrides.resources ?? {}) },
  };
}

const noopDayAdvance = (prev: GameState): GameState => prev;

describe('dia de 3 minutos', () => {
  test('1 dia de jogo dura 180 s reais (1 hora de jogo = 7,5 s)', () => {
    expect(REAL_DAY_DURATION_SECONDS).toBe(180);
    expect(GAME_HOURS_PER_SECOND).toBeCloseTo(24 / 180, 10);
    expect(1 / GAME_HOURS_PER_SECOND).toBeCloseTo(7.5, 10);
    // Tick de 200 ms avança 0,026666... hora de jogo.
    expect(STEP_HOURS_PER_TICK).toBeCloseTo(24 / 180 / 5, 10);
  });

  test('o tick normal avança um passo; o acelerado, três', () => {
    const normal = processGameTimeTick(state({ gameHour: 12 }), noopDayAdvance);
    expect(normal.gameHour).toBeCloseTo(12 + STEP_HOURS_PER_TICK, 10);

    const fast = processGameTimeTick(
      state({ gameHour: 22, nightAccelerated: true }),
      noopDayAdvance
    );
    expect(fast.gameHour).toBeCloseTo(
      22 + STEP_HOURS_PER_TICK * NIGHT_ACCELERATION_MULTIPLIER,
      10
    );
    expect(fast.nightAccelerated).toBe(true);
  });
});

describe('acelerar a noite mantendo a fogueira alta', () => {
  test('o custo sobe com o nível da vila: 2 + (nível - 1)', () => {
    expect(getNightAccelerationCost(1)).toBe(2);
    expect(getNightAccelerationCost(2)).toBe(3);
    expect(getNightAccelerationCost(3)).toBe(4);
    expect(getNightAccelerationCost(10)).toBe(11);
  });

  test('a noite acelerável vai das 21:30 às 06:00', () => {
    expect(isNightHour(21.49)).toBe(false);
    expect(isNightHour(21.5)).toBe(true);
    expect(isNightHour(23.99)).toBe(true);
    expect(isNightHour(0)).toBe(true);
    expect(isNightHour(5.99)).toBe(true);
    expect(isNightHour(6)).toBe(false);
    expect(isNightHour(12)).toBe(false);
  });

  test('ativar desconta o custo do nível atual uma única vez', () => {
    const before = state({
      gameHour: 22,
      villageLevel: 3,
      resources: { ...INITIAL_STATE.resources, wood: 10 },
    });
    const after = activateNightAcceleration(before);
    expect(after.resources.wood).toBe(6); // nível 3 custa 4
    expect(after.nightAccelerated).toBe(true);

    // Já acelerado: não cobra de novo.
    expect(activateNightAcceleration(after)).toBe(after);
    expect(canAccelerateNight(after)).toBe(false);
  });

  test('sem madeira suficiente para o nível, não ativa', () => {
    const poor = state({
      gameHour: 22,
      villageLevel: 3,
      resources: { ...INITIAL_STATE.resources, wood: 3 },
    });
    expect(canAccelerateNight(poor)).toBe(false);
    expect(activateNightAcceleration(poor)).toBe(poor);
  });

  test('de dia não ativa, e a flag ligada de dia é limpa sem acelerar', () => {
    const day = state({
      gameHour: 12,
      resources: { ...INITIAL_STATE.resources, wood: 10 },
    });
    expect(canAccelerateNight(day)).toBe(false);
    expect(activateNightAcceleration(day)).toBe(day);

    const stale = state({ gameHour: 12, nightAccelerated: true });
    const next = processGameTimeTick(stale, noopDayAdvance);
    expect(next.gameHour).toBeCloseTo(12 + STEP_HOURS_PER_TICK, 10);
    expect(next.nightAccelerated).toBe(false);
  });

  test('o acelerador termina ao amanhecer e o café da manhã acontece', () => {
    const beforeDawn = state({
      gameHour: 5.99,
      nightAccelerated: true,
      resources: { ...INITIAL_STATE.resources, food: 10 },
    });
    const next = processGameTimeTick(beforeDawn, noopDayAdvance);
    expect(next.gameHour).toBeGreaterThan(6);
    expect(next.nightAccelerated).toBe(false);
    // Cruzou as 06:00: uma refeição para 2 aldeões custa 1 de comida.
    expect(next.resources.food).toBe(9);
  });

  test('atravessa a meia-noite acelerado e continua até amanhecer', () => {
    let seen: GameState | null = null;
    let seenRemaining = -1;
    const beforeMidnight = state({ gameHour: 23.99, nightAccelerated: true });
    processGameTimeTick(beforeMidnight, (prev, remainingHour) => {
      seen = prev;
      seenRemaining = remainingHour;
      return { ...prev, gameHour: remainingHour, turn: prev.turn + 1 };
    });
    expect(seen).not.toBeNull();
    expect(seen!.nightAccelerated).toBe(true);
    expect(seenRemaining).toBeGreaterThan(0);
    expect(seenRemaining).toBeLessThan(6);
  });

  test('não pula a primeira noite: antes das 21:30 não ativa e o tick das 21:30 resolve', () => {
    // 21:29 da noite 1: ainda não é noite acelerável.
    const before = state({
      turn: 1,
      gameHour: 21.49,
      firstNightResolved: false,
      resources: { ...INITIAL_STATE.resources, wood: 10 },
    });
    expect(canAccelerateNight(before)).toBe(false);

    // O tick que entra nas 21:30 dispara o evento dos olhos.
    const resolved = processGameTimeTick(before, noopDayAdvance);
    expect(resolved.activeEvent?.id).toBe('first_night_eyes');
    expect(resolved.firstNightResolved).toBe(true);

    // Com o evento aberto, não acelera por cima dele.
    expect(canAccelerateNight(resolved)).toBe(false);
    expect(
      canAccelerateNight(
        state({
          gameHour: 22,
          activeEvent: FIRST_NIGHT_EVENT,
          resources: { ...INITIAL_STATE.resources, wood: 10 },
        })
      )
    ).toBe(false);

    // Nem durante a cinemática da escuridão, nem sem fogueira acesa.
    expect(
      canAccelerateNight(
        state({
          gameHour: 22,
          darknessCinematic: true,
          resources: { ...INITIAL_STATE.resources, wood: 10 },
        })
      )
    ).toBe(false);
    expect(
      canAccelerateNight(
        state({
          gameHour: 22,
          campfireLit: false,
          resources: { ...INITIAL_STATE.resources, wood: 10 },
        })
      )
    ).toBe(false);
  });
});

describe('coleta contínua reequilibrada para o dia de 3 min', () => {
  test('rendimento por ciclo sobe (gesto continua de ~4 s)', () => {
    expect(WORK_GATHER_YIELD).toEqual({ food: 2, wood: 3, stone: 3, clay: 3 });
  });

  test('comida: produção diária do agricultor cobre as 3 refeições', () => {
    // 2 aldeões: cada refeição custa 1, são 3 de comida por dia.
    expect(calculateMealFoodCost(2)).toBe(1);
    const dailyMeals = calculateMealFoodCost(2) * 3;
    expect(dailyMeals).toBe(3);

    // Primavera (início): Enki agricultor produz bem mais que 3/dia,
    // antes mesmo de contar a coleta em tempo real (+2 por ciclo).
    const spring = calculateProductionRates(INITIAL_STATE);
    expect(spring.foodProduced).toBeGreaterThan(dailyMeals);

    // Inverno é o pior caso da fazenda — ainda cobre as refeições.
    const winter = calculateProductionRates({ ...INITIAL_STATE, seasonIndex: 3 });
    expect(winter.foodProduced).toBeGreaterThanOrEqual(dailyMeals);
  });
});
