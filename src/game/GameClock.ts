/**
 * GameClock.ts
 *
 * Módulo central de controle do relógio do jogo.
 * REGRA DE RITMO: 1 dia completo do jogo (24 horas) dura exatamente
 * 3 minutos reais (180 segundos); 1 hora de jogo = 7,5 segundos reais.
 */

import React, { useEffect, useRef } from 'react';
import { GameState } from '../types/game';
import { processMealConsumption } from './ResourceSystem';
import { updateVillagerWorkStatus } from './ScheduleSystem';
import { resolveFirstNight } from './OpeningSystem';
import { FIRST_NIGHT_EVENT } from '../data/initialData';
import { addJournalEntry } from './StorySystem';
import { audio } from '../utils/audio';

export const REAL_DAY_DURATION_SECONDS = 180;
export const GAME_HOURS_PER_DAY = 24;
export const TICK_MS = 200;
export const GAME_HOURS_PER_SECOND = GAME_HOURS_PER_DAY / REAL_DAY_DURATION_SECONDS; // 24 / 180 = 0.1333333333
export const STEP_HOURS_PER_TICK = GAME_HOURS_PER_SECOND * (TICK_MS / 1000); // 0.02666666666666667
/**
 * Teto do tempo real contado em um único tick. O timer pode atrasar
 * (celular ocupado, navegador lento ou aba em segundo plano), e esse
 * atraso precisa ser compensado para o dia durar 3 minutos reais —
 * mas voltar de uma aba esquecida não pode fazer o relógio saltar
 * horas de uma vez e encontrar a vila morta.
 */
export const MAX_ELAPSED_MS_PER_TICK = 1000;

/** A noite acelerável vai das 21:30 ao amanhecer, às 06:00. */
export const NIGHT_START_HOUR = 21.5;
export const DAWN_HOUR = 6.0;
/** Manter a fogueira alta: relógio 3x mais rápido até amanhecer. */
export const NIGHT_ACCELERATION_MULTIPLIER = 3;

/**
 * Custo, em madeiras, para acelerar a noite. Começa em 2 no nível 1
 * e sobe 1 madeira por nível da vila: 2 + (nível - 1).
 */
export function getNightAccelerationCost(villageLevel: number): number {
  const level = Math.max(1, Math.floor(villageLevel) || 1);
  return 2 + (level - 1);
}

export function isNightHour(gameHour: number): boolean {
  const h = ((gameHour % GAME_HOURS_PER_DAY) + GAME_HOURS_PER_DAY) % GAME_HOURS_PER_DAY;
  return h >= NIGHT_START_HOUR || h < DAWN_HOUR;
}

/**
 * Pode manter a fogueira alta agora? Só durante a noite, uma vez por
 * noite, com madeira suficiente para o custo do nível atual. Não
 * acelera por cima da cinemática/evento da primeira noite: a resolução
 * das 21:30 sempre acontece antes, no tick que entra na noite.
 */
export function canAccelerateNight(
  state: Pick<
    GameState,
    | 'gameHour'
    | 'resources'
    | 'villageLevel'
    | 'nightAccelerated'
    | 'introSeen'
    | 'isGameOver'
    | 'darknessCinematic'
    | 'activeEvent'
    | 'campfireLit'
  >
): boolean {
  return (
    state.campfireLit &&
    state.introSeen &&
    !state.isGameOver &&
    !state.darknessCinematic &&
    !state.activeEvent &&
    !state.nightAccelerated &&
    isNightHour(state.gameHour ?? DAWN_HOUR) &&
    state.resources.wood >= getNightAccelerationCost(state.villageLevel)
  );
}

/** Desconta o custo do nível e liga o acelerador até o amanhecer. */
export function activateNightAcceleration(prev: GameState): GameState {
  if (!canAccelerateNight(prev)) return prev;
  return {
    ...prev,
    resources: {
      ...prev.resources,
      wood: prev.resources.wood - getNightAccelerationCost(prev.villageLevel),
    },
    nightAccelerated: true,
  };
}

