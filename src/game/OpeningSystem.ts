/**
 * OpeningSystem.ts — A abertura da Vila Ancestral (Fase 4).
 *
 * Enki e Inanna chegam a um lugar desconhecido sem nada: sem cabana, sem
 * fogueira, sem recursos. A primeira tarefa do jogador é recolher madeira
 * e acender a fogueira antes que a primeira noite caia.
 *
 * - Com fogo, a noite 1 traz o evento roteirizado "Olhos na Escuridão".
 * - Sem fogo, as trevas se adensam, o ser desconhecido os traga, e o jogo
 *   termina em derrota — não são lobos, é algo que vive no breu.
 */

import { getCelestialTimeInfo } from '../utils/timeCycle';

/** Madeira necessária para acender a primeira fogueira. */
// Equilíbrio (Fase 4): 8 madeiras — 5 era pouco e a fogueira saía
// fácil demais. Com 8, o jogador precisa de 4 pilhas (ou pilhas +
// arbustos), um esforço real na tarde do dia 1, mas ainda factível
// antes das 21:30. Limitado, não escasso: há 6 pilhas no mapa.
export const CAMPFIRE_WOOD_COST = 8;

/** A primeira noite acontece no turno (dia) 1. */
export const FIRST_NIGHT_TURN = 1;

export function canLightCampfire(wood: number): boolean {
  return wood >= CAMPFIRE_WOOD_COST;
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
