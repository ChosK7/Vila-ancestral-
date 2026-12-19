/**
 * hints.ts — Dicas de controle da cena 3D ("Arraste para girar", etc.).
 *
 * As dicas aparecem só até o jogador dispensá-las uma vez; depois disso
 * ficam guardadas e não voltam a poluir a tela. As funções recebem um
 * armazenamento mínimo para serem testáveis sem DOM.
 */

export const HINTS_STORAGE_KEY = 'vila_ancestral_hints_seen_v1';

export interface HintsStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function hasSeenHints(storage: HintsStorage | null | undefined): boolean {
  try {
    return storage?.getItem(HINTS_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function markHintsSeen(storage: HintsStorage | null | undefined): void {
  try {
    storage?.setItem(HINTS_STORAGE_KEY, '1');
  } catch {
    // Sem armazenamento disponível, as dicas só somem nesta sessão.
  }
}