export const DAYS_PER_SEASON = 20;
export const SEASONS_PER_YEAR = 4;
export const DAYS_PER_YEAR = DAYS_PER_SEASON * SEASONS_PER_YEAR;

// Horários fixos de refeições diárias
export const BREAKFAST_HOUR = 6.0; // Café da manhã ao amanhecer (~06:00)
export const LUNCH_HOUR = 12.0;    // Almoço ao meio-dia (~12:00)
export const DINNER_HOUR = 19.5;   // Jantar ao entardecer/noite (~19:30)

export interface AdvanceGameHourResult {
  nextHour: number;
  wrapped: boolean;
  remainingHour: number;
}

/**
 * Retorna o avanço em horas do jogo por cada tick do timer (200ms).
 */
export function getStepHoursPerTick(): number {
  return STEP_HOURS_PER_TICK;
}

/** Limita o tempo real que um tick pode converter em tempo de jogo. */
export function clampElapsedMs(elapsedMs: number): number {
  if (!Number.isFinite(elapsedMs) || elapsedMs <= 0) return 0;
  return Math.min(elapsedMs, MAX_ELAPSED_MS_PER_TICK);
}

export interface TickElapsedMeasurement {
  elapsedMs: number;
  /** Nova referência para o próximo tick, mesmo se este foi pausado. */
  lastTimestamp: number;
}

/**
 * Mede o tempo desde o tick anterior e já devolve a nova referência.
 * O hook atualiza essa referência em toda chamada — inclusive quando o
 * estado está pausado — para leitura/espera não virar um salto depois.
 */
export function measureTickElapsedMs(
  previousTimestamp: number,
  currentTimestamp: number
): TickElapsedMeasurement {
  return {
    elapsedMs: Math.max(0, currentTimestamp - previousTimestamp),
    lastTimestamp: currentTimestamp,
  };
}

/**
 * Converte tempo real decorrido em horas de jogo. Sem aceleração, um
 * tick atrasado de 1000 ms avança exatamente 5x o passo nominal de
 * 200 ms; com a fogueira alta, a taxa é multiplicada por 3.
 */
export function getStepHoursForElapsed(
  elapsedMs: number,
  accelerated = false
): number {
  const multiplier = accelerated ? NIGHT_ACCELERATION_MULTIPLIER : 1;
  return (clampElapsedMs(elapsedMs) / 1000) * GAME_HOURS_PER_SECOND * multiplier;
}

/**
 * Estados em que o relógio não anda. O hook continua atualizando o
 * timestamp durante essas pausas, então retomar não acumula o tempo
 * gasto lendo a intro/evento/relatório ou assistindo à cinemática.
 *
 * `externalPaused` cobre os modais que vivem só na interface (não no
 * GameState): construir, pesquisas, ajuda e história. Com o dia de
 * 3 minutos, ler/decidir num modal não pode custar tempo de jogo.
 */
export function isGameClockPaused(
  state: Pick<
    GameState,
    | 'introSeen'
    | 'isGameOver'
    | 'isTimePaused'
    | 'activeEvent'
    | 'lastTurnReport'
    | 'gameWon'
    | 'darknessCinematic'
  >,
  externalPaused = false
): boolean {
  return Boolean(
    externalPaused ||
      !state.introSeen ||
      state.isGameOver ||
      state.isTimePaused ||
      state.activeEvent ||
      state.lastTurnReport ||
      state.gameWon ||
      state.darknessCinematic
  );
}

/**
 * Avança a hora do jogo respeitando o ciclo de 24 horas.
 *
 * @param currentHour Hora atual do jogo (0.0 a 24.0)
 * @param step Quantidade opcional de horas a avançar (padrão: STEP_HOURS_PER_TICK)
 * @returns Objeto com nextHour, wrapped (se passou de 24h) e remainingHour (sobra após passar de 24h)
 */
