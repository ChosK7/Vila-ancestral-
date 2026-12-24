import * as THREE from 'three';
import { GameState } from '../types/game';
import { getTerrainHeight } from './environmentMeshes';

/**
 * Setores naturais fixos (Fase 4): bosque, pedreira e argila são o
 * terreno — não podem nem devem ser movidos. Só as construções do
 * jogador (fogueira acesa, fazenda, moradias, oficinas) se movem.
 */
export const FIXED_SECTORS = ['wood', 'stone', 'clay'] as const;
export const isFixedSector = (id: string): boolean =>
  (FIXED_SECTORS as readonly string[]).includes(id);


export const DEFAULT_FACILITY_CONFIGS: Record<
  string,
  { name: string; icon: string; defaultX: number; defaultZ: number; description: string; radius: number }
> = {
  campfire: { name: 'Fogueira Central & Refeições', icon: '🔥', defaultX: 0, defaultZ: -0.8, description: 'Ponto de encontro onde os aldeões tomam café da manhã, almoçam, jantam e descansam.', radius: 1.0 },
  wheat: { name: 'Campos de Trigo (Agricultor)', icon: '🌾', defaultX: -6.5, defaultZ: 4.0, description: 'Plantações douradas de trigo ceifadas pelos agricultores.', radius: 2.8 },
  wood: { name: 'Bosque de Coníferas (Lenhador)', icon: '🪵', defaultX: -6.0, defaultZ: -5.5, description: 'Área florestal onde os lenhadores abatem toras de madeira.', radius: 2.8 },
  stone: { name: 'Pedreira de Rochas (Pedreiro)', icon: '🪨', defaultX: 6.5, defaultZ: -4.5, description: 'Rochas calcárias e blocos extraídos pelos pedreiros.', radius: 2.4 },
  clay: { name: 'Margem Fluvial (Oleiro)', icon: '🧱', defaultX: 7.0, defaultZ: 3.5, description: 'Depósitos de argila e oficinas dos oleiros.', radius: 2.0 },
  buildersite: { name: 'Canteiro de Obras (Construtor)', icon: '🔨', defaultX: 3.0, defaultZ: 0, description: 'Andaimagens e obras ativas erguidas pelos construtores.', radius: 1.8 },
  elderDesk: { name: 'Mesa de Estudos (Ancião)', icon: '📜', defaultX: -2.2, defaultZ: -2.8, description: 'Altar de pergaminhos e registros do ancião da aldeia.', radius: 1.0 },
  guardPost: { name: 'Posto de Sentinela (Guarda)', icon: '🛡️', defaultX: 5.5, defaultZ: 5.0, description: 'Guarita de vigia e patrulha armada dos guardas.', radius: 1.0 },
  shelter_1: { name: 'Moradia Inicial', icon: '🛖', defaultX: -2.8, defaultZ: -1.8, description: 'Primeira cabana ou casa de pedra dos aldeões pioneiros.', radius: 1.4 },
  shelter_2: { name: 'Segunda Moradia', icon: '🛖', defaultX: -2.8, defaultZ: 1.8, description: 'Habitação para a expansão populacional.', radius: 1.4 },
  shelter_3: { name: 'Terceira Moradia', icon: '🛖', defaultX: 2.8, defaultZ: -2.0, description: 'Alojamento comunitário adicional.', radius: 1.4 },
  granary: { name: 'Celeiro de Grãos', icon: '🌾', defaultX: 0, defaultZ: 4.0, description: 'Estrutura elevada sobre estacas para estocagem de comida.', radius: 1.8 },
  village_well: { name: 'Poço Comunitário', icon: '💧', defaultX: 0, defaultZ: -3.8, description: 'Poço de pedra que fornece água potável e irriga os campos.', radius: 1.0 },
  longhouse: { name: 'Casa Comunitária Longa', icon: '🏛️', defaultX: 0, defaultZ: -1.0, description: 'Grande salão comunal da Idade do Bronze.', radius: 1.5 },
  ziggurat: { name: 'O Grande Zigurate', icon: '👑', defaultX: 0, defaultZ: -14.0, description: 'Monumento monumental ancestral e triunfo da civilização.', radius: 4.0 },
};

