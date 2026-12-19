/**
 * OpeningSystem.ts — A abertura da Vila Ancestral (Fase 4).
 *
 * Enki e Inanna chegam a um lugar desconhecido sem nada: sem cabana, sem
 * fogueira, sem recursos. A primeira tarefa do jogador é recolher madeira
 * e acender a fogueira antes que a primeira noite caia.
 *
 * - Os aldeões recolhem pilhas de madeira sozinhos; o clique do jogador
 *   prioriza uma pilha ou manda limpar um arbusto/área.
 * - Com fogo, a noite 1 traz o evento roteirizado "Olhos na Escuridão".
 * - Sem fogo, as trevas se adensam, o ser desconhecido os traga, e o jogo
 *   termina em derrota — não são lobos, é algo que vive no breu.
 */

import { getCelestialTimeInfo } from '../utils/timeCycle';

/** Madeira necessária para acender a primeira fogueira. */
// Equilíbrio (modelo de ritmo de 30h, aprovado em 2026-12-12):
// 6 madeiras. O dia 1 começa às 15:00 e a noite cai às 21:30: são
// ~49 s reais. Recolhendo pilhas sozinhos (+1 cada, em paralelo),
// Enki e Inanna fecham as 6 sem clique do jogador; clicar numa pilha
// prioriza a coleta e rende +2. O zero inicial se mantém,
// preservando a abertura "chegam sem nada".
export const CAMPFIRE_WOOD_COST = 6;

/** A primeira noite acontece no turno (dia) 1. */
export const FIRST_NIGHT_TURN = 1;

export function canLightCampfire(wood: number): boolean {
  return wood >= CAMPFIRE_WOOD_COST;
}

/**
 * Urgência da abertura: enquanto a fogueira estiver apagada e ainda
 * faltar madeira, recolher pilhas é prioridade de sobrevivência —
 * acima de refeição, conversa ociosa e do ofício normal. O sono não
 * é interrompido.
 */
export function needsCampfireWood(state: {
  campfireLit: boolean;
  resources: { wood: number };
}): boolean {
  return !state.campfireLit && state.resources.wood < CAMPFIRE_WOOD_COST;
}

export type FirstNightOutcome = 'eyes-event' | 'darkness-gameover' | null;

export interface FirstNightState {
  turn: number;
  /** Hora do jogo (0–24) no momento da verificação. */
  gameHour: number;
  campfireLit: boolean;
  firstNightResolved?: boolean;
}

/**
 * Resolve a primeira noite, uma única vez, quando o relógio entra na
 * rotina de descanso ("sleep", a partir das 21:30) do dia 1.
 *
 * - 'eyes-event': fogueira acesa — dispara o evento Olhos na Escuridão.
 * - 'darkness-gameover': sem fogueira — derrota pelas trevas.
 * - null: ainda não é a hora, já foi resolvida, ou não é o dia 1.
 */
export function resolveFirstNight(state: FirstNightState): FirstNightOutcome {
  if (state.firstNightResolved) return null;
  if (state.turn !== FIRST_NIGHT_TURN) return null;
  if (getCelestialTimeInfo(state.gameHour).routine !== 'sleep') return null;
  return state.campfireLit ? 'eyes-event' : 'darkness-gameover';
}