export function advanceGameHour(
  currentHour: number,
  step: number = STEP_HOURS_PER_TICK
): AdvanceGameHourResult {
  const calculatedNext = currentHour + step;

  if (calculatedNext >= GAME_HOURS_PER_DAY) {
    const remainingHour = calculatedNext - GAME_HOURS_PER_DAY;
    return {
      nextHour: remainingHour,
      wrapped: true,
      remainingHour,
    };
  }

  return {
    nextHour: calculatedNext,
    wrapped: false,
    remainingHour: 0,
  };
}

/**
 * Verifica se o avanço entre currentHour e nextHour cruzou algum dos horários de refeição.
 */
export function checkMealCrossing(currentHour: number, nextHour: number) {
  const crossedBreakfast = currentHour < BREAKFAST_HOUR && nextHour >= BREAKFAST_HOUR;
  const crossedLunch = currentHour < LUNCH_HOUR && nextHour >= LUNCH_HOUR;
  const crossedDinner = currentHour < DINNER_HOUR && nextHour >= DINNER_HOUR;
  return {
    crossedBreakfast,
    crossedLunch,
    crossedDinner,
    crossedAnyMeal: crossedBreakfast || crossedLunch || crossedDinner,
  };
}

/**
 * Processa um único tick da simulação do tempo no estado do jogo:
 * - Avança as horas via GameClock
 * - Se completar 24h, dispara o callback de avanço automático do dia
 * - Dispara refeições (café, almoço e jantar) se cruzou os horários
 */
export function processGameTimeTick(
  prev: GameState,
  onDayAdvance: (prev: GameState, remainingHour: number) => GameState,
  elapsedMs: number = TICK_MS,
  externalPaused = false
): GameState {
  // Intro, game over, pausa manual, evento/relatório abertos,
  // cinemática e modais de decisão/leitura param o relógio. O hook
  // renova o timestamp mesmo nestes ticks, portanto o tempo de
  // leitura/espera não é acumulado para a retomada (sem salto).
  if (isGameClockPaused(prev, externalPaused)) return prev;

  const currentHour = prev.gameHour ?? 6.0;
  // O acelerador só vale dentro da noite. Se um save antigo (ou uma
  // ativação da noite anterior) trouxer a flag ligada de dia, ela é
  // limpa sem acelerar nada — não acumula para a noite seguinte.
  const accelerated = Boolean(prev.nightAccelerated) && isNightHour(currentHour);

  // O avanço é proporcional ao tempo real decorrido (com teto de 1 s),
  // não um passo fixo por chamada do timer. Se o tick acelerado cruza
  // o amanhecer, só o trecho até as 06:00 roda a 3x; o restante do
  // tempo real já anda na velocidade normal do dia que começa.
  const baseStep = getStepHoursForElapsed(elapsedMs);
  let step = baseStep;
  if (accelerated) {
    const hoursUntilDawn =
      currentHour >= NIGHT_START_HOUR
        ? GAME_HOURS_PER_DAY - currentHour + DAWN_HOUR
        : DAWN_HOUR - currentHour;
    const acceleratedStep = baseStep * NIGHT_ACCELERATION_MULTIPLIER;
    step =
      acceleratedStep <= hoursUntilDawn
        ? acceleratedStep
        : hoursUntilDawn +
          (baseStep - hoursUntilDawn / NIGHT_ACCELERATION_MULTIPLIER);
  }
  const { nextHour, wrapped, remainingHour } = advanceGameHour(currentHour, step);

  // Se completou 24h, dispara o avanço automático de turno/dia
  if (wrapped) {
    return onDayAdvance(prev, remainingHour);
  }

  // Verifica eventos de refeição: café da manhã (06:00), almoço (12:00), jantar (19:30)
  const { crossedAnyMeal } = checkMealCrossing(currentHour, nextHour);

  let updatedFood = prev.resources.food;
  let updatedVillagers = prev.villagers;

  if (crossedAnyMeal) {
    const mealResult = processMealConsumption(prev.resources.food, prev.villagers);
    updatedFood = mealResult.updatedFood;
    updatedVillagers = mealResult.updatedVillagers;

    if (mealResult.hasFood) {
      audio.playHarvest();
    } else {
      audio.playAlert();
    }
  }

  // Atualiza estado de trabalho individual de cada aldeão com base na hora e expediente
  updatedVillagers = updateVillagerWorkStatus(updatedVillagers, nextHour);

  const baseState: GameState = {
    ...prev,
    gameHour: nextHour,
    // Amanheceu (ou a flag estava ligada fora da noite): o acelerador
    // termina aqui e não afeta o dia que começa.
    nightAccelerated: accelerated && isNightHour(nextHour),
    resources: {
      ...prev.resources,
      food: updatedFood,
    },
    villagers: updatedVillagers,
  };

  // Abertura (Fase 4): a primeira noite resolve-se uma única vez, quando o
  // relógio entra no descanso do dia 1 (21:30). Saves antigos não têm o
  // campo campfireLit — neles a fogueira já existia, então conta como acesa.
  const firstNight = resolveFirstNight({
    turn: prev.turn,
    gameHour: nextHour,
    campfireLit: prev.campfireLit ?? true,
    firstNightResolved: prev.firstNightResolved,
  });

  if (firstNight === 'darkness-gameover') {
    // A derrota não é instantânea: começa a cinemática da escuridão
    // (o breu cobre a vila e olhos vermelhos brilham) e só depois dela
    // o jogo marca o game over. O relógio fica pausado durante a cena,
    // e a primeira noite já está resolvida e não dispara de novo.
    return {
      ...baseState,
      darknessCinematic: true,
      firstNightResolved: true,
      journal: addJournalEntry(
        baseState,
        '🌑 Sem o fogo, a escuridão se adensou e se aproximou. Não foram lobos — algo desconhecido se moveu dentro do breu e tragou Enki e Inanna.'
      ),
    };
  }

  if (firstNight === 'eyes-event') {
    return {
      ...baseState,
      activeEvent: FIRST_NIGHT_EVENT,
      firstNightResolved: true,
      journal: addJournalEntry(
        baseState,
        '👁️ Na primeira noite, olhos brilharam na escuridão além do fogo. A chama os manteve afastados.'
      ),
    };
  }

  return baseState;
}