// Regra de posicionamento: uma instalação não pode ser colocada sobre outra
// instalação ou construção já existente na cena. Devolve o id do objeto
// bloqueador, ou null quando o local está livre. Só contam os objetos que
// realmente existem na cena (placedIds); construções ainda não erguidas
// não bloqueiam nada.
export function findPlacementBlocker(
  x: number,
  z: number,
  movingId: string,
  positions: Record<string, { x: number; z: number }>,
  placedIds: string[],
): string | null {
  const movingRadius = DEFAULT_FACILITY_CONFIGS[movingId]?.radius ?? 2;
  for (const id of placedIds) {
    if (id === movingId) continue;
    const p = positions[id];
    if (!p) continue;
    const otherRadius = DEFAULT_FACILITY_CONFIGS[id]?.radius ?? 2;
    if (Math.hypot(x - p.x, z - p.z) < movingRadius + otherRadius) return id;
  }
  return null;
}

/**
 * A fazenda (campo de trigo) só existe depois da primeira moradia: o
 * trigo entra como fazenda construída pelo jogador, não como plantação
 * selvagem. Sem moradia, não há fazenda — e o agricultor fica ocioso.
 */
export const isFarmEstablished = (buildings: GameState['buildings']): boolean => {
  const huts = buildings.hut?.count || 0;
  const stoneDwellings = buildings.stone_dwelling?.count || 0;
  return huts + stoneDwellings > 0;
};


export type FacilityPositions = Record<string, { x: number; z: number }>;

export function getDefaultFacilityPositions(): FacilityPositions {
  const initial: FacilityPositions = {};
  Object.entries(DEFAULT_FACILITY_CONFIGS).forEach(([id, cfg]) => {
    initial[id] = { x: cfg.defaultX, z: cfg.defaultZ };
  });
  return initial;
}

export interface AvailableFacility {
  id: string;
  name: string;
  icon: string;
  description: string;
}

