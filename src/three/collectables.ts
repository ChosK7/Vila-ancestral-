import * as THREE from 'three';

/**
 * Objeto natural que o jogador pode mandar um aldeão recolher ou limpar
 * (Fase 4 — abertura): pilhas de madeira caída (+2 madeiras) e arbustos
 * (+1 madeira). A tarefa é designada pelo toque e some quando concluída.
 */
export interface Collectable {
  id: string;
  kind: 'woodPile' | 'shrub';
  x: number;
  z: number;
  resource: 'wood';
  amount: number;
  group: THREE.Group;
}

/**
 * Posições fixas das pilhas de madeira caída, ao redor da clareira.
 * As duas antigas posições em relevo alto — (-1,5; 8,5), com 0,61 de
 * altura, e (-9; -9), com 0,55 — foram deslocadas para terreno baixo
 * e alcançável. O alvo da coleta também usa a altura do terreno (ver
 * startCollectTask), para nenhuma pilha/arbusto ficar inalcançável
 * por diferença de altura.
 */
export const WOOD_PILE_POSITIONS: { x: number; z: number }[] = [
  { x: 9.5, z: 0.5 },
  { x: -9.5, z: 1.0 },
  { x: 0.5, z: -8.5 },
  { x: -3.0, z: 5.25 },
  { x: 9.0, z: -8.0 },
  { x: -4.5, z: -11.0 },
];

export const WOOD_PILE_AMOUNT = 2;
export const SHRUB_CLEAR_AMOUNT = 1;


/**
 * Coleta (Fase 4): a designada pelo jogador rende o total (pilha +2,
 * arbusto +1); a autônoma rende sempre +1 e demora o dobro. Clicar
 * numa pilha prioriza aquela coleta; clicar num arbusto é limpar a
 * área. Arbusto nunca é alvo autônomo.
 */
export const getCollectYield = (
  kind: 'woodPile' | 'shrub',
  autonomous: boolean
): number => {
  if (autonomous) return 1;
  return kind === 'woodPile' ? WOOD_PILE_AMOUNT : SHRUB_CLEAR_AMOUNT;
};

/**
 * Alvo da coleta autônoma: somente a pilha de madeira livre mais
 * próxima. Arbustos ficam fora — removê-los é decisão do jogador,
 * clicando para limpar a área. Pilhas já designadas a outro aldeão
 * ou na fila também ficam fora, para os dois não irem à mesma pilha.
 */
export function selectAutonomousWoodPile<
  T extends { id: string; kind: 'woodPile' | 'shrub'; x: number; z: number },
>(
  collectables: readonly T[],
  position: { x: number; z: number },
  unavailableIds: ReadonlySet<string> = new Set()
): T | null {
  let nearest: T | null = null;
  let nearestDistance = Number.POSITIVE_INFINITY;
  for (const collectable of collectables) {
    if (collectable.kind !== 'woodPile') continue;
    if (unavailableIds.has(collectable.id)) continue;
    const distance = Math.hypot(
      collectable.x - position.x,
      collectable.z - position.z
    );
    if (distance < nearestDistance) {
      nearest = collectable;
      nearestDistance = distance;
    }
  }
  return nearest;
}


export interface CollectableRemoverContext {
  collectablesRef: { current: Map<string, Collectable> };
  sceneRef: { current: THREE.Scene | null };
  undergrowthGroupRef: { current: THREE.Group | null };
}

export function createCollectableRemover(
  context: CollectableRemoverContext
): (id: string) => void {
  return (id: string) => {
    const item = context.collectablesRef.current.get(id);
    if (!item) return;
    context.collectablesRef.current.delete(id);
    if (item.kind === 'woodPile') {
      context.sceneRef.current?.remove(item.group);
    } else {
      context.undergrowthGroupRef.current?.remove(item.group);
    }
  };
}