/**
 * Alterna a pausa do tempo do jogo.
 */
export function toggleTimePause(prev: GameState): GameState {
  return {
    ...prev,
    isTimePaused: !prev.isTimePaused,
  };
}

/**
 * Hook centralizado que executa o ciclo de tempo contínuo do jogo.
 * Conecta o timer do GameClock ao estado do React sem poluir o componente principal.
 */
export function useGameClock(
  setGameState: React.Dispatch<React.SetStateAction<GameState>>,
  onDayAdvance: (prev: GameState, remainingHour: number) => GameState,
  externalPaused = false
): void {
  // O callback de avanço de dia muda quando as taxas de produção mudam.
  // Guardá-lo numa ref evita desmontar e recriar o intervalo a cada
  // render — recriar o timer também atrasaria o próximo tick. O mesmo
  // vale para a pausa externa (modal aberto): ref, sem recriar timer.
  const onDayAdvanceRef = useRef(onDayAdvance);
  useEffect(() => {
    onDayAdvanceRef.current = onDayAdvance;
  }, [onDayAdvance]);
  const externalPausedRef = useRef(externalPaused);
  useEffect(() => {
    externalPausedRef.current = externalPaused;
  }, [externalPaused]);

  useEffect(() => {
    let lastTimestamp = performance.now();
    const timer = setInterval(() => {
      const measurement = measureTickElapsedMs(lastTimestamp, performance.now());
      // Renova a referência antes de processar, inclusive se o estado
      // estiver pausado: assim pausas não acumulam tempo para depois.
      // Se o próprio timer atrasou, o decorrido compensa o atraso (com
      // o teto aplicado dentro de processGameTimeTick).
      lastTimestamp = measurement.lastTimestamp;
      setGameState((prev) =>
        processGameTimeTick(
          prev,
          (state, remainingHour) => onDayAdvanceRef.current(state, remainingHour),
          measurement.elapsedMs,
          externalPausedRef.current
        )
      );
    }, TICK_MS);

    return () => clearInterval(timer);
  }, [setGameState]);
}