// Available facilities for reorganization based on default nodes + player buildings.
// Os setores naturais (bosque, pedreira, argila) são o terreno e
// nunca entram aqui — não podem ser movidos.
export function getAvailableFacilities(
  gameState: GameState
): AvailableFacility[] {
  const list: AvailableFacility[] = [
    { id: 'wheat', name: 'Trigo', icon: '🌾', description: DEFAULT_FACILITY_CONFIGS.wheat.description },
    { id: 'buildersite', name: 'Obras', icon: '🔨', description: DEFAULT_FACILITY_CONFIGS.buildersite.description },
    { id: 'elderDesk', name: 'Ancião', icon: '📜', description: DEFAULT_FACILITY_CONFIGS.elderDesk.description },
    { id: 'guardPost', name: 'Guarda', icon: '🛡️', description: DEFAULT_FACILITY_CONFIGS.guardPost.description },
    { id: 'campfire', name: 'Fogueira', icon: '🔥', description: DEFAULT_FACILITY_CONFIGS.campfire.description },
  ];

  const { buildings, zigguratStagesCompleted } = gameState;
  const huts = buildings.hut?.count || 0;
  const stone = buildings.stone_dwelling?.count || 0;

  // Abertura (Fase 4): a fogueira só pode ser movida depois de acesa, e
  // a primeira moradia só existe depois que a primeira cabana é construída.
  if (gameState.campfireLit === false) {
    const campIdx = list.findIndex((f) => f.id === 'campfire');
    if (campIdx >= 0) list.splice(campIdx, 1);
  }
  // Postos de trabalho com o ofício trancado também não aparecem.
  const jobs = gameState.unlockedJobs ?? ['farmer', 'lumberjack'];
  (['buildersite', 'elderDesk', 'guardPost'] as const).forEach((id) => {
    const job = id === 'buildersite' ? 'builder' : id === 'elderDesk' ? 'elder' : 'guard';
    if (!jobs.includes(job)) {
      const idx = list.findIndex((f) => f.id === id);
      if (idx >= 0) list.splice(idx, 1);
    }
  });
  // Sem a primeira moradia, não há fazenda — o trigo não aparece.
  if (!isFarmEstablished(gameState.buildings)) {
    const idx = list.findIndex((f) => f.id === 'wheat');
    if (idx >= 0) list.splice(idx, 1);
  }
  if (huts > 0 || stone > 0) {
    list.push({ id: 'shelter_1', name: 'Moradia 1', icon: '🛖', description: 'Primeira moradia dos aldeões' });
  }
  if (huts > 1 || stone > 1) {
    list.push({ id: 'shelter_2', name: 'Moradia 2', icon: '🛖', description: 'Segunda habitação' });
  }
  if (stone > 2) {
    list.push({ id: 'shelter_3', name: 'Moradia 3', icon: '🛖', description: 'Terceira moradia de pedra' });
  }
  if ((buildings.granary?.count || 0) > 0) {
    list.push({ id: 'granary', name: 'Celeiro', icon: '🌾', description: 'Celeiro de estocagem de grãos' });
  }
  if ((buildings.village_well?.count || 0) > 0) {
    list.push({ id: 'village_well', name: 'Poço', icon: '💧', description: 'Poço comunitário de água potável' });
  }
  if ((buildings.longhouse?.count || 0) > 0) {
    list.push({ id: 'longhouse', name: 'Casa Longa', icon: '🏛️', description: 'Grande salão comunal' });
  }
  if ((buildings.ziggurat?.count || 0) > 0 || zigguratStagesCompleted > 0) {
    list.push({ id: 'ziggurat', name: 'Zigurate', icon: '👑', description: 'Monumento sagrado ancestral' });
  }

  return list;
}

// Helper to obtain dynamic node position with terrain elevation
export function getFacilityNodePosition(
  facilityPositions: FacilityPositions,
  key: string,
  fallback: { x: number; z: number }
): THREE.Vector3 {
  const p = facilityPositions[key] || fallback;
  const y = getTerrainHeight(p.x, p.z);
  return new THREE.Vector3(p.x, y, p.z);
}

export interface ResourceNodes {
  wheat: THREE.Vector3;
  wood: THREE.Vector3;
  stone: THREE.Vector3;
  clay: THREE.Vector3;
  storage: THREE.Vector3;
  campfire: THREE.Vector3;
  buildersite: THREE.Vector3;
  elderDesk: THREE.Vector3;
  guardPost: THREE.Vector3;
}

// Resource nodes positions dynamically linked to facility positions
export function createResourceNodes(
  facilityPositions: FacilityPositions
): ResourceNodes {
  const getNodePos = (key: string, fallback: { x: number; z: number }) =>
    getFacilityNodePosition(facilityPositions, key, fallback);
  return {
    wheat: getNodePos('wheat', { x: -6.5, z: 4.0 }),
    wood: getNodePos('wood', { x: -6.0, z: -5.5 }),
    stone: getNodePos('stone', { x: 6.5, z: -4.5 }),
    clay: getNodePos('clay', { x: 7.0, z: 3.5 }),
    // Ponto de entrega ao lado da fogueira (não no centro dela), para
    // quem carrega recursos não atravessar o fogo ao depositar.
    storage: getNodePos('campfire', { x: 0, z: 1.2 }).add(new THREE.Vector3(1.7, 0, 0)),
    campfire: getNodePos('campfire', { x: 0, z: -0.8 }),
    buildersite: getNodePos('buildersite', { x: 3.0, z: 0 }),
    elderDesk: getNodePos('elderDesk', { x: -2.2, z: -2.8 }),
    guardPost: getNodePos('guardPost', { x: 5.5, z: 5.0 }),
  };
}
