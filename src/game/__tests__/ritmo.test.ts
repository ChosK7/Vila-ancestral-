import { describe, expect, test } from 'bun:test';
import { FIRST_NIGHT_EVENT, INITIAL_STATE } from '../../data/initialData';
import {
  activateNightAcceleration,
  canAccelerateNight,
  GAME_HOURS_PER_SECOND,
  getNightAccelerationCost,
  getStepHoursForElapsed,
  isGameClockPaused,
  isNightHour,
  MAX_ELAPSED_MS_PER_TICK,
  measureTickElapsedMs,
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

  test('tick atrasado compensa pelo tempo real: 1000 ms avança 5x o passo de 200 ms', () => {
    const nominal = processGameTimeTick(state({ gameHour: 12 }), noopDayAdvance, 200);
    const delayed = processGameTimeTick(state({ gameHour: 12 }), noopDayAdvance, 1000);

    expect(getStepHoursForElapsed(1000)).toBeCloseTo(
      getStepHoursForElapsed(200) * 5,
      10
    );
    expect((delayed.gameHour ?? 0) - 12).toBeCloseTo(
      ((nominal.gameHour ?? 0) - 12) * 5,
      10
    );
  });

  test('tempo decorrido tem teto de 1000 ms por tick', () => {
    expect(MAX_ELAPSED_MS_PER_TICK).toBe(1000);
    const capped = processGameTimeTick(state({ gameHour: 12 }), noopDayAdvance, 60_000);
    const oneSecond = processGameTimeTick(state({ gameHour: 12 }), noopDayAdvance, 1000);
    expect(capped.gameHour).toBeCloseTo(oneSecond.gameHour ?? 0, 10);
  });

  test('aceleração noturna multiplica a taxa baseada no tempo real', () => {
    const normal = processGameTimeTick(state({ gameHour: 22 }), noopDayAdvance, 1000);
    const fast = processGameTimeTick(
      state({ gameHour: 22, nightAccelerated: true }),
      noopDayAdvance,
      1000
    );

    expect((fast.gameHour ?? 0) - 22).toBeCloseTo(
      ((normal.gameHour ?? 0) - 22) * NIGHT_ACCELERATION_MULTIPLIER,
      10
    );
    expect(fast.nightAccelerated).toBe(true);
  });

  test('tick grande cruza refeição e virada do dia corretamente', () => {
    const lunch = processGameTimeTick(
      state({
        gameHour: 11.9,
        resources: { ...INITIAL_STATE.resources, food: 10 },
      }),
      noopDayAdvance,
      1000
    );
    expect(lunch.gameHour).toBeGreaterThan(12);
    expect(lunch.resources.food).toBe(9);

    let remainingHour = -1;
    let stateAtWrap: GameState | null = null;
    processGameTimeTick(
      state({ gameHour: 23.95, nightAccelerated: true }),
      (prev, remaining) => {
        stateAtWrap = prev;
        remainingHour = remaining;
        return { ...prev, gameHour: remaining, turn: prev.turn + 1 };
      },
      1000
    );
    expect(stateAtWrap!.nightAccelerated).toBe(true);
    expect(remainingHour).toBeCloseTo(0.35, 10);
  });

  test('ao cruzar o amanhecer, só o trecho até 06:00 roda acelerado', () => {
    const dawn = processGameTimeTick(
      state({
        gameHour: 5.9,
        nightAccelerated: true,
        resources: { ...INITIAL_STATE.resources, food: 10 },
      }),
      noopDayAdvance,
      1000
    );

    // 0,1 h até amanhecer a 3x consome 0,25 s reais; os 0,75 s
    // restantes avançam 0,1 h na velocidade normal: 05:54 -> 06:06.
    expect(dawn.gameHour).toBeCloseTo(6.1, 10);
    expect(dawn.nightAccelerated).toBe(false);
    expect(dawn.resources.food).toBe(9); // café da manhã das 06:00
  });

  test('pausas não acumulam tempo para a retomada', () => {
    const pausedStates = [
      state({ introSeen: false }),
      state({ isGameOver: true }),
      state({ isTimePaused: true }),
      state({ activeEvent: FIRST_NIGHT_EVENT }),
      state({
        lastTurnReport: {
          turn: 2,
          year: 1,
          season: 'Primavera',
          foodProduced: 5,
          foodConsumed: 3,
          woodProduced: 1,
          stoneProduced: 0,
          clayProduced: 0,
          knowledgeProduced: 1,
          completedBuildings: [],
          populationChange: 0,
        },
      }),
      state({ gameWon: true }),
      state({ darknessCinematic: true }),
    ];

    for (const paused of pausedStates) {
      expect(isGameClockPaused(paused)).toBe(true);
      expect(processGameTimeTick(paused, noopDayAdvance, 60_000)).toBe(paused);
    }

    // Modal de decisão/leitura aberto na interface (construir,
    // pesquisas, ajuda, história): pausa externa, mesmo mecanismo.
    const reading = state({ gameHour: 12 });
    expect(isGameClockPaused(reading, true)).toBe(true);
    expect(processGameTimeTick(reading, noopDayAdvance, 60_000, true)).toBe(reading);
    expect(isGameClockPaused(reading, false)).toBe(false);
    expect(
      processGameTimeTick(reading, noopDayAdvance, 200, false).gameHour
    ).toBeGreaterThan(12);

    // O hook renova a referência a cada chamada, mesmo pausado; depois
    // de 10 s de leitura, o próximo tick mede só os 200 ms seguintes.
    let measurement = measureTickElapsedMs(0, 10_000);
    expect(measurement.lastTimestamp).toBe(10_000);
    measurement = measureTickElapsedMs(measurement.lastTimestamp, 10_200);
    expect(measurement.elapsedMs).toBe(200);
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

    // Mesmo um tick atrasado de 1 s, maior que o passo antigo, resolve
    // a primeira noite ao cruzar as 21:30 — com e sem fogueira.
    const delayedWithFire = processGameTimeTick(
      state({ turn: 1, gameHour: 21.4, firstNightResolved: false }),
      noopDayAdvance,
      1000
    );
    expect(delayedWithFire.gameHour).toBeGreaterThan(21.5);
    expect(delayedWithFire.activeEvent?.id).toBe('first_night_eyes');

    const delayedWithoutFire = processGameTimeTick(
      state({
        turn: 1,
        gameHour: 21.4,
        campfireLit: false,
        firstNightResolved: false,
      }),
      noopDayAdvance,
      1000
    );
    expect(delayedWithoutFire.darknessCinematic).toBe(true);
    expect(delayedWithoutFire.firstNightResolved).toBe(true);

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

describe('coleta no modelo de ritmo de 30h (600 dias de jogo)', () => {
  test('rendimento por ciclo é 1 (gesto continua de ~4 s)', () => {
    expect(WORK_GATHER_YIELD).toEqual({ food: 1, wood: 1, stone: 1, clay: 1 });
  });

  test('comida: produção diária + coleta em tempo real cobrem as 3 refeições', () => {
    // 2 aldeões: cada refeição custa 1, são 3 de comida por dia.
    expect(calculateMealFoodCost(2)).toBe(1);
    const dailyMeals = calculateMealFoodCost(2) * 3;
    expect(dailyMeals).toBe(3);

    // Primavera (início): a produção diária do Enki agricultor já
    // passa das 3 refeições, antes da coleta em tempo real.
    const spring = calculateProductionRates(INITIAL_STATE);
    expect(spring.foodProduced).toBeGreaterThan(dailyMeals);

    // Inverno é o pior caso da fazenda: a produção diária aperta,
    // mas somada à coleta em tempo real (~4 ciclos/dia de 1) ainda
    // cobre as refeições dos 2 aldeões.
    const winter = calculateProductionRates({ ...INITIAL_STATE, seasonIndex: 3 });
    const winterTotal = winter.foodProduced + 4 * WORK_GATHER_YIELD.food;
    expect(winterTotal).toBeGreaterThanOrEqual(dailyMeals);
  });
});
