/**
 * SectorSystem.ts — Descoberta dos setores de recursos (Fase 4).
 *
 * O mapa começa selvagem: só mato, relva e arbustos. A pedreira e a argila
 * não estão à vista no início — são descobertas conforme a vila cresce:
 *
 * - Pedreira: revelada quando a vila chega ao nível 2. Desbloqueia o
 *   ofício de Pedreiro.
 * - Argila: revelada na era 3 (como decidido na reformulação). A partir
 *   daí o ofício de Oleiro pode ser desbloqueado pelo caminho normal.
 */

import { JobType } from '../types/game';

/** Nível da vila em que a pedreira é descoberta. */
export const QUARRY_DISCOVERY_LEVEL = 2;

/** Era em que os campos de argila são descobertos. */
export const CLAY_DISCOVERY_ERA = 3;

export interface SectorDiscoveryState {
  villageLevel?: number;
  currentEra: number;
  quarryDiscovered?: boolean;
  clayDiscovered?: boolean;
  unlockedJobs?: JobType[];
}

export interface SectorDiscoveryResult {
  quarryDiscovered: boolean;
  clayDiscovered: boolean;
  /** Ofícios liberados pela descoberta (para somar a unlockedJobs). */
  unlockJobs: JobType[];
  /** Se true, algo foi descoberto agora (vale um registro na crônica). */
  newlyDiscovered: ('quarry' | 'clay')[];
}

/**
 * Regra pura de descoberta: devolve o estado dos setores depois de aplicar
 * os gatilhos ao estado atual. Não muda nada quando nada foi descoberto.
 */
export function checkSectorDiscovery(state: SectorDiscoveryState): SectorDiscoveryResult {
  const quarryDiscovered = state.quarryDiscovered ?? false;
  const clayDiscovered = state.clayDiscovered ?? false;
  const newlyDiscovered: ('quarry' | 'clay')[] = [];
  const unlockJobs: JobType[] = [];

  let nextQuarry = quarryDiscovered;
  if (!quarryDiscovered && (state.villageLevel || 1) >= QUARRY_DISCOVERY_LEVEL) {
    nextQuarry = true;
    newlyDiscovered.push('quarry');
    if (!state.unlockedJobs?.includes('quarryman')) unlockJobs.push('quarryman');
  }

  let nextClay = clayDiscovered;
  if (!clayDiscovered && state.currentEra >= CLAY_DISCOVERY_ERA) {
    nextClay = true;
    newlyDiscovered.push('clay');
  }

  return {
    quarryDiscovered: nextQuarry,
    clayDiscovered: nextClay,
    unlockJobs,
    newlyDiscovered,
  };
}
