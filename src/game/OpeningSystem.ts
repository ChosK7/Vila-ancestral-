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
// Equilíbrio (modelo de ritmo de 30h, aprovado em 2026-12-12):
// 6 madeiras — são 3 pilhas designadas (+2 cada) nos ~116 s reais
// do dia 1 (06:00–21:30). Com 8, a verificação em navegador só
// acendeu na 4ª tentativa (7/8 duas vezes): apertado demais para um
// jogador novo. Com 6, sobra folga sem ficar trivial — e o zero
// inicial se mantém, preservando a abertura "chegam sem nada".
export const CAMPFIRE_WOOD_COST = 6;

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
