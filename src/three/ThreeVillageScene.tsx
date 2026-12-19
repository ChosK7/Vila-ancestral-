import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { GameState, JobType, Villager } from '../types/game';
import { CharacterRig, createCharacterMesh, setupToolForJob } from './characterMesh';
import { getCelestialTimeInfo, DailyRoutine } from '../utils/timeCycle';
import {
  createBuilderSiteMesh,
  createCampfireMesh,
  createClayPitMesh,
  createElderDeskMesh,
  createGranaryMesh,
  createGuardPostMesh,
  createHutMesh,
  createLonghouseMesh,
  createRockQuarryMesh,
  createStoneDwellingMesh,
  createTreeMesh,
  createWellMesh,
  createWheatPatchMesh,
  createZigguratMesh,
} from './buildingMeshes';
import { audio } from '../utils/audio';
import { EARTH, getToonGradientMap } from './style';
import {
  getTerrainHeight,
  createBorderForestGroup,
  createUndergrowthVegetationGroup,
  createWoodPileMesh,
} from './environmentMeshes';
import {
  Compass,
  Maximize2,
  RotateCcw,
  User,
  ZoomIn,
  ZoomOut,
  Check,
  X,
} from 'lucide-react';
import { decimalToTimeString, timeStringToDecimal } from '../game/ScheduleSystem';
import {
  getWorkGesturePose,
  isBranchHeld,
  JOB_WORK_GESTURE,
  WorkGesturePose,
} from './workGestures';
import { WORK_GATHER_YIELD } from '../game/ResourceSystem';
import { needsCampfireWood } from '../game/OpeningSystem';
import { hasSeenHints, markHintsSeen } from '../utils/hints';
import {
  campfireFlicker,
  collectSwayTrees,
  createCampfireFx,
  createFireflies,
  getDarknessFactor,
  getFogDensity,
  getNightEyeOpenness,
  getSeasonTint,
  getStarsOpacity,
  updateSwayTrees,
} from './atmosphere';

interface ThreeVillageSceneProps {
  gameState: GameState;
  selectedVillagerId: string | null;
  onSelectVillager: (villager: Villager | null) => void;
  onVillagerGathers?: (resource: 'food' | 'wood' | 'stone' | 'clay', amount: number) => void;
  onUpdateVillagerSchedule?: (villagerId: string, workStart: number, workEnd: number) => void;
}

export type TimeOfDay = 'day' | 'sunset' | 'night' | 'dawn';

interface LightingPreset {
  skyColor: THREE.Color;
  fogColor: THREE.Color;
  ambientColor: THREE.Color;
  ambientIntensity: number;
  sunColor: THREE.Color;
  sunIntensity: number;
  sunPos: THREE.Vector3;
  groundColor: THREE.Color;
  campfireLightIntensity: number;
  moonOpacity: number;
}

const LIGHTING_PRESETS: Record<TimeOfDay, LightingPreset> = {
  // A densidade da névoa e a opacidade das estrelas não moram mais
  // nos presets: são contínuas com o fator de escuridão
  // (atmosphere.ts), para o entardecer fechar sem degrau. A tinta
  // sazonal também entra por cima destes alvos, discreta.
  day: {
    // Céu azul empoeirado das referências (não azul claro frio)
    skyColor: new THREE.Color(0x9fb4bd),
    fogColor: new THREE.Color(0x9fb4bd),
    ambientColor: new THREE.Color(0xfef3c7),
    ambientIntensity: 0.95,
    sunColor: new THREE.Color(0xffedd5),
    sunIntensity: 1.65,
    sunPos: new THREE.Vector3(15, 25, 15),
    groundColor: new THREE.Color(0xd9c49a),
    campfireLightIntensity: 1.2,
    moonOpacity: 0.0,
  },
  sunset: {
    // Pôr do sol suave: o terracota saturado lavava a cena inteira de
    // laranja (névoa + céu + sol todos laranja) e apagava as cores
    // distintas da paleta — no vídeo do Carlos, às 17:48, tudo virou
    // um banho laranja monocromático, nada parecido com as referências,
    // que mantêm céu claro e cores distintas mesmo na luz quente.
    // Agora o céu é pêssego pálido, a névoa é creme claro e menos
    // densa, e o sol é dourado suave: o calor do entardecer fica, mas
    // o trigo, a sálvia, as túnicas e o céu continuam distinguíveis.
    skyColor: new THREE.Color(0xe9c9a0),
    fogColor: new THREE.Color(0xe8d3b8),
    ambientColor: new THREE.Color(0xf5e0b8),
    ambientIntensity: 0.7,
    sunColor: new THREE.Color(0xe8b878),
    sunIntensity: 1.15,
    sunPos: new THREE.Vector3(26, 11, -12),
    groundColor: new THREE.Color(0xd9c49a),
    campfireLightIntensity: 2.2,
    moonOpacity: 0.35,
  },
  night: {
    // Noite em breu marrom (umbra), não azulada: mantém o terror e a
    // vila legível, com luar quente pálido. Os olhos vermelhos e a
    // fogueira continuam sendo o foco no escuro.
    skyColor: new THREE.Color(0x26211b),
    fogColor: new THREE.Color(0x2e2822),
    ambientColor: new THREE.Color(0x3a332a),
    ambientIntensity: 0.7,
    sunColor: new THREE.Color(0xd8c9a3), // luar quente pálido
    sunIntensity: 0.85,
    sunPos: new THREE.Vector3(-18, 26, -18),
    groundColor: new THREE.Color(0x6b5d4c),
    campfireLightIntensity: 3.8, // fogueira brilhando intensamente no escuro!
    moonOpacity: 1.0,
  },
  dawn: {
    // Amanhecer rosa empoeirado (o roxo vivo virou rosa de terra)
    skyColor: new THREE.Color(0xd9a08a),
    fogColor: new THREE.Color(0xe8d3c0),
    ambientColor: new THREE.Color(0xfef3c7),
    ambientIntensity: 0.72,
    sunColor: new THREE.Color(0xf2c078),
    sunIntensity: 1.25,
    sunPos: new THREE.Vector3(-22, 12, 16),
    groundColor: new THREE.Color(0xcbb88b),
    campfireLightIntensity: 1.6,
    moonOpacity: 0.15,
  },
};

export type IdleActionType =
  | 'sway'
  | 'look_around'
  | 'sit'
  | 'warm_hands'
  | 'scratch_head';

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
 * Orientação do aldeão: a frente do rig é +Z (olhos em z positivo e
 * coque em z negativo em characterMesh.ts). Portanto, para encarar um
 * alvo, o yaw da raiz é atan2(dx, dz) — nesta ordem. Usar atan2(dz, dx)
 * ou deixar a rotação herdada da caminhada faz o corpo parar de costas
 * para a fogueira/refeição, com a touca virada para o fogo.
 */
export function getFacingRotation(
  from: { x: number; z: number },
  to: { x: number; z: number }
): number {
  return Math.atan2(to.x - from.x, to.z - from.z);
}

/** Interpola yaw pelo menor arco, sem girar 350° para virar 10°. */
export function lerpFacingRotation(
  current: number,
  target: number,
  alpha: number
): number {
  const delta = Math.atan2(
    Math.sin(target - current),
    Math.cos(target - current)
  );
  return current + delta * alpha;
}

/**
 * Setores naturais fixos (Fase 4): bosque, pedreira e argila são o
 * terreno — não podem nem devem ser movidos. Só as construções do
 * jogador (fogueira acesa, fazenda, moradias, oficinas) se movem.
 */
export const FIXED_SECTORS = ['wood', 'stone', 'clay'] as const;
export const isFixedSector = (id: string): boolean =>
  (FIXED_SECTORS as readonly string[]).includes(id);

/**
 * Olhos na escuridão (Fase 4): a partir das 19:00, quando escurece de
 * fato, pares de olhos vermelhos aparecem na mata ao redor da vila e
 * vão se intensificando — um par novo a cada 30 minutos de jogo — até
 * 8 pares no auge da noite. De dia, somem. É o breu observando.
 */
export const NIGHT_EYE_MAX = 8;
export function getNightEyeCount(gameHour: number): number {
  const h = ((gameHour % 24) + 24) % 24;
  if (h >= 6 && h < 19) return 0;
  if (h >= 19) return Math.min(NIGHT_EYE_MAX, 1 + Math.floor((h - 19) * 2));
  return NIGHT_EYE_MAX; // 00:00–06:00, auge da noite
}

/** Posições fixas dos pares de olhos, na borda da mata ao redor da vila. */
export const NIGHT_EYE_POSITIONS: { x: number; z: number }[] = [
  { x: 11.5, z: -6.5 },
  { x: -11, z: -7 },
  { x: -12, z: 3 },
  { x: 10, z: 8 },
  { x: -7, z: 11 },
  { x: 4, z: -12.5 },
  { x: 12.5, z: 0.5 },
  { x: -3, z: -12.8 },
];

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

/** Balão de susto ❗ (bolha branca com a exclamação) para acordar assustado. */
let wakeBubbleTexture: THREE.Texture | null = null;
const getWakeBubbleTexture = (): THREE.Texture => {
  if (wakeBubbleTexture) return wakeBubbleTexture;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#33261d';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(14, 10, 100, 76, 18);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(44, 84);
    ctx.lineTo(56, 108);
    ctx.lineTo(68, 84);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#dc2626';
    ctx.font = 'bold 52px serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('!', 64, 50);
  }
  wakeBubbleTexture = new THREE.CanvasTexture(canvas);
  return wakeBubbleTexture;
};

/** Balão de conversa 💬 (bolha branca com o emoji) para os aldeões conversando. */
let chatBubbleTexture: THREE.Texture | null = null;
const getChatBubbleTexture = (): THREE.Texture => {
  if (chatBubbleTexture) return chatBubbleTexture;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Bolha branca com rabinho
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#33261d';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(14, 10, 100, 76, 18);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(44, 84);
    ctx.lineTo(56, 108);
    ctx.lineTo(68, 84);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Emoji da conversa
    ctx.font = '44px serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('💬', 64, 50);
  }
  chatBubbleTexture = new THREE.CanvasTexture(canvas);
  return chatBubbleTexture;
};

/** Textura de brilho vermelho (núcleo quente que some nas bordas) para os olhos da noite. */
let redGlowTexture: THREE.Texture | null = null;
const getRedGlowTexture = (): THREE.Texture => {
  if (redGlowTexture) return redGlowTexture;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const gradient = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(0.35, 'rgba(255,120,120,0.9)');
    gradient.addColorStop(1, 'rgba(255,0,0,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 64, 64);
  }
  redGlowTexture = new THREE.CanvasTexture(canvas);
  return redGlowTexture;
};

interface VillagerAgent {
  villager: Villager;
  rig: CharacterRig;
  pos: THREE.Vector3;
  target: THREE.Vector3;
  state:
    | 'walking_to_resource'
    | 'working'
    | 'carrying_to_storage'
    | 'idle'
    | 'eating_meal'
    | 'sleeping'
    | 'walking_to_collect'
    | 'collecting'
    | 'walking_to_chat'
    | 'chatting'
    | 'waking';
  /** Tarefa de coleta designada pelo jogador (pilha de madeira ou arbusto). */
  collectTask: Collectable | null;
  /** A coleta atual é autônoma (o aldeão foi sozinho): rende +1 e demora 4 s. */
  collectAutonomous: boolean;
  /** Tempo andando até a coleta: acima de 30s sem chegar, desiste. */
  collectTimeout: number;
  /** Id do aldeão com quem está conversando (ou indo conversar). */
  chatTargetId: string | null;
  /** Tempo de conversa em andamento. */
  chatTimer: number;
  /** Balão 💬 acima da cabeça, visível só durante a conversa. */
  chatBubble: THREE.Sprite | null;
  /** Balão ❗ acima da cabeça, visível só ao acordar assustado. */
  wakeBubble: THREE.Sprite | null;
  /** Tempo desde que começou a acordar. */
  wakeTimer: number;
  workTimer: number;
  /** Ponto para o qual o gesto de trabalho é dirigido (árvore, pedra...). */
  workFaceTarget: THREE.Vector3 | null;
  speed: number;
  idleAction: IdleActionType;
  idleTimer: number;
  idleDuration: number;
  idleSitTransition: number;
  idleLookAngle: number;
  idleSeed: number;
}

/** Volta o rig à pose neutra (sem gesto de trabalho pendurado). */
function resetWorkPose(rig: CharacterRig): void {
  rig.body.rotation.set(0, 0, 0);
  rig.head.rotation.set(0, 0, 0);
  rig.leftArm.rotation.z = 0;
  rig.rightArm.rotation.z = 0;
  rig.leftForearm.rotation.x = -0.28;
  rig.rightForearm.rotation.x = -0.28;
  rig.branchCarry.visible = false;
}

/** Aplica uma pose de gesto de trabalho ao rig. */
function applyWorkGesturePose(rig: CharacterRig, pose: WorkGesturePose, baseY = 0): void {
  rig.body.rotation.x = pose.bodyPitch;
  rig.body.rotation.y = pose.bodyYaw;
  rig.body.rotation.z = 0;
  rig.head.rotation.x = pose.headPitch;
  rig.head.rotation.y = pose.headYaw;
  rig.head.rotation.z = 0;
  rig.head.position.y = 1.35;
  rig.root.position.y = baseY + pose.rootDip;
  rig.leftArm.rotation.x = pose.leftArmPitch;
  rig.rightArm.rotation.x = pose.rightArmPitch;
  rig.leftArm.rotation.z = pose.leftArmRoll;
  rig.rightArm.rotation.z = pose.rightArmRoll;
  rig.leftForearm.rotation.x = pose.leftForearmPitch;
  rig.rightForearm.rotation.x = pose.rightForearmPitch;
  rig.leftLeg.rotation.x = pose.leftLegPitch;
  rig.rightLeg.rotation.x = pose.rightLegPitch;
  rig.leftLeg.rotation.z = 0;
  rig.rightLeg.rotation.z = 0;
}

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

export const FACILITY_STORAGE_KEY = 'vila_ancestral_facility_positions_v1';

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

export const ThreeVillageScene: React.FC<ThreeVillageSceneProps> = ({
  gameState,
  selectedVillagerId,
  onSelectVillager,
  onVillagerGathers,
  onUpdateVillagerSchedule,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);

  // Facility Placement State & Storage
  const [facilityPositions, setFacilityPositions] = useState<Record<string, { x: number; z: number }>>(() => {
    try {
      const saved = localStorage.getItem(FACILITY_STORAGE_KEY);
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    const initial: Record<string, { x: number; z: number }> = {};
    Object.entries(DEFAULT_FACILITY_CONFIGS).forEach(([id, cfg]) => {
      initial[id] = { x: cfg.defaultX, z: cfg.defaultZ };
    });
    return initial;
  });

  const facilityPositionsRef = useRef(facilityPositions);
  useEffect(() => {
    facilityPositionsRef.current = facilityPositions;
    try {
      localStorage.setItem(FACILITY_STORAGE_KEY, JSON.stringify(facilityPositions));
    } catch (e) {}
  }, [facilityPositions]);

  // Move Facility Mode states
  const [isMoveMode, setIsMoveMode] = useState(false);
  // Modo da câmera (Fase 4): 'rotate' gira com um dedo (padrão);
  // 'pan' desliza o mapa com um dedo. Dois dedos sempre dão zoom e pan.
  const [cameraMode, setCameraMode] = useState<'rotate' | 'pan'>('rotate');

  // Dicas de controle ("Arraste para girar", etc.): aparecem só até o
  // jogador dispensá-las uma vez; depois ficam guardadas.
  const [hintsVisible, setHintsVisible] = useState(() => !hasSeenHints(
    typeof localStorage !== 'undefined' ? localStorage : null
  ));
  const [movingFacilityId, setMovingFacilityId] = useState<string | null>(null);
  const [selectedFacilityId, setSelectedFacilityId] = useState<string | null>(null);
  const [moveToast, setMoveToast] = useState<string | null>(null);

  const facilityGroupsRef = useRef<Map<string, THREE.Group>>(new Map());
  const moveRingRef = useRef<THREE.Mesh | null>(null);
  const undergrowthGroupRef = useRef<THREE.Group | null>(null);

  // Available facilities for reorganization based on default nodes + player buildings.
  // Os setores naturais (bosque, pedreira, argila) são o terreno e
  // nunca entram aqui — não podem ser movidos.
  const availableFacilities = useMemo(() => {
    const list: Array<{ id: string; name: string; icon: string; description: string }> = [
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
  }, [gameState.buildings, gameState.zigguratStagesCompleted, gameState.campfireLit, gameState.quarryDiscovered, gameState.clayDiscovered, gameState.unlockedJobs]);

  // Reset facility positions to default
  const handleResetFacilityPositions = () => {
    const initial: Record<string, { x: number; z: number }> = {};
    Object.entries(DEFAULT_FACILITY_CONFIGS).forEach(([id, cfg]) => {
      initial[id] = { x: cfg.defaultX, z: cfg.defaultZ };
    });
    setFacilityPositions(initial);
    try {
      localStorage.setItem(FACILITY_STORAGE_KEY, JSON.stringify(initial));
    } catch (e) {}
    audio.playBuild();
    setMoveToast('✓ Posições restauradas para a configuração original da aldeia!');
  };

  // Auto-dismiss move toast
  useEffect(() => {
    if (!moveToast) return;
    const t = setTimeout(() => setMoveToast(null), 1800);
    return () => clearTimeout(t);
  }, [moveToast]);

  // Synchronize Move Ring indicator position with terrain height
  useEffect(() => {
    if (!moveRingRef.current) return;
    if (isMoveMode && selectedFacilityId) {
      const p = facilityPositions[selectedFacilityId];
      if (p) {
        const y = getTerrainHeight(p.x, p.z);
        moveRingRef.current.position.set(p.x, y + 0.06, p.z);
        // O anel mostra o tamanho da instalação selecionada.
        const r = DEFAULT_FACILITY_CONFIGS[selectedFacilityId]?.radius ?? 2;
        moveRingRef.current.scale.setScalar(r / 1.8);
        moveRingRef.current.visible = true;
      }
    } else {
      moveRingRef.current.visible = false;
    }
  }, [isMoveMode, selectedFacilityId, facilityPositions]);

  // Helper to obtain dynamic node position with terrain elevation
  const getNodePos = (key: string, fallback: { x: number; z: number }): THREE.Vector3 => {
    const p = facilityPositions[key] || fallback;
    const y = getTerrainHeight(p.x, p.z);
    return new THREE.Vector3(p.x, y, p.z);
  };

  // Camera state refs
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const camAngleRef = useRef({ theta: Math.PI / 4, phi: Math.PI / 3.2, radius: 14 });
  const camTargetRef = useRef(new THREE.Vector3(0, 0.8, 0));
  const isDraggingRef = useRef(false);
  const hasDraggedRef = useRef(false);
  const dragStartRef = useRef({ x: 0, y: 0 });
  const isRightClickRef = useRef(false);

  // Three.js scene refs
  const sceneRef = useRef<THREE.Scene | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const agentsRef = useRef<Map<string, VillagerAgent>>(new Map());
  const buildingsGroupRef = useRef<THREE.Group | null>(null);
  const campfireGroupRef = useRef<THREE.Group | null>(null);
  const stoneGroupRef = useRef<THREE.Group | null>(null);
  const clayGroupRef = useRef<THREE.Group | null>(null);
  const wheatGroupRef = useRef<THREE.Group | null>(null);
  const nightEyesRef = useRef<
    { group: THREE.Group; material: THREE.SpriteMaterial; sprites: THREE.Sprite[] }[]
  >([]);
  const lastChatRef = useRef(-1000);
  // Postos de trabalho construídos: só existem quando o ofício desbloqueia.
  const builderGroupRef = useRef<THREE.Group | null>(null);
  const elderGroupRef = useRef<THREE.Group | null>(null);
  const guardPost1Ref = useRef<THREE.Group | null>(null);
  const guardPost2Ref = useRef<THREE.Group | null>(null);
  // Fila de coleta designada (quando os dois aldeões estão ocupados).
  const collectQueueRef = useRef<Collectable[]>([]);
  // Objetos naturais coletáveis (pilhas de madeira e arbustos).
  const collectablesRef = useRef<Map<string, Collectable>>(new Map());

  // Atmospheric Lighting & Day/Night Transition Refs
  const ambientLightRef = useRef<THREE.AmbientLight | null>(null);
  const dirLightRef = useRef<THREE.DirectionalLight | null>(null);
  const groundMatRef = useRef<THREE.MeshToonMaterial | null>(null);
  const starsPointsRef = useRef<THREE.Points | null>(null);
  const moonMeshRef = useRef<THREE.Mesh | null>(null);
  const currentSkyColorRef = useRef<THREE.Color>(new THREE.Color(0xdce7eb));
  const currentFogColorRef = useRef<THREE.Color>(new THREE.Color(0xdce7eb));

  // Time of Day driven ONLY by the continuous gameState.gameHour: the
  // player cannot change day/night manually (removed in Fase 3).
  const effectiveTimeOfDay: TimeOfDay = useMemo(() => {
    const hour = gameState.gameHour ?? 6.0;
    // 05:30 - 08:00 -> Alvorada / Amanhecer
    if (hour >= 5.5 && hour < 8.0) return 'dawn';
    // 08:00 - 17.5 -> Dia Pleno
    if (hour >= 8.0 && hour < 17.5) return 'day';
    // 17.5 - 19.5 -> Pôr do Sol / Entardecer
    if (hour >= 17.5 && hour < 19.5) return 'sunset';
    // 19.5 - 05.30 -> Noite Sombria
    return 'night';
  }, [gameState.gameHour]);

  const currentRoutine = useMemo(() => {
    return getCelestialTimeInfo(gameState.gameHour ?? 6.0).routine;
  }, [gameState.gameHour]);

  const prevRoutineRef = useRef<DailyRoutine>(currentRoutine);

  const effectiveTimeOfDayRef = useRef<TimeOfDay>(effectiveTimeOfDay);
  useEffect(() => {
    effectiveTimeOfDayRef.current = effectiveTimeOfDay;
  }, [effectiveTimeOfDay]);

  const onVillagerGathersRef = useRef(onVillagerGathers);
  useEffect(() => {
    onVillagerGathersRef.current = onVillagerGathers;
  }, [onVillagerGathers]);

  // O loop de animação roda com deps vazias, então lê o gameState por
  // aqui — senão a hora (e o sol/lua) ficaria congelada na primeira.
  const gameStateRef = useRef(gameState);
  useEffect(() => {
    gameStateRef.current = gameState;
  }, [gameState]);

  // Touch state
  const touchStartDistRef = useRef<number | null>(null);
  // Ponto médio anterior do gesto de dois dedos (para deslocar o mapa).
  const touchMidRef = useRef<{ x: number; y: number } | null>(null);

  // Resource nodes positions dynamically linked to facility positions
  const RESOURCE_NODES = useMemo(() => ({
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
  }), [facilityPositions]);

  // Synchronize 3D facility groups whenever facilityPositions updates
  useEffect(() => {
    facilityGroupsRef.current.forEach((group, id) => {
      const p = facilityPositions[id];
      if (p) {
        const y = getTerrainHeight(p.x, p.z);
        group.position.set(p.x, y, p.z);
      }
    });
  }, [facilityPositions]);

  // 1. Initial Scene Setup
  useEffect(() => {
    if (!mountRef.current) return;
    const container = mountRef.current;
    const width = container.clientWidth;
    const height = container.clientHeight;

    // Scene
    const scene = new THREE.Scene();
    sceneRef.current = scene;
    scene.background = new THREE.Color(0x9fb4bd);
    scene.fog = new THREE.FogExp2(0x9fb4bd, 0.022);

    // Camera
    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
    cameraRef.current = camera;
    updateCameraPosition();

    // Renderer
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    rendererRef.current = renderer;
    container.appendChild(renderer.domElement);

    // Lights
    const ambientLight = new THREE.AmbientLight(0xfef3c7, 0.9);
    scene.add(ambientLight);
    ambientLightRef.current = ambientLight;

    const dirLight = new THREE.DirectionalLight(0xffedd5, 1.6);
    dirLight.position.set(15, 25, 15);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 2048;
    dirLight.shadow.mapSize.height = 2048;
    dirLight.shadow.camera.near = 0.5;
    dirLight.shadow.camera.far = 60;
    dirLight.shadow.camera.left = -20;
    dirLight.shadow.camera.right = 20;
    dirLight.shadow.camera.top = 20;
    dirLight.shadow.camera.bottom = -20;
    scene.add(dirLight);
    dirLightRef.current = dirLight;

    // Ground Plane with 3D organic irregularities & undulating terrain
    const groundGeo = new THREE.PlaneGeometry(76, 76, 96, 96);
    const posAttr = groundGeo.attributes.position;
    const colors: number[] = [];

    // Precompute vertex heights and organic earthy tints — verde sálvia
    // apagado no lugar do verde vivo; ocre e terracota nas demais zonas.
    const colLush = new THREE.Color(EARTH.sage); // fertile farm and forest grass
    const colDry = new THREE.Color(0xcbb27a); // steppe savanna warm ochre
    const colDirt = new THREE.Color(0xc2a878); // trodden village soil
    const colClay = new THREE.Color(EARTH.terracotta); // riverbank clay and moist silt
    const colStone = new THREE.Color(EARTH.stoneWarm); // stony ridge warm stone

    for (let i = 0; i < posAttr.count; i++) {
      const vx = posAttr.getX(i);
      const vy = posAttr.getY(i);
      const worldX = vx;
      const worldZ = -vy;
      const height = getTerrainHeight(worldX, worldZ);
      posAttr.setZ(i, height);

      // Vertex color blending based on region
      const dist = Math.hypot(worldX, worldZ);
      const vColor = new THREE.Color();

      if (dist < 4.5) {
        // Village center trodden earth
        vColor.copy(colDirt);
      } else if (worldX > 4.5 && worldZ > 1.0) {
        // Riverbank and clay pit area
        vColor.copy(colClay).lerp(colDirt, 0.35);
      } else if (worldX < -3.0 && worldZ > -2.0) {
        // Wheat field & agricultural pasture
        vColor.copy(colLush);
      } else if (worldX > 4.0 && worldZ < -2.0) {
        // Quarry stone rise
        vColor.copy(colStone);
      } else if (dist > 18.0) {
        // Perimeter foothills and outer steppe
        vColor.copy(colDry).lerp(colLush, 0.3);
      } else {
        // Mixed savanna steppe
        vColor.copy(colDry);
      }

      // Subtle organic noise variation in brightness
      const brightness = 0.94 + ((i * 13) % 17) * 0.007;
      vColor.multiplyScalar(brightness);
      colors.push(vColor.r, vColor.g, vColor.b);
    }
    groundGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    groundGeo.computeVertexNormals();

    // Terreno plano estilo ilustração: toon com as cores de vértice
    // (o sombreamento em degraus vem do gradiente compartilhado).
    const groundMat = new THREE.MeshToonMaterial({
      vertexColors: true,
      gradientMap: getToonGradientMap(),
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    ground.name = 'ground';
    scene.add(ground);
    groundMatRef.current = groundMat;

    // 1. Varied Trees around the map borders / horizon (Conifers, Acacias, Oaks, Poplars, Birches, Cypresses, Willows)
    const borderForest = createBorderForestGroup();
    scene.add(borderForest);

    // 2. Low Ground Vegetation (Wild grass, chamomile, red poppies, lavender, ferns, shrubs, pebbles)
    const undergrowth = createUndergrowthVegetationGroup();
    scene.add(undergrowth);
    undergrowthGroupRef.current = undergrowth;

    // 3. Move Facility Placement Indicator Ring — ocre, não âmbar vivo
    const moveRingGeo = new THREE.RingGeometry(1.4, 1.8, 32);
    const moveRingMat = new THREE.MeshBasicMaterial({
      color: EARTH.ochre,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
    });
    const moveRing = new THREE.Mesh(moveRingGeo, moveRingMat);
    moveRing.rotation.x = -Math.PI / 2;
    moveRing.visible = false;
    scene.add(moveRing);
    moveRingRef.current = moveRing;

    // Night Celestial Features: Stars dome and Glowing Moon
    const starCount = 380;
    const starGeometry = new THREE.BufferGeometry();
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const radius = 36 + Math.random() * 14;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(Math.random() * 0.8 + 0.15); // upper sky hemisphere
      starPositions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = radius * Math.cos(phi);
      starPositions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
    }
    starGeometry.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starMaterial = new THREE.PointsMaterial({
      // Branco quente de pergaminho, não branco frio de tela.
      color: 0xf5e6c8,
      size: 0.9,
      transparent: true,
      opacity: 0,
      sizeAttenuation: true,
      depthWrite: false,
    });
    const stars = new THREE.Points(starGeometry, starMaterial);
    stars.name = 'night_stars';
    stars.raycast = () => {};
    scene.add(stars);
    starsPointsRef.current = stars;

    // Stylized glowing Moon in night sky — lua creme quente, não azul
    const moonGeo = new THREE.SphereGeometry(1.6, 16, 16);
    const moonMat = new THREE.MeshBasicMaterial({
      color: 0xf5e6c8,
      transparent: true,
      opacity: 0,
    });
    const moon = new THREE.Mesh(moonGeo, moonMat);
    moon.position.set(-22, 28, -20);
    moon.name = 'night_moon';
    moon.raycast = () => {};
    scene.add(moon);
    moonMeshRef.current = moon;

    // Sem estradas no início (Fase 4): o vale começa selvagem — só mato,
    // relva e arbustos. Caminhos e construções surgem com a vila.

    // Permanent Nature Nodes / Facilities
    // 1. Wheat Patches (Agricultural Farm area)
    // Campo de trigo (fazenda): só existe depois da primeira moradia.
    // No início não há fazenda — o trigo é uma construção do jogador.
    const wheatPos = facilityPositionsRef.current['wheat'] || { x: -6.5, z: 4.0 };
    const wheatGroup = new THREE.Group();
    wheatGroup.position.set(wheatPos.x, getTerrainHeight(wheatPos.x, wheatPos.z), wheatPos.z);
    wheatGroup.add(createWheatPatchMesh());
    const wheatPatch2 = createWheatPatchMesh();
    wheatPatch2.position.set(2.5, 0, -1.0);
    wheatGroup.add(wheatPatch2);
    wheatGroup.name = 'facility-wheat';
    wheatGroupRef.current = wheatGroup;
    scene.add(wheatGroup);
    facilityGroupsRef.current.set('wheat', wheatGroup);

    // 2. Tree Grove (Lumberjack area)
    const woodPos = facilityPositionsRef.current['wood'] || { x: -6.0, z: -5.5 };
    const forestGroup = new THREE.Group();
    forestGroup.position.set(woodPos.x, getTerrainHeight(woodPos.x, woodPos.z), woodPos.z);
    forestGroup.add(createTreeMesh());
    const tree2 = createTreeMesh();
    tree2.position.set(1.6, 0, 1.2);
    forestGroup.add(tree2);
    const tree3 = createTreeMesh();
    tree3.position.set(-1.8, 0, 1.5);
    forestGroup.add(tree3);
    const tree4 = createTreeMesh();
    tree4.position.set(0.5, 0, -2.0);
    forestGroup.add(tree4);
    forestGroup.name = 'facility-wood';
    scene.add(forestGroup);
    facilityGroupsRef.current.set('wood', forestGroup);

    // 3. Stone Quarry (Rocks area) — fica oculta até ser descoberta (nível 2)
    const stonePos = facilityPositionsRef.current['stone'] || { x: 6.5, z: -4.5 };
    const quarryGroup = new THREE.Group();
    quarryGroup.position.set(stonePos.x, getTerrainHeight(stonePos.x, stonePos.z), stonePos.z);
    quarryGroup.add(createRockQuarryMesh());
    quarryGroup.name = 'facility-stone';
    stoneGroupRef.current = quarryGroup;
    scene.add(quarryGroup);
    facilityGroupsRef.current.set('stone', quarryGroup);

    // 4. Central Campfire
    const campPos = facilityPositionsRef.current['campfire'] || { x: 0, z: -0.8 };
    const campfire = createCampfireMesh();
    campfire.position.set(campPos.x, getTerrainHeight(campPos.x, campPos.z), campPos.z);
    campfire.name = 'facility-campfire';
    // Fagulhas, fumaça e brilho como filhos da fogueira: acompanham
    // se ela for movida e somem junto enquanto não está acesa.
    const campfireFx = createCampfireFx();
    campfire.add(campfireFx.group);
    campfireGroupRef.current = campfire;
    scene.add(campfire);
    facilityGroupsRef.current.set('campfire', campfire);

    // 5. Clay Pit (Oleiro / potter area) — fica oculta até ser descoberta (era 3)
    const clayPos = facilityPositionsRef.current['clay'] || { x: 7.0, z: 3.5 };
    const clayGroup = createClayPitMesh();
    clayGroup.position.set(clayPos.x, getTerrainHeight(clayPos.x, clayPos.z), clayPos.z);
    clayGroup.name = 'facility-clay';
    clayGroupRef.current = clayGroup;
    scene.add(clayGroup);
    facilityGroupsRef.current.set('clay', clayGroup);

    // 5b. Pilhas de madeira caída (Fase 4 — abertura): madeira solta no
    // chão para a primeira fogueira. Os aldeões as recolhem sozinhos
    // (+1); clicar numa pilha prioriza e rende +2.
    WOOD_PILE_POSITIONS.forEach((p, i) => {
      const pile = createWoodPileMesh();
      pile.position.set(p.x, getTerrainHeight(p.x, p.z), p.z);
      pile.rotation.y = i * 1.1;
      pile.name = `collectable-wood-${i}`;
      scene.add(pile);
      collectablesRef.current.set(`wood-${i}`, {
        id: `wood-${i}`,
        kind: 'woodPile',
        x: p.x,
        z: p.z,
        resource: 'wood',
        amount: WOOD_PILE_AMOUNT,
        group: pile,
      });
    });

    // 5c. Arbustos do mato (nomeados em
    // createUndergrowthVegetationGroup): só são removidos quando o
    // jogador clica para limpar a área — cada um dá 1 madeira de
    // subproduto. Nunca são alvo autônomo.
    undergrowthGroupRef.current?.traverse((child) => {
      if (child instanceof THREE.Group && child.name.startsWith('collectable-shrub-')) {
        const id = child.name.replace('collectable-shrub-', 'shrub-');
        collectablesRef.current.set(id, {
          id,
          kind: 'shrub',
          x: child.position.x,
          z: child.position.z,
          resource: 'wood',
          amount: SHRUB_CLEAR_AMOUNT,
          group: child,
        });
      }
    });

    // 6. Active Builder Site (Construtor / builder area) — só existe
    // quando o ofício de Construtor desbloqueia; no início não há nada.
    const builderPos = facilityPositionsRef.current['buildersite'] || { x: 3.0, z: 0 };
    const builderGroup = createBuilderSiteMesh();
    builderGroup.position.set(builderPos.x, getTerrainHeight(builderPos.x, builderPos.z), builderPos.z);
    builderGroup.name = 'facility-buildersite';
    builderGroupRef.current = builderGroup;
    scene.add(builderGroup);
    facilityGroupsRef.current.set('buildersite', builderGroup);

    // 7. Elder Study Altar & Table (Ancião / elder research area) — só
    // existe quando o ofício de Ancião desbloqueia.
    const elderPos = facilityPositionsRef.current['elderDesk'] || { x: -2.2, z: -2.8 };
    const elderGroup = createElderDeskMesh();
    elderGroup.position.set(elderPos.x, getTerrainHeight(elderPos.x, elderPos.z), elderPos.z);
    elderGroup.name = 'facility-elderDesk';
    elderGroupRef.current = elderGroup;
    scene.add(elderGroup);
    facilityGroupsRef.current.set('elderDesk', elderGroup);

    // 8. Guard Watchposts (Guarda / guard perimeter posts) — só existem
    // quando o ofício de Guarda desbloqueia.
    const guardPos = facilityPositionsRef.current['guardPost'] || { x: 5.5, z: 5.0 };
    const guardPost1 = createGuardPostMesh();
    guardPost1.position.set(guardPos.x, getTerrainHeight(guardPos.x, guardPos.z), guardPos.z);
    guardPost1.name = 'facility-guardPost';
    guardPost1Ref.current = guardPost1;
    scene.add(guardPost1);
    facilityGroupsRef.current.set('guardPost', guardPost1);

    const guardPost2 = createGuardPostMesh();
    guardPost2.position.set(-guardPos.x, getTerrainHeight(-guardPos.x, guardPos.z), guardPos.z);
    guardPost2.name = 'guard_node_2';
    guardPost2Ref.current = guardPost2;
    scene.add(guardPost2);

    // Olhos na escuridão (Fase 4): pares de olhos vermelhos na mata.
    // Começam invisíveis; o loop de animação mostra um par novo a cada
    // 30 minutos de jogo a partir das 19:00.
    const eyeTexture = getRedGlowTexture();
    nightEyesRef.current = NIGHT_EYE_POSITIONS.map((p, i) => {
      const pair = new THREE.Group();
      const y = getTerrainHeight(p.x, p.z) + 1.3;
      pair.position.set(p.x, y, p.z);
      pair.visible = false;
      const material = new THREE.SpriteMaterial({
        map: eyeTexture,
        color: 0xef4444,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      });
      const leftEye = new THREE.Sprite(material);
      leftEye.scale.set(0.55, 0.55, 1);
      leftEye.position.set(-0.28, 0, 0);
      const rightEye = new THREE.Sprite(material);
      rightEye.scale.set(0.55, 0.55, 1);
      rightEye.position.set(0.28, 0, 0);
      pair.add(leftEye);
      pair.add(rightEye);
      pair.name = `night-eyes-${i}`;
      scene.add(pair);
      return { group: pair, material, sprites: [leftEye, rightEye] };
    });

    // Vida no cenário (atmosfera): vaga-lumes no anel de vegetação e
    // balanço leve das copas — mata da borda e bosque do lenhador.
    // O mato rasteiro não balança: arbusto é clicável e alvo de
    // coleta, não pode se mexer debaixo do toque.
    const fireflies = createFireflies(getTerrainHeight);
    scene.add(fireflies.points);
    const swayTrees = collectSwayTrees([
      ...borderForest.children,
      ...forestGroup.children,
    ]);

    // Buildings container group
    const buildingsGroup = new THREE.Group();
    buildingsGroupRef.current = buildingsGroup;
    scene.add(buildingsGroup);

    // Resize Handler
    const handleResize = () => {
      if (!container || !renderer || !camera) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    // Animation Loop
    let animId: number;
    let clock = new THREE.Clock();
    // Cores de rascunho do clima, reutilizadas todo frame (sem alocação).
    const tintColor = new THREE.Color();
    const targetColor = new THREE.Color();

    const animate = () => {
      animId = requestAnimationFrame(animate);
      const delta = clock.getDelta();
      const time = clock.getElapsedTime();

      // Chama respirando: senos lentos dessincronizados, sem o
      // tremor rápido de antes. A luz e o brilho usam a mesma
      // tremulação (campfireFlicker), então tudo pulsa junto.
      if (campfireGroupRef.current) {
        const flame = campfireGroupRef.current.getObjectByName('flame');
        const innerFlame = campfireGroupRef.current.getObjectByName('innerFlame');
        const breathe = campfireFlicker(time);
        if (flame) {
          flame.scale.y = 1 + breathe * 0.16;
          flame.scale.x = 1 - breathe * 0.05;
          flame.scale.z = 1 - breathe * 0.05;
          flame.rotation.y = time * 0.6;
        }
        if (innerFlame) {
          innerFlame.scale.y = 1 + campfireFlicker(time + 0.7) * 0.2;
        }
      }

      // Smooth Atmospheric Lighting & Day/Night Transition
      const targetTimeOfDay = effectiveTimeOfDayRef.current;
      const targetPreset = LIGHTING_PRESETS[targetTimeOfDay];

      if (targetPreset) {
        // Clima contínuo: escuridão e tinta sazonal modulam os alvos
        // dos presets. A tinta enfraquece à noite — o breu manda.
        const hour = gameStateRef.current.gameHour ?? 6.0;
        const darkness = getDarknessFactor(hour);
        const seasonTint = getSeasonTint(gameStateRef.current.seasonIndex ?? 0);
        tintColor.setHex(seasonTint.color);
        const tintStrength = seasonTint.strength * (1 - darkness * 0.75);

        // Lerp Sky background color smoothly
        targetColor.copy(targetPreset.skyColor).lerp(tintColor, tintStrength);
        currentSkyColorRef.current.lerp(targetColor, 0.04);
        scene.background = currentSkyColorRef.current;

        // Névoa: cor do preset com tinta sazonal; densidade contínua
        // com a escuridão, fechando as bordas da clareira à noite.
        if (scene.fog && scene.fog instanceof THREE.FogExp2) {
          targetColor.copy(targetPreset.fogColor).lerp(tintColor, tintStrength);
          currentFogColorRef.current.lerp(targetColor, 0.04);
          scene.fog.color.copy(currentFogColorRef.current);
          scene.fog.density = THREE.MathUtils.lerp(
            scene.fog.density,
            getFogDensity(hour),
            0.04
          );
        }

        // Lerp Ambient Light color and intensity
        if (ambientLightRef.current) {
          targetColor
            .copy(targetPreset.ambientColor)
            .lerp(tintColor, tintStrength * 0.6);
          ambientLightRef.current.color.lerp(targetColor, 0.04);
          ambientLightRef.current.intensity = THREE.MathUtils.lerp(
            ambientLightRef.current.intensity,
            targetPreset.ambientIntensity,
            0.04
          );
        }

        // Lerp Directional Light (Sun/Moon) color, intensity, and orbit position
        if (dirLightRef.current) {
          dirLightRef.current.color.lerp(targetPreset.sunColor, 0.04);
          dirLightRef.current.intensity = THREE.MathUtils.lerp(
            dirLightRef.current.intensity,
            targetPreset.sunIntensity,
            0.04
          );

          // Calculate continuous sun/moon position in the sky based on gameHour
          const h = ((gameStateRef.current.gameHour ?? 6.0) % 24 + 24) % 24;
          let celestialPos = targetPreset.sunPos;
          if (h >= 5.5 && h < 19.5) {
            // Daytime sun arc: rises in east, reaches peak at noon (12:00), sets in west
            const sunProgress = (h - 5.5) / 14.0;
            const sunAngle = sunProgress * Math.PI;
            const sunX = -Math.cos(sunAngle) * 26;
            const sunY = Math.max(3, Math.sin(sunAngle) * 28);
            const sunZ = 12 - sunProgress * 6;
            celestialPos = new THREE.Vector3(sunX, sunY, sunZ);
          } else {
            // Nighttime moon arc
            const nightH = h >= 19.5 ? h - 19.5 : h + 4.5;
            const moonProgress = nightH / 10.0;
            const moonAngle = moonProgress * Math.PI;
            const moonX = -Math.cos(moonAngle) * 24;
            const moonY = Math.max(4, Math.sin(moonAngle) * 26);
            const moonZ = -14;
            celestialPos = new THREE.Vector3(moonX, moonY, moonZ);
          }
          dirLightRef.current.position.lerp(celestialPos, 0.03);
        }

        // Lerp Ground plane tint (com a tinta da estação por cima)
        if (groundMatRef.current) {
          targetColor
            .copy(targetPreset.groundColor)
            .lerp(tintColor, tintStrength);
          groundMatRef.current.color.lerp(targetColor, 0.04);
        }

        // Estrelas: opacidade contínua com a escuridão (fade longo no
        // entardecer) e cintilação discreta no tamanho.
        if (starsPointsRef.current) {
          starsPointsRef.current.rotation.y = time * 0.003;
          const starsMat = starsPointsRef.current.material as THREE.PointsMaterial;
          starsMat.opacity = THREE.MathUtils.lerp(
            starsMat.opacity,
            getStarsOpacity(hour),
            0.04
          );
          starsMat.size = 0.85 + 0.15 * Math.sin(time * 1.7);
          starsPointsRef.current.visible = starsMat.opacity > 0.01;
        }

        // Moon smooth fade in/out and celestial arc
        if (moonMeshRef.current) {
          const moonMat = moonMeshRef.current.material as THREE.MeshBasicMaterial;
          moonMat.opacity = THREE.MathUtils.lerp(
            moonMat.opacity,
            targetPreset.moonOpacity,
            0.04
          );
          moonMeshRef.current.visible = moonMat.opacity > 0.01;
          const h = ((gameStateRef.current.gameHour ?? 6.0) % 24 + 24) % 24;
          const nightH = h >= 19.5 ? h - 19.5 : h + 4.5;
          const moonProgress = nightH / 10.0;
          const moonAngle = moonProgress * Math.PI;
          moonMeshRef.current.position.x = -Math.cos(moonAngle) * 26;
          moonMeshRef.current.position.y = Math.sin(moonAngle) * 28 + 4;
          moonMeshRef.current.position.z = -20;
        }

        // Luz da fogueira: quente, respirando com a chama (sem
        // estrobo) e com o raio abrindo à noite — é ela que define
        // o que é seguro no escuro. De dia, presença discreta.
        if (campfireGroupRef.current) {
          const campfireLight = campfireGroupRef.current.getObjectByName(
            'campfirePointLight'
          ) as THREE.PointLight;
          if (campfireLight) {
            const targetCampfireIntensity =
              targetPreset.campfireLightIntensity *
              (1 + 0.13 * campfireFlicker(time));
            campfireLight.intensity = THREE.MathUtils.lerp(
              campfireLight.intensity,
              targetCampfireIntensity,
              0.12
            );
            campfireLight.distance = 11.5 + 2.5 * darkness;
          }
          // Fagulhas, fumaça e brilho só com a fogueira acesa
          // (o grupo some inteiro antes de acender).
          if (campfireGroupRef.current.visible) {
            campfireFx.update(delta, time, darkness);
          }
        }

        // Vaga-lumes e balanço das copas.
        fireflies.update(time, hour);
        updateSwayTrees(swayTrees, time);
      }

      // Olhos na escuridão (Fase 4): um par novo a cada 30 minutos de
      // jogo a partir das 19:00. Cada par pulsa devagar, fora de fase
      // com os outros, como se respirasse na mata — e pisca no seu
      // próprio ritmo (atmosfera), sem mudar quantos são nem quando.
      const eyeCount = getNightEyeCount(gameStateRef.current.gameHour ?? 6.0);
      nightEyesRef.current.forEach((pair, i) => {
        const visible = i < eyeCount;
        pair.group.visible = visible;
        if (visible) {
          pair.material.opacity =
            0.65 + 0.3 * Math.sin(time * 1.4 + i * 1.7);
          const openness = getNightEyeOpenness(time, i);
          pair.sprites.forEach((sprite) => {
            sprite.scale.y = 0.55 * openness;
          });
        }
      });

      // Update 3D Villagers movement and animations
      updateVillagersAnimation(delta, time);

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', handleResize);
      renderer.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Helper to recompute camera position based on angles
  const updateCameraPosition = () => {
    if (!cameraRef.current) return;
    const { theta, phi, radius } = camAngleRef.current;
    const target = camTargetRef.current;

    const x = target.x + radius * Math.sin(phi) * Math.sin(theta);
    const y = target.y + radius * Math.cos(phi);
    const z = target.z + radius * Math.sin(phi) * Math.cos(theta);

    cameraRef.current.position.set(x, y, z);
    cameraRef.current.lookAt(target);
  };

  // Desloca o alvo da câmera pelo mapa (pan), travado nos limites do
  // terreno para o jogador não se perder fora da vila.
  const clampCameraTarget = () => {
    camTargetRef.current.x = Math.max(-20, Math.min(20, camTargetRef.current.x));
    camTargetRef.current.z = Math.max(-20, Math.min(20, camTargetRef.current.z));
  };

  const panCamera = (dx: number, dy: number, speed: number) => {
    const angle = camAngleRef.current.theta;
    camTargetRef.current.x -= (Math.cos(angle) * dx - Math.sin(angle) * dy) * speed;
    camTargetRef.current.z -= (Math.sin(angle) * dx + Math.cos(angle) * dy) * speed;
    clampCameraTarget();
  };

  // 2. Synchronize Buildings in 3D Scene
  useEffect(() => {
    if (!buildingsGroupRef.current) return;
    const bg = buildingsGroupRef.current;

    // Clear old building meshes
    while (bg.children.length > 0) {
      bg.remove(bg.children[0]);
    }

    // Clear building keys from facilityGroupsRef
    ['shelter_1', 'shelter_2', 'shelter_3', 'granary', 'village_well', 'longhouse', 'ziggurat'].forEach((id) => {
      facilityGroupsRef.current.delete(id);
    });

    const { buildings, zigguratStagesCompleted } = gameState;

    const registerBuilding = (id: string, mesh: THREE.Group, fallbackPos: { x: number; z: number }) => {
      const p = facilityPositions[id] || fallbackPos;
      const y = getTerrainHeight(p.x, p.z);
      mesh.position.set(p.x, y, p.z);
      mesh.name = `facility-${id}`;
      bg.add(mesh);
      facilityGroupsRef.current.set(id, mesh);
    };

    // Starter or built huts
    const hutsCount = buildings.hut?.count || 0;
    const stoneDwellingsCount = buildings.stone_dwelling?.count || 0;

    // Main starter shelter — só existe depois que a primeira cabana ou
    // casa de pedra é construída (Fase 4: a vila começa sem nada).
    if (stoneDwellingsCount > 0) {
      registerBuilding('shelter_1', createStoneDwellingMesh(), { x: -2.8, z: -1.8 });
    } else if (hutsCount > 0) {
      registerBuilding('shelter_1', createHutMesh(), { x: -2.8, z: -1.8 });
    }

    // Additional houses
    if (hutsCount > 1 || stoneDwellingsCount > 1) {
      const hut2 = stoneDwellingsCount > 1 ? createStoneDwellingMesh() : createHutMesh();
      registerBuilding('shelter_2', hut2, { x: -2.8, z: 1.8 });
    }
    if (stoneDwellingsCount > 2) {
      const hut3 = createStoneDwellingMesh();
      registerBuilding('shelter_3', hut3, { x: 2.8, z: -2.0 });
    }

    // Granary
    if ((buildings.granary?.count || 0) > 0) {
      registerBuilding('granary', createGranaryMesh(), { x: 0, z: 4.0 });
    }

    // Well
    if ((buildings.village_well?.count || 0) > 0) {
      registerBuilding('village_well', createWellMesh(), { x: 0, z: -3.8 });
    }

    // Longhouse
    if ((buildings.longhouse?.count || 0) > 0) {
      registerBuilding('longhouse', createLonghouseMesh(), { x: 0, z: -1.0 });
    }

    // Ziggurat Monument
    if ((buildings.ziggurat?.count || 0) > 0 || zigguratStagesCompleted > 0) {
      registerBuilding('ziggurat', createZigguratMesh(Math.max(1, zigguratStagesCompleted)), { x: 0, z: -14.0 });
    }
  }, [gameState.buildings, gameState.zigguratStagesCompleted, facilityPositions]);

  // 2b. Abertura (Fase 4): a fogueira só existe na cena depois de acesa.
  // Enquanto apagada, ela some da cena e não pode ser selecionada nem
  // movida (sai de facilityGroupsRef, então o raycast não a alcança).
  useEffect(() => {
    const camp = campfireGroupRef.current;
    if (!camp) return;
    const lit = gameState.campfireLit ?? true;
    camp.visible = lit;
    if (lit) {
      facilityGroupsRef.current.set('campfire', camp);
    } else {
      facilityGroupsRef.current.delete('campfire');
    }
  }, [gameState.campfireLit]);

  // 2b. Acordar (Fase 4): quando o jogador fecha a intro, quem estava
  // desacordado (deitado) se levanta e estranha o lugar. Num save
  // antigo os aldeões já estão de pé, então nada acontece.
  useEffect(() => {
    if (!gameState.introSeen) return;
    agentsRef.current.forEach((agent) => {
      if (agent.state !== 'sleeping') return;
      agent.state = 'waking';
      agent.wakeTimer = 0;
      agent.idleSitTransition = 1;
      if (agent.wakeBubble) agent.wakeBubble.visible = true;
    });
  }, [gameState.introSeen]);

  // 2c. Descoberta de setores (Fase 4): pedreira e argila ficam ocultas
  // até serem descobertas (nível 2 e era 3). Saves antigos não têm os
  // campos — neles os setores já existiam, então contam como descobertos.
  useEffect(() => {
    const stone = stoneGroupRef.current;
    if (stone) {
      const discovered = gameState.quarryDiscovered ?? true;
      stone.visible = discovered;
      if (discovered) facilityGroupsRef.current.set('stone', stone);
      else facilityGroupsRef.current.delete('stone');
    }
    const clay = clayGroupRef.current;
    if (clay) {
      const discovered = gameState.clayDiscovered ?? true;
      clay.visible = discovered;
      if (discovered) facilityGroupsRef.current.set('clay', clay);
      else facilityGroupsRef.current.delete('clay');
    }
  }, [gameState.quarryDiscovered, gameState.clayDiscovered]);

  // 2d. Postos de trabalho construídos (Fase 4): canteiro de obras, mesa
  // do ancião e postos de guarda só existem quando o ofício desbloqueia.
  // No início não há nenhuma construção — só mato e as pilhas de madeira.
  useEffect(() => {
    const jobs = gameState.unlockedJobs ?? ['farmer', 'lumberjack'];
    const toggle = (group: THREE.Group | null, id: string, unlocked: boolean) => {
      if (!group) return;
      group.visible = unlocked;
      if (unlocked) facilityGroupsRef.current.set(id, group);
      else facilityGroupsRef.current.delete(id);
    };
    toggle(builderGroupRef.current, 'buildersite', jobs.includes('builder'));
    toggle(elderGroupRef.current, 'elderDesk', jobs.includes('elder'));
    toggle(guardPost1Ref.current, 'guardPost', jobs.includes('guard'));
    // O segundo posto é decorativo (não está em facilityGroupsRef).
    if (guardPost2Ref.current) guardPost2Ref.current.visible = jobs.includes('guard');
  }, [gameState.unlockedJobs]);

  // 2e. Fazenda (Fase 4): o campo de trigo só aparece depois da primeira
  // moradia. Sem cabana ou casa de pedra, não há fazenda — o trigo é uma
  // construção do jogador, não uma plantação selvagem no início.
  useEffect(() => {
    const wheat = wheatGroupRef.current;
    if (!wheat) return;
    const established = isFarmEstablished(gameState.buildings);
    wheat.visible = established;
    if (established) facilityGroupsRef.current.set('wheat', wheat);
    else facilityGroupsRef.current.delete('wheat');
  }, [gameState.buildings]);

  // 3. Synchronize 3D Villagers
  useEffect(() => {
    if (!sceneRef.current) return;
    const scene = sceneRef.current;
    const currentAgents = agentsRef.current;

    // Existing IDs
    const currentIds = new Set(gameState.villagers.map((v) => v.id));

    // Remove deleted agents
    currentAgents.forEach((agent, id) => {
      if (!currentIds.has(id)) {
        scene.remove(agent.rig.root);
        currentAgents.delete(id);
      }
    });

    // Add or update agents
    gameState.villagers.forEach((villager, index) => {
      let agent = currentAgents.get(villager.id);

      if (!agent) {
        const rig = createCharacterMesh(villager);
        // Starting positions near campfire for the first two villagers
        const startX = index === 0 ? -1.0 : 1.0;
        const startZ = index === 0 ? -0.5 : 0.5;
        const initialPos = new THREE.Vector3(startX, 0, startZ);

        rig.root.position.copy(initialPos);
        scene.add(rig.root);

        // Balão de conversa (escondido até o aldeão conversar).
        const chatBubble = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: getChatBubbleTexture(),
            transparent: true,
            depthWrite: false,
          })
        );
        chatBubble.scale.set(0.9, 0.9, 1);
        chatBubble.position.set(0, 2.25, 0);
        chatBubble.visible = false;
        rig.root.add(chatBubble);

        // Balão de susto (escondido até o aldeão acordar).
        const wakeBubble = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: getWakeBubbleTexture(),
            transparent: true,
            depthWrite: false,
          })
        );
        wakeBubble.scale.set(0.9, 0.9, 1);
        wakeBubble.position.set(0, 2.25, 0);
        wakeBubble.visible = false;
        rig.root.add(wakeBubble);

        agent = {
          villager,
          rig,
          pos: initialPos,
          target: initialPos.clone(),
          state: 'idle',
          collectTask: null,
          collectAutonomous: false,
          collectTimeout: 0,
          chatTargetId: null,
          chatTimer: 0,
          chatBubble,
          wakeBubble,
          wakeTimer: 0,
          workTimer: 0,
          workFaceTarget: null,
          speed: 1.8,
          idleAction: (index % 2 === 0 ? 'sway' : 'look_around') as IdleActionType,
          idleTimer: Math.random() * 2,
          idleDuration: 4.5 + Math.random() * 3.5,
          idleSitTransition: 0,
          idleLookAngle: (Math.random() - 0.5) * 1.2,
          idleSeed: index * 2.17 + Math.random() * 5,
        };
        agent.speed = 2.1;
        currentAgents.set(villager.id, agent);
        // Direct movement to assigned workplace or common area depending on work schedule
        assignAgentJobBehavior(agent, villager.job, false);
      } else {
        const jobChanged = agent.villager.job !== villager.job;
        const workStatusChanged = agent.villager.isWorking !== villager.isWorking;
        if (jobChanged) {
          setupToolForJob(agent.rig.toolSlot, villager.job);
        }
        agent.villager = villager;

        // If job changed or work status changed (starts/ends work schedule), immediately update behavior!
        if (jobChanged || workStatusChanged) {
          assignAgentJobBehavior(agent, villager.job, false);
        }
      }
    });
  }, [gameState.villagers]);

  // Synchronize 3D villagers when routine changes (e.g. dawn breakfast, noon lunch, evening dinner)
  useEffect(() => {
    if (prevRoutineRef.current !== currentRoutine) {
      prevRoutineRef.current = currentRoutine;
      agentsRef.current.forEach((agent) => {
        assignAgentJobBehavior(agent, agent.villager.job);
      });
    }
  }, [currentRoutine]);

  // Envia o aldeão para a coleta designada (pilha de madeira ou arbusto).
  const startCollectTask = (agent: VillagerAgent) => {
    if (!agent.collectTask) return;
    // O alvo fica na altura do terreno: com y=0, pilha/arbusto em
    // relevo acima do limiar de chegada (0,25) nunca era alcançado e
    // a tarefa expirava em "Não foi possível alcançar o local".
    agent.target = new THREE.Vector3(
      agent.collectTask.x,
      getTerrainHeight(agent.collectTask.x, agent.collectTask.z),
      agent.collectTask.z
    );
    agent.state = 'walking_to_collect';
    agent.rig.mealBowl.visible = false;
    // Mãos livres: pegar galho/arbusto é gesto de mão, sem ferramenta.
    agent.rig.toolSlot.visible = false;
    agent.rig.branchCarry.visible = false;
  };

  /**
   * Autonomia (decisão de Carlos, 2026-12-12): recolher madeira é
   * tarefa dos aldeões, desde o começo e antes da fogueira acesa. O
   * alvo autônomo é só a pilha de madeira livre mais próxima — nunca
   * arbusto, cuja remoção é o clique de limpar a área. Rende +1 e
   * demora 4 s; clicar numa pilha prioriza e rende +2 em 2 s.
   */
  const tryStartAutonomousCollect = (agent: VillagerAgent): boolean => {
    if (agent.collectTask) return false;
    const unavailableIds = new Set<string>();
    agentsRef.current.forEach((other) => {
      if (other !== agent && other.collectTask) {
        unavailableIds.add(other.collectTask.id);
      }
    });
    collectQueueRef.current.forEach((queued) => unavailableIds.add(queued.id));
    const nearest = selectAutonomousWoodPile(
      Array.from(collectablesRef.current.values()),
      agent.pos,
      unavailableIds
    );
    if (!nearest) return false;
    agent.collectTask = nearest;
    agent.collectAutonomous = true;
    agent.collectTimeout = 0;
    startCollectTask(agent);
    return true;
  };

  /**
   * Inteligência (Fase 4): quando os dois aldeões estão ociosos, um vai
   * até o outro conversar (balão 💬, gestos, ~6-8 s). No máximo uma
   * conversa a cada 45 s. Se há o que coletar, a conversa é só 25% das
   * vezes; se não há nada para fazer, é sempre.
   */
  const tryStartChat = (agent: VillagerAgent, time: number): boolean => {
    // Antes da fogueira, com madeira faltando, ninguém para para
    // conversar: recolher pilhas é a prioridade de sobrevivência.
    if (needsCampfireWood(gameStateRef.current)) return false;
    if (time - lastChatRef.current < 45) return false;
    const other =
      Array.from(agentsRef.current.values()).find((a) => a !== agent) ?? null;
    if (!other) return false;
    // O outro precisa estar ocioso (ou já conversando); se estiver indo
    // conversar com este, não começa outra conversa ao mesmo tempo.
    if (other.state !== 'idle' && other.state !== 'chatting') return false;
    const hasCollectables = Array.from(collectablesRef.current.values()).some(
      (collectable) => collectable.kind === 'woodPile'
    );
    if (hasCollectables && Math.random() >= 0.25) return false;
    lastChatRef.current = time;
    agent.chatTargetId = other.villager.id;
    agent.chatTimer = 0;
    agent.target = other.pos.clone();
    agent.state = 'walking_to_chat';
    agent.rig.mealBowl.visible = false;
    agent.rig.toolSlot.visible = true;
    agent.rig.branchCarry.visible = false;
    return true;
  };

  const endChat = (agent: VillagerAgent) => {
    agent.chatTargetId = null;
    agent.chatTimer = 0;
    if (agent.chatBubble) agent.chatBubble.visible = false;
    assignAgentJobBehavior(agent, agent.villager.job, false);
  };

  const assignAgentJobBehavior = (
    agent: VillagerAgent,
    job: JobType,
    forceWork: boolean = false
  ) => {
    const routine = getCelestialTimeInfo(gameStateRef.current.gameHour ?? 15.0).routine;
    const isWorking = agent.villager.isWorking ?? false;

    // Abertura (Fase 4): enquanto a intro está aberta, os dois estão
    // desacordados no chão — só se levantam quando o jogador começa.
    // Usa o ref: esta função também é chamada pelo loop de animação,
    // que guarda a primeira versão dela (gameState desatualizado).
    if (!gameStateRef.current.introSeen) {
      agent.state = 'sleeping';
      agent.rig.mealBowl.visible = false;
      agent.rig.toolSlot.visible = false;
      agent.rig.wheatCarry.visible = false;
      agent.rig.branchCarry.visible = false;
      return;
    }

    // Não interrompe o acordar: o 'waking' termina sozinho em 4 s e
    // chama esta função no final (já com o estado trocado para 'idle').
    if (agent.state === 'waking') return;

    // Qualquer troca de comportamento limpa o gesto anterior (tronco,
    // antebraços e galho na mão não ficam pendurados no próximo estado).
    resetWorkPose(agent.rig);

    // 1. SONO: não é interrompido nem pela urgência da fogueira nem
    // pela coleta designada. A tarefa fica guardada em
    // agent.collectTask e retoma na próxima designação.
    if (!forceWork && routine === 'sleep') {
      const agentKeys = Array.from(agentsRef.current.keys());
      const idx = agentKeys.indexOf(agent.villager.id);
      const angle = (idx / Math.max(1, agentKeys.length)) * Math.PI * 2 + Math.PI;
      // Ao redor da fogueira, não em cima dela (anel antigo: 1,8).
      const radius = 2.4 + Math.cos(angle * 3) * 0.3;
      agent.target = RESOURCE_NODES.campfire.clone().add(
        new THREE.Vector3(Math.cos(angle) * radius, 0, Math.sin(angle) * radius)
      );
      agent.state = 'sleeping';
      agent.rig.wheatCarry.visible = false;
      agent.rig.toolSlot.visible = false;
      agent.rig.mealBowl.visible = false;
      return;
    }

    // 2. TAREFA DE COLETA ATUAL: pilha priorizada pelo clique, arbusto
    // de limpeza de área ou pilha autônoma já assumida. Interrompe
    // refeição e ofício; só o sono (acima) a pausa.
    if (agent.collectTask) {
      startCollectTask(agent);
      return;
    }

    // 3. FILA DESIGNADA: o clique do jogador vem antes de assumir uma
    // nova pilha autônoma. Quem fica livre primeiro pega o próximo
    // objeto da fila (pilha priorizada ou arbusto para limpar).
    while (collectQueueRef.current.length > 0) {
      const next = collectQueueRef.current.shift();
      if (!next || !collectablesRef.current.has(next.id)) continue;
      agent.collectTask = next;
      agent.collectAutonomous = false;
      agent.collectTimeout = 0;
      startCollectTask(agent);
      return;
    }

    // 4. URGÊNCIA DA FOGUEIRA: apagada e faltando madeira, recolher
    // pilhas sozinho é prioridade de sobrevivência — acima de
    // refeição, conversa ociosa e do ofício normal. É assim que os
    // dois fecham as 6 madeiras do dia 1 sem clique do jogador.
    if (
      needsCampfireWood(gameStateRef.current) &&
      tryStartAutonomousCollect(agent)
    ) {
      return;
    }

    // 5. REFEIÇÕES: café, almoço e jantar ao redor da fogueira. A
    // coleta (designada ou urgente) já passou acima e interrompe a
    // refeição; ao concluir, o aldeão volta a comer se ainda for hora.
    if (
      !forceWork &&
      (routine === 'breakfast' || routine === 'lunch' || routine === 'dinner')
    ) {
      const agentKeys = Array.from(agentsRef.current.keys());
      const idx = agentKeys.indexOf(agent.villager.id);
      const angle = (idx / Math.max(1, agentKeys.length)) * Math.PI * 2;
      // Ao redor da fogueira, não em cima dela: o anel antigo (1,45)
      // deixava o aldeão com os pés no fogo.
      const radius = 2.1 + Math.sin(angle * 4) * 0.25;
      agent.target = RESOURCE_NODES.campfire.clone().add(
        new THREE.Vector3(Math.cos(angle) * radius, 0, Math.sin(angle) * radius)
      );
      agent.state = 'eating_meal';
      agent.rig.wheatCarry.visible = false;
      agent.rig.toolSlot.visible = false;
      agent.rig.mealBowl.visible = true;
      return;
    }

    // 6. VERIFICAÇÃO DE EXPEDIENTE INDIVIDUAL:
    // Se o aldeão for 'idle' OU estiver fora do seu horário de trabalho (isWorking === false):
    // Fora do expediente, NÃO deve continuar executando animação de trabalho.
    // Retorna para a área comum da vila e relaxa em comportamento idle/social existente.
    if (job === 'idle' || !isWorking) {
      agent.rig.mealBowl.visible = false;
      agent.rig.toolSlot.visible = false;
      agent.rig.wheatCarry.visible = false;

      // Posição na área comum da vila (fogueira / praça central)
      const agentKeys = Array.from(agentsRef.current.keys());
      const idx = agentKeys.indexOf(agent.villager.id);
      const angle = (idx / Math.max(1, agentKeys.length)) * Math.PI * 2;
      const radius = 2.0 + (idx % 3) * 0.45;
      agent.target = RESOURCE_NODES.campfire.clone().add(
        new THREE.Vector3(Math.cos(angle) * radius, 0, Math.sin(angle) * radius)
      );
      agent.state = 'idle';
      agent.idleTimer = 0;
      agent.idleDuration = 4.0 + Math.random() * 4.0;
      return;
    }

    // 7. HORÁRIO DE TRABALHO ATIVO (isWorking === true & job !== 'idle'):
    // Move o aldeão diretamente para a área específica da tela baseada no cargo atribuído
    agent.rig.mealBowl.visible = false;
    agent.rig.toolSlot.visible = true;
    setupToolForJob(agent.rig.toolSlot, job);

    if (job === 'farmer') {
      // 🌾 CAMPOS DE TRIGO — só existem depois da primeira moradia. Sem
      // fazenda, o agricultor fica ocioso perto da fogueira (não colhe
      // trigo invisível). A produção diária do ofício continua valendo.
      if (!isFarmEstablished(gameState.buildings)) {
        agent.target = getNodePos('campfire', { x: 0, z: 1.2 }).add(
          new THREE.Vector3((Math.random() - 0.5) * 2, 0, (Math.random() - 0.5) * 2)
        );
        agent.state = 'idle';
        agent.idleDuration = 4.0 + Math.random() * 4.0;
        agent.rig.wheatCarry.visible = false;
        return;
      }
      agent.workFaceTarget = RESOURCE_NODES.wheat.clone();
      agent.target = RESOURCE_NODES.wheat.clone().add(
        new THREE.Vector3((Math.random() - 0.5) * 2.2, 0, (Math.random() - 0.5) * 2.2)
      );
      agent.state = 'walking_to_resource';
      agent.rig.wheatCarry.visible = false;
    } else if (job === 'lumberjack') {
      // 🪵 Move para junto de uma árvore do bosque e fica de frente
      // para o tronco: o machado corta a árvore, não o ar. Os offsets
      // são os das 4 árvores do grupo do bosque.
      const treeOffsets = [
        { x: 0, z: 0 },
        { x: 1.6, z: 1.2 },
        { x: -1.8, z: 1.5 },
        { x: 0.5, z: -2.0 },
      ];
      const offset = treeOffsets[Math.floor(Math.random() * treeOffsets.length)];
      const treePos = RESOURCE_NODES.wood.clone().add(
        new THREE.Vector3(offset.x, 0, offset.z)
      );
      agent.workFaceTarget = treePos;
      // Para a ~0,9 do tronco, do lado da vila, virado para a árvore.
      const toVillage = new THREE.Vector3(-treePos.x, 0, -treePos.z).normalize();
      agent.target = treePos.clone().add(toVillage.multiplyScalar(0.9));
      agent.state = 'walking_to_resource';
      agent.rig.wheatCarry.visible = false;
    } else if (job === 'quarryman') {
      // 🪨 Move para a PEDREIRA DE ROCHAS
      agent.workFaceTarget = RESOURCE_NODES.stone.clone();
      agent.target = RESOURCE_NODES.stone.clone().add(
        new THREE.Vector3((Math.random() - 0.5) * 1.8, 0, (Math.random() - 0.5) * 1.8)
      );
      agent.state = 'walking_to_resource';
      agent.rig.wheatCarry.visible = false;
    } else if (job === 'potter') {
      // 🧱 Move para a MARGEM FLUVIAL DE ARGILA
      agent.workFaceTarget = RESOURCE_NODES.clay.clone();
      agent.target = RESOURCE_NODES.clay.clone().add(
        new THREE.Vector3((Math.random() - 0.5) * 1.8, 0, (Math.random() - 0.5) * 1.8)
      );
      agent.state = 'walking_to_resource';
      agent.rig.wheatCarry.visible = false;
    } else if (job === 'builder') {
      // 🔨 Move para o CANTEIRO DE OBRAS E ANDAIMES
      agent.workFaceTarget = RESOURCE_NODES.buildersite.clone();
      agent.target = RESOURCE_NODES.buildersite.clone().add(
        new THREE.Vector3((Math.random() - 0.5) * 1.6, 0, (Math.random() - 0.5) * 1.6)
      );
      agent.state = 'walking_to_resource';
      agent.rig.wheatCarry.visible = false;
    } else if (job === 'guard') {
      // 🛡️ Move para os POSTOS DE PATRULHA E DEFESA
      const side = Math.random() > 0.5 ? 1 : -1;
      agent.workFaceTarget = null;
      agent.target = new THREE.Vector3(5.2 * side, 0, 5.0 + (Math.random() - 0.5) * 1.5);
      agent.state = 'walking_to_resource';
      agent.rig.wheatCarry.visible = false;
    } else if (job === 'elder') {
      // 📜 Move para a MESA DE ESTUDOS E SABEDORIA
      agent.workFaceTarget = RESOURCE_NODES.elderDesk.clone();
      agent.target = RESOURCE_NODES.elderDesk.clone().add(
        new THREE.Vector3((Math.random() - 0.5) * 0.8, 0, (Math.random() - 0.5) * 0.8)
      );
      agent.state = 'walking_to_resource';
      agent.rig.wheatCarry.visible = false;
    } else {
      // 💤 Aldeão livre / desocupado: permanece no Centro / Fogueira
      agent.target = RESOURCE_NODES.campfire.clone().add(
        new THREE.Vector3((Math.random() - 0.5) * 2.8, 0, (Math.random() - 0.5) * 2.8)
      );
      agent.state = 'idle';
      agent.rig.wheatCarry.visible = false;
      agent.idleTimer = 0;
      agent.idleDuration = 4.0 + Math.random() * 4.0;
    }
  };

  // Synchronize villager pathing whenever facilities are moved
  useEffect(() => {
    agentsRef.current.forEach((agent) => {
      assignAgentJobBehavior(agent, agent.villager.job, false);
    });
  }, [facilityPositions]);

  // 4. Update Villagers Animation Frame Loop
  const updateVillagersAnimation = (delta: number, time: number) => {
    agentsRef.current.forEach((agent) => {
      const { rig, pos, target } = agent;
      const isSelected = selectedVillagerId === agent.villager.id;

      // Distance to target
      const dist = pos.distanceTo(target);
      const isMoving = dist > 0.25;

      if (isMoving) {
        // Move towards target
        const dir = target.clone().sub(pos).normalize();
        pos.x += dir.x * agent.speed * delta;
        pos.z += dir.z * agent.speed * delta;

        // Coleta designada: se o aldeão não consegue chegar (local
        // bloqueado), desiste depois de 30s em vez de andar para sempre.
        if (agent.state === 'walking_to_collect') {
          agent.collectTimeout += delta;
          if (agent.collectTimeout > 30) {
            agent.collectTask = null;
            agent.collectAutonomous = false;
            agent.collectTimeout = 0;
            setMoveToast('Não foi possível alcançar o local.');
            assignAgentJobBehavior(agent, agent.villager.job, false);
          }
        }

        // Conversa: acompanha o outro aldeão se ele estiver andando.
        if (agent.state === 'walking_to_chat' && agent.chatTargetId) {
          const partner = agentsRef.current.get(agent.chatTargetId);
          if (partner) agent.target.copy(partner.pos);
          else endChat(agent);
        }

        // Colisão: aldeões não atravessam uns aos outros nem instalações
        // e construções. Só desvia em trânsito: perto do destino, deixa
        // chegar, senão o aldeão nunca alcançaria o trabalho ou a refeição.
        if (dist > 1.2) {
          // Separação entre aldeões
          agentsRef.current.forEach((other) => {
            if (other === agent) return;
            const dx = pos.x - other.pos.x;
            const dz = pos.z - other.pos.z;
            const d = Math.hypot(dx, dz);
            const minDist = 0.9;
            if (d > 0.001 && d < minDist) {
              const push = minDist - d;
              pos.x += (dx / d) * push;
              pos.z += (dz / d) * push;
            }
          });
          // Contorno de instalações e construções. Quando o destino do
          // aldeão fica dentro da instalação (trabalho, fogueira,
          // celeiro), ele pode entrar: é para lá que ele está indo.
          facilityGroupsRef.current.forEach((_, id) => {
            const p = facilityPositionsRef.current[id];
            if (!p) return;
            const r = (DEFAULT_FACILITY_CONFIGS[id]?.radius ?? 2) + 0.5;
            const tdx = target.x - p.x;
            const tdz = target.z - p.z;
            if (Math.hypot(tdx, tdz) < r) return;
            const dx = pos.x - p.x;
            const dz = pos.z - p.z;
            const d = Math.hypot(dx, dz);
            if (d < r) {
              if (d > 0.001) {
                pos.x = p.x + (dx / d) * r;
                pos.z = p.z + (dz / d) * r;
              } else {
                pos.x = p.x + r;
              }
            }
          });
        }

        pos.y = getTerrainHeight(pos.x, pos.z);
        rig.root.position.copy(pos);

        // Rotate smoothly towards movement direction (frente do rig: +Z).
        rig.root.rotation.y = lerpFacingRotation(
          rig.root.rotation.y,
          getFacingRotation(pos, target),
          0.15
        );

        // Walking Leg & Arm Swing (Morphe stickman cartoon stride)
        // Recover from sitting if was sitting
        agent.idleSitTransition = THREE.MathUtils.lerp(agent.idleSitTransition, 0, 0.2);
        rig.root.position.y = THREE.MathUtils.lerp(rig.root.position.y, 0, 0.2);
        rig.head.rotation.set(0, 0, 0);
        rig.body.rotation.set(0, 0, 0);
        rig.leftForearm.rotation.x = -0.28;
        rig.rightForearm.rotation.x = -0.28;
        rig.branchCarry.visible = false;

        const walkFreq = 9;
        const swing = Math.sin(time * walkFreq) * 0.55;
        rig.leftLeg.rotation.x = swing;
        rig.rightLeg.rotation.x = -swing;
        rig.leftArm.rotation.x = -swing * 0.7;
        // O guarda patrulha com a lança erguida, sem balançar a mão dela.
        rig.rightArm.rotation.x =
          agent.villager.job === 'guard' && agent.state === 'walking_to_resource'
            ? -0.22
            : swing * 0.7;
        rig.leftArm.rotation.z = 0;
        rig.rightArm.rotation.z = 0;
        rig.head.position.y = 1.35 + Math.abs(Math.sin(time * walkFreq)) * 0.04;
      } else {
        // Idle / Working pose
        rig.leftLeg.rotation.x = THREE.MathUtils.lerp(rig.leftLeg.rotation.x, 0, 0.2);
        rig.rightLeg.rotation.x = THREE.MathUtils.lerp(rig.rightLeg.rotation.x, 0, 0.2);

        // Working behaviors
        if (agent.state === 'working') {
          // Se o expediente encerrou, interrompe a animação de trabalho e retorna à vila
          if (!agent.villager.isWorking) {
            assignAgentJobBehavior(agent, agent.villager.job, false);
            return;
          }

          // Recover to standing height when working
          agent.idleSitTransition = THREE.MathUtils.lerp(agent.idleSitTransition, 0, 0.2);
          rig.root.position.y = THREE.MathUtils.lerp(rig.root.position.y, 0, 0.2);
          rig.head.rotation.set(0, 0, 0);

          agent.workTimer += delta;

          // Gesto real de execução no local do recurso: machado na
          // árvore, foice no trigo, picareta na pedra, mãos na
          // argila, martelo na obra, lança na patrulha. O aldeão
          // vira para o recurso e executa o ciclo inteiro ali; o
          // recurso só aparece no fim do ciclo (carregar/depositar).
          const workNode =
            agent.workFaceTarget ??
            (agent.villager.job === 'farmer'
              ? RESOURCE_NODES.wheat
              : agent.villager.job === 'lumberjack'
                ? RESOURCE_NODES.wood
                : agent.villager.job === 'quarryman'
                  ? RESOURCE_NODES.stone
                  : agent.villager.job === 'potter'
                    ? RESOURCE_NODES.clay
                    : agent.villager.job === 'builder'
                      ? RESOURCE_NODES.buildersite
                      : agent.villager.job === 'elder'
                        ? RESOURCE_NODES.elderDesk
                        : null);
          if (workNode) {
            rig.root.rotation.y = lerpFacingRotation(
              rig.root.rotation.y,
              getFacingRotation(pos, workNode),
              0.18
            );
          } else if (agent.villager.job === 'guard') {
            // De costas para a vila, olhando para fora, em patrulha:
            // a direção fogueira -> guarda é o "para fora".
            rig.root.rotation.y = lerpFacingRotation(
              rig.root.rotation.y,
              getFacingRotation(RESOURCE_NODES.campfire, pos),
              0.12
            );
          }
          const gesture = JOB_WORK_GESTURE[agent.villager.job];
          if (gesture) {
            applyWorkGesturePose(
              rig,
              getWorkGesturePose(gesture, agent.workTimer, 4.0),
              pos.y
            );
          }

          // Finish work cycle: carry resources back to storehouse!
          if (agent.workTimer >= 4.0) {
            agent.workTimer = 0;
            if (agent.villager.job === 'farmer') {
              agent.rig.wheatCarry.visible = true;
              agent.target = RESOURCE_NODES.storage.clone();
              agent.state = 'carrying_to_storage';
              audio.playHarvest();
            } else if (agent.villager.job === 'lumberjack') {
              agent.target = RESOURCE_NODES.storage.clone();
              agent.state = 'carrying_to_storage';
              audio.playWood();
            } else if (agent.villager.job === 'quarryman') {
              agent.target = RESOURCE_NODES.storage.clone();
              agent.state = 'carrying_to_storage';
              audio.playStone();
            } else if (agent.villager.job === 'potter') {
              // A argila moldada vai para o armazenamento, como os
              // outros recursos coletados em tempo real.
              agent.target = RESOURCE_NODES.storage.clone();
              agent.state = 'carrying_to_storage';
              audio.playStone();
            } else if (agent.villager.job === 'guard') {
              // Patrulha de verdade: alterna entre os dois postos.
              agent.workTimer = 0;
              const nextSide = pos.x >= 0 ? -1 : 1;
              agent.target = new THREE.Vector3(
                5.2 * nextSide,
                0,
                5.0 + (Math.random() - 0.5) * 1.5
              );
              agent.state = 'walking_to_resource';
            } else {
              // Construtor e ancião continuam no posto, novo ciclo.
              agent.workTimer = 0;
            }
          }
        } else if (agent.state === 'carrying_to_storage') {
          // Reached storehouse / campfire
          agent.rig.wheatCarry.visible = false;
          rig.body.rotation.x = 0;

          // Deposit to storage
          // Modelo de ritmo de 30h (ver WORK_GATHER_YIELD): 1 por
          // ciclo depositado; a produção diária completa o total.
          if (agent.villager.job === 'farmer') {
            onVillagerGathersRef.current?.('food', WORK_GATHER_YIELD.food);
          } else if (agent.villager.job === 'lumberjack') {
            onVillagerGathersRef.current?.('wood', WORK_GATHER_YIELD.wood);
          } else if (agent.villager.job === 'quarryman') {
            onVillagerGathersRef.current?.('stone', WORK_GATHER_YIELD.stone);
          } else if (agent.villager.job === 'potter') {
            onVillagerGathersRef.current?.('clay', WORK_GATHER_YIELD.clay);
          }

          // Return to assigned resource area (or join meal if currently breakfast/lunch/dinner)
          assignAgentJobBehavior(agent, agent.villager.job, false);
        } else if (agent.state === 'walking_to_resource') {
          // Se o expediente encerrou no trajeto, retorna à vila
          if (!agent.villager.isWorking) {
            assignAgentJobBehavior(agent, agent.villager.job, false);
            return;
          }
          // Reached resource node -> begin working!
          agent.state = 'working';
          agent.workTimer = 0;
        } else if (agent.state === 'walking_to_collect') {
          // Chegou ao objeto designado -> começa a recolher/limpar.
          agent.state = 'collecting';
          agent.workTimer = 0;
        } else if (agent.state === 'walking_to_chat') {
          // Chegou perto do outro aldeão -> começa a conversar.
          agent.state = 'chatting';
          agent.chatTimer = 0;
          if (agent.chatBubble) agent.chatBubble.visible = true;
        } else if (agent.state === 'chatting') {
          // Conversa: olha para o outro, gesticula e balança a cabeça.
          // Termina em 6-8 s, ou se o outro for embora (refeição,
          // trabalho, sono).
          const partner = agent.chatTargetId
            ? agentsRef.current.get(agent.chatTargetId)
            : null;
          if (
            !partner ||
            (partner.state !== 'idle' &&
              partner.state !== 'chatting' &&
              partner.state !== 'walking_to_chat')
          ) {
            endChat(agent);
            return;
          }
          rig.root.rotation.y = lerpFacingRotation(
            rig.root.rotation.y,
            getFacingRotation(pos, partner.pos),
            0.12
          );
          agent.idleSitTransition = THREE.MathUtils.lerp(
            agent.idleSitTransition,
            0,
            0.2
          );
          rig.root.position.y = THREE.MathUtils.lerp(rig.root.position.y, 0, 0.2);
          rig.body.rotation.y = THREE.MathUtils.lerp(rig.body.rotation.y, 0, 0.1);
          rig.body.rotation.z = THREE.MathUtils.lerp(rig.body.rotation.z, 0, 0.1);
          // Gesto de falar: braço direito levanta e abaixa, cabeça acena.
          rig.rightArm.rotation.x = THREE.MathUtils.lerp(
            rig.rightArm.rotation.x,
            -(0.5 + Math.sin(time * 3 + agent.idleSeed) * 0.45),
            0.15
          );
          rig.rightArm.rotation.z = THREE.MathUtils.lerp(
            rig.rightArm.rotation.z,
            0.25,
            0.1
          );
          rig.leftArm.rotation.x = THREE.MathUtils.lerp(
            rig.leftArm.rotation.x,
            -0.1,
            0.1
          );
          rig.head.rotation.x = THREE.MathUtils.lerp(
            rig.head.rotation.x,
            Math.sin(time * 2 + agent.idleSeed) * 0.08,
            0.1
          );
          rig.head.rotation.y = THREE.MathUtils.lerp(rig.head.rotation.y, 0, 0.1);
          rig.body.rotation.x = THREE.MathUtils.lerp(rig.body.rotation.x, 0, 0.1);
          agent.chatTimer += delta;
          const chatDuration = 6 + (agent.idleSeed % 2);
          if (agent.chatTimer >= chatDuration) {
            endChat(agent);
            return;
          }
        } else if (agent.state === 'collecting') {
          // Recolhendo: gestos de catar galhos / arrancar o arbusto.
          // A coleta designada leva 2 s; a autônoma, 4 s (o aldeão vai
          // no ritmo dele) e rende menos — designar vale a pena.
          agent.workTimer += delta;
          const collectDuration = agent.collectAutonomous ? 4.0 : 2.0;
          // Gesto de pegar de verdade: agachar, alcançar o galho no
          // chão, fechar a mão e levantar segurando. O galho aparece
          // na mão ao levantar; o recurso só entra no fim do ciclo.
          if (agent.collectTask) {
            rig.root.rotation.y = lerpFacingRotation(
              rig.root.rotation.y,
              getFacingRotation(pos, agent.collectTask),
              0.25
            );
          }
          rig.toolSlot.visible = false;
          applyWorkGesturePose(
            rig,
            getWorkGesturePose('pickUp', agent.workTimer, collectDuration),
            pos.y
          );
          rig.branchCarry.visible = isBranchHeld(agent.workTimer, collectDuration);
          if (agent.workTimer >= collectDuration) {
            const task = agent.collectTask;
            const wasAutonomous = agent.collectAutonomous;
            agent.collectTask = null;
            agent.collectAutonomous = false;
            agent.workTimer = 0;
            rig.branchCarry.visible = false;
            if (task) {
              const yieldAmount = getCollectYield(task.kind, wasAutonomous);
              onVillagerGathersRef.current?.(task.resource, yieldAmount);
              removeCollectable(task.id);
              audio.playWood();
              // A autônoma não avisa (o contador de madeira sobe
              // sozinho); a designada mostra o ganho para o jogador.
              if (!wasAutonomous) {
                setMoveToast(
                  task.kind === 'woodPile'
                    ? `🪵 +${yieldAmount} madeiras recolhidas!`
                    : `🌿 Arbusto limpo: +${yieldAmount} madeira!`
                );
              }
            }
            // Ao ficar livre, a designação já resolve a próxima tarefa
            // na ordem certa: fila designada, urgência da fogueira
            // (próxima pilha autônoma), refeição ou ofício.
            assignAgentJobBehavior(agent, agent.villager.job, false);
          }
        } else if (agent.state === 'eating_meal') {
          // =========================================================================
          // REFEIÇÃO COLETIVA: Café ao amanhecer, Almoço ao meio-dia, Jantar à noite
          // =========================================================================
          rig.mealBowl.visible = true;
          rig.toolSlot.visible = false;
          rig.wheatCarry.visible = false;

          // Encarar a fogueira explicitamente: sem isto, a raiz fica
          // com a direção da última caminhada e o aldeão senta de
          // costas para o fogo (cabeça virada, touca para a chama).
          rig.root.rotation.y = lerpFacingRotation(
            rig.root.rotation.y,
            getFacingRotation(pos, RESOURCE_NODES.campfire),
            0.12
          );
          rig.body.rotation.y = THREE.MathUtils.lerp(rig.body.rotation.y, 0, 0.1);
          rig.body.rotation.z = THREE.MathUtils.lerp(rig.body.rotation.z, 0, 0.1);

          // Sentar confortavelmente ao redor da fogueira
          agent.idleSitTransition = THREE.MathUtils.lerp(agent.idleSitTransition, 1.0, 0.08);
          rig.root.position.y = -0.42 * agent.idleSitTransition;
          // Pitch negativo = membro para a frente (+Z). Com sinal
          // positivo, pernas/braços apontavam para trás e o aldeão
          // parecia sentado de costas, com a cabeça virada.
          rig.leftLeg.rotation.x = THREE.MathUtils.lerp(rig.leftLeg.rotation.x, -Math.PI / 2.2, 0.08);
          rig.rightLeg.rotation.x = THREE.MathUtils.lerp(rig.rightLeg.rotation.x, -Math.PI / 2.2, 0.08);
          rig.leftLeg.rotation.z = -0.12 * agent.idleSitTransition;
          rig.rightLeg.rotation.z = 0.12 * agent.idleSitTransition;

          // Segurar tigela com a mão esquerda
          rig.leftArm.rotation.x = THREE.MathUtils.lerp(rig.leftArm.rotation.x, -0.72, 0.1);
          rig.leftArm.rotation.z = -0.15;

          // Mão direita leva o alimento à boca ciclicamente
          const eatCycle = Math.sin(time * 3.2 + agent.idleSeed);
          rig.rightArm.rotation.x = THREE.MathUtils.lerp(
            rig.rightArm.rotation.x,
            -(0.75 + eatCycle * 0.45),
            0.15
          );
          rig.rightArm.rotation.z = 0.18;

          // Cabeça saboreia com movimentos suaves
          rig.head.rotation.x = THREE.MathUtils.lerp(
            rig.head.rotation.x,
            0.12 - (eatCycle > 0 ? 0.08 : -0.05),
            0.1
          );
          rig.head.rotation.y = THREE.MathUtils.lerp(
            rig.head.rotation.y,
            Math.sin(time * 0.8 + agent.idleSeed) * 0.15,
            0.05
          );
          rig.head.position.y = 1.35 + Math.sin(time * 2.2) * 0.02;
        } else if (agent.state === 'waking') {
          // =========================================================================
          // ACORDAR ASSUSTADO (Fase 4): levanta do chão desacordado,
          // estranha o lugar (olha para os lados, balão ❗) e só depois
          // volta ao comportamento normal.
          // =========================================================================
          rig.mealBowl.visible = false;
          rig.toolSlot.visible = false;
          rig.wheatCarry.visible = false;

          // Levanta já virado para a fogueira (a cabeça é que olha
          // para os lados, assustada — ver head.rotation.y abaixo).
          rig.root.rotation.y = lerpFacingRotation(
            rig.root.rotation.y,
            getFacingRotation(pos, RESOURCE_NODES.campfire),
            0.08
          );
          rig.body.rotation.y = THREE.MathUtils.lerp(rig.body.rotation.y, 0, 0.1);
          rig.body.rotation.z = THREE.MathUtils.lerp(rig.body.rotation.z, 0, 0.1);

          agent.wakeTimer += delta;
          // Levantar: 0→1 em 1,2 s (do caído ao em pé).
          const rise = Math.min(1, agent.wakeTimer / 1.2);
          agent.idleSitTransition = THREE.MathUtils.lerp(
            agent.idleSitTransition,
            1 - rise,
            0.12
          );
          rig.root.position.y = -0.42 * agent.idleSitTransition;
          rig.leftLeg.rotation.x = THREE.MathUtils.lerp(
            rig.leftLeg.rotation.x,
            -(Math.PI / 2.2) * (1 - rise),
            0.12
          );
          rig.rightLeg.rotation.x = THREE.MathUtils.lerp(
            rig.rightLeg.rotation.x,
            -(Math.PI / 2.2) * (1 - rise),
            0.12
          );
          // Braços: caídos no chão, depois meio levantados (susto).
          rig.leftArm.rotation.x = THREE.MathUtils.lerp(
            rig.leftArm.rotation.x,
            -(0.58 * (1 - rise) + 0.3 * rise),
            0.1
          );
          rig.rightArm.rotation.x = THREE.MathUtils.lerp(
            rig.rightArm.rotation.x,
            -(0.58 * (1 - rise) + 0.3 * rise),
            0.1
          );
          // Cabeça: levanta e olha para os lados, assustada.
          rig.head.rotation.x = THREE.MathUtils.lerp(
            rig.head.rotation.x,
            0.25 * (1 - rise),
            0.1
          );
          rig.head.rotation.y = Math.sin(agent.wakeTimer * 3.5) * 0.5 * rise;
          rig.head.position.y = 1.32 + rise * 0.03;
          // Dura 4 s (levantar em 1,2 s + olhar ao redor): tempo
          // suficiente para o jogador notar o susto e o balão ❗.
          if (agent.wakeTimer >= 4) {
            if (agent.wakeBubble) agent.wakeBubble.visible = false;
            // Troca o estado antes de chamar, senão a guarda do
            // 'waking' acima barraria a própria conclusão.
            agent.state = 'idle';
            assignAgentJobBehavior(agent, agent.villager.job, false);
          }
        } else if (agent.state === 'sleeping') {
          // =========================================================================
          // DESCANSO NOTURNO
          // =========================================================================
          rig.mealBowl.visible = false;
          rig.toolSlot.visible = false;
          rig.wheatCarry.visible = false;

          // Descanso ao redor da fogueira, de frente para ela — não
          // com a direção herdada da caminhada até o anel de descanso.
          rig.root.rotation.y = lerpFacingRotation(
            rig.root.rotation.y,
            getFacingRotation(pos, RESOURCE_NODES.campfire),
            0.12
          );
          rig.body.rotation.y = THREE.MathUtils.lerp(rig.body.rotation.y, 0, 0.1);
          rig.body.rotation.z = THREE.MathUtils.lerp(rig.body.rotation.z, 0, 0.1);
          rig.head.rotation.y = THREE.MathUtils.lerp(rig.head.rotation.y, 0, 0.08);
          rig.head.rotation.z = THREE.MathUtils.lerp(rig.head.rotation.z, 0, 0.08);

          agent.idleSitTransition = THREE.MathUtils.lerp(agent.idleSitTransition, 1.0, 0.08);
          rig.root.position.y = -0.42 * agent.idleSitTransition;
          rig.leftLeg.rotation.x = -Math.PI / 2.2;
          rig.rightLeg.rotation.x = -Math.PI / 2.2;
          rig.leftArm.rotation.x = -0.58;
          rig.rightArm.rotation.x = -0.58;
          rig.head.rotation.x = THREE.MathUtils.lerp(rig.head.rotation.x, 0.25, 0.08);
          rig.head.position.y = 1.32 + Math.sin(time * 1.4 + agent.idleSeed) * 0.02;
        } else {
          // =========================================================================
          // IDLE CYCLES SYSTEM: Sway, Look Around, Sit, Warm Hands, Scratch Head
          // =========================================================================
          agent.idleTimer += delta;

          // Transition to next idle activity
          if (agent.idleTimer >= agent.idleDuration) {
            agent.idleTimer = 0;

            // Inteligência (Fase 4): o aldeão ocioso não fica só
            // sentado — conversa com o outro ou vai recolher sozinho
            // o que falta na vila. Se começar um dos dois, o ciclo
            // ocioso termina aqui (o estado muda e o próximo frame já
            // executa a nova tarefa).
            if (tryStartChat(agent, time) || tryStartAutonomousCollect(agent)) {
              return;
            }

            agent.idleDuration = 4.5 + Math.random() * 4.0;

            const distToFire = pos.distanceTo(RESOURCE_NODES.campfire);
            const rand = Math.random();

            if (distToFire < 3.2) {
              // High chance to sit or warm hands near the campfire
              if (rand < 0.35) {
                agent.idleAction = 'sit';
              } else if (rand < 0.60) {
                agent.idleAction = 'warm_hands';
              } else if (rand < 0.80) {
                agent.idleAction = 'look_around';
                agent.idleLookAngle = (Math.random() - 0.5) * 1.3;
              } else {
                agent.idleAction = 'sway';
              }
            } else {
              // Away from campfire
              if (rand < 0.35) {
                agent.idleAction = 'look_around';
                agent.idleLookAngle = (Math.random() - 0.5) * 1.4;
              } else if (rand < 0.65) {
                agent.idleAction = 'sway';
              } else if (rand < 0.82) {
                agent.idleAction = 'scratch_head';
              } else {
                agent.idleAction = 'sit';
              }
            }

            // Small chance to walk to a new spot around the campfire (18% chance).
            // Anel, não quadrado: o sorteio antigo (±1,5 em x/z) podia mandar
            // o aldeão para o centro exato da fogueira.
            if (Math.random() < 0.18) {
              const wanderAngle = Math.random() * Math.PI * 2;
              const wanderRadius = 1.9 + Math.random() * 0.8;
              agent.target = RESOURCE_NODES.campfire.clone().add(
                new THREE.Vector3(
                  Math.cos(wanderAngle) * wanderRadius,
                  0,
                  Math.sin(wanderAngle) * wanderRadius
                )
              );
            }
          }

          // Ocioso na área comum: o corpo encara a fogueira. No
          // look_around é só a cabeça que desvia; sem isto, sentar /
          // aquecer as mãos herdava a direção da última caminhada e
          // o aldeão ficava de costas para o fogo.
          rig.root.rotation.y = lerpFacingRotation(
            rig.root.rotation.y,
            getFacingRotation(pos, RESOURCE_NODES.campfire),
            0.1
          );

          // Execute current idle animation behavior
          if (agent.idleAction === 'sit') {
            // Smoothly sit down on the ground
            agent.idleSitTransition = THREE.MathUtils.lerp(agent.idleSitTransition, 1.0, 0.08);
            rig.root.position.y = -0.42 * agent.idleSitTransition;

            // Fold legs forward in seated pose
            rig.leftLeg.rotation.x = THREE.MathUtils.lerp(rig.leftLeg.rotation.x, -Math.PI / 2.2, 0.08);
            rig.rightLeg.rotation.x = THREE.MathUtils.lerp(rig.rightLeg.rotation.x, -Math.PI / 2.2, 0.08);
            rig.leftLeg.rotation.z = -0.15 * agent.idleSitTransition;
            rig.rightLeg.rotation.z = 0.15 * agent.idleSitTransition;

            // Relaxed torso posture
            rig.body.rotation.x = THREE.MathUtils.lerp(rig.body.rotation.x, -0.06, 0.08);
            rig.body.rotation.y = THREE.MathUtils.lerp(rig.body.rotation.y, 0, 0.1);
            rig.body.rotation.z = THREE.MathUtils.lerp(rig.body.rotation.z, 0, 0.1);

            // Arms resting peacefully on lap/knees
            rig.leftArm.rotation.x = THREE.MathUtils.lerp(
              rig.leftArm.rotation.x,
              -(0.62 + Math.sin(time * 1.5 + agent.idleSeed) * 0.02),
              0.08
            );
            rig.rightArm.rotation.x = THREE.MathUtils.lerp(
              rig.rightArm.rotation.x,
              -(0.62 + Math.sin(time * 1.5 + agent.idleSeed) * 0.02),
              0.08
            );
            rig.leftArm.rotation.z = -0.12 * agent.idleSitTransition;
            rig.rightArm.rotation.z = 0.12 * agent.idleSitTransition;

            // Head breathing bob and subtle gaze
            rig.head.position.y = 1.35 + Math.sin(time * 2.0 + agent.idleSeed) * 0.025;
            rig.head.rotation.y = THREE.MathUtils.lerp(
              rig.head.rotation.y,
              Math.sin(time * 0.8 + agent.idleSeed) * 0.15,
              0.05
            );
            rig.head.rotation.x = THREE.MathUtils.lerp(rig.head.rotation.x, 0.08, 0.08);
            rig.head.rotation.z = THREE.MathUtils.lerp(rig.head.rotation.z, 0, 0.08);
          } else if (agent.idleAction === 'sway') {
            // Standing gentle body sway and rhythmic breathing
            agent.idleSitTransition = THREE.MathUtils.lerp(agent.idleSitTransition, 0.0, 0.1);
            rig.root.position.y = THREE.MathUtils.lerp(rig.root.position.y, 0, 0.1);
            rig.leftLeg.rotation.set(0, 0, 0);
            rig.rightLeg.rotation.set(0, 0, 0);

            // Weight shifting from left to right foot
            const swayZ = Math.sin(time * 1.3 + agent.idleSeed) * 0.045;
            rig.body.rotation.z = swayZ;
            rig.body.rotation.y = THREE.MathUtils.lerp(rig.body.rotation.y, 0, 0.1);
            rig.body.rotation.x = THREE.MathUtils.lerp(
              rig.body.rotation.x,
              Math.sin(time * 1.8 + agent.idleSeed) * 0.03,
              0.1
            );

            // Head balances with slight counter-tilt and gentle breathing
            rig.head.position.y = 1.35 + Math.sin(time * 2.2 + agent.idleSeed) * 0.03;
            rig.head.rotation.z = -swayZ * 0.6;
            rig.head.rotation.y = THREE.MathUtils.lerp(rig.head.rotation.y, 0, 0.08);
            rig.head.rotation.x = THREE.MathUtils.lerp(rig.head.rotation.x, 0, 0.08);

            // Arms dangle and sway naturally with body weight
            rig.leftArm.rotation.x = THREE.MathUtils.lerp(rig.leftArm.rotation.x, -0.06, 0.1);
            rig.rightArm.rotation.x = THREE.MathUtils.lerp(rig.rightArm.rotation.x, -0.06, 0.1);
            rig.leftArm.rotation.z = swayZ * 1.2 - 0.05;
            rig.rightArm.rotation.z = swayZ * 1.2 + 0.05;
          } else if (agent.idleAction === 'look_around') {
            // Standing looking around curiously
            agent.idleSitTransition = THREE.MathUtils.lerp(agent.idleSitTransition, 0.0, 0.1);
            rig.root.position.y = THREE.MathUtils.lerp(rig.root.position.y, 0, 0.1);
            rig.leftLeg.rotation.set(0, 0, 0);
            rig.rightLeg.rotation.set(0, 0, 0);

            const p = agent.idleTimer / agent.idleDuration;
            let lookAngle = agent.idleLookAngle;
            let pitch = 0.04;
            if (p < 0.4) {
              lookAngle = agent.idleLookAngle;
            } else if (p < 0.65) {
              lookAngle = 0;
              pitch = -0.16; // glances up towards the clouds
            } else {
              lookAngle = -agent.idleLookAngle * 0.85;
            }

            rig.head.rotation.y = THREE.MathUtils.lerp(rig.head.rotation.y, lookAngle, 0.07);
            rig.head.rotation.x = THREE.MathUtils.lerp(rig.head.rotation.x, pitch, 0.07);
            rig.head.rotation.z = THREE.MathUtils.lerp(rig.head.rotation.z, Math.sin(time * 2.0) * 0.03, 0.07);
            rig.head.position.y = 1.35 + Math.sin(time * 2.0 + agent.idleSeed) * 0.02;

            // Torso turns slightly with head
            rig.body.rotation.y = rig.head.rotation.y * 0.28;
            rig.body.rotation.x = THREE.MathUtils.lerp(rig.body.rotation.x, 0, 0.1);
            rig.body.rotation.z = THREE.MathUtils.lerp(rig.body.rotation.z, 0, 0.1);

            // One hand on hip in thoughtful observer pose
            rig.leftArm.rotation.x = THREE.MathUtils.lerp(rig.leftArm.rotation.x, -0.32, 0.08);
            rig.leftArm.rotation.z = THREE.MathUtils.lerp(rig.leftArm.rotation.z, -0.22, 0.08);
            rig.rightArm.rotation.x = THREE.MathUtils.lerp(rig.rightArm.rotation.x, -0.04, 0.08);
            rig.rightArm.rotation.z = THREE.MathUtils.lerp(rig.rightArm.rotation.z, 0.06, 0.08);
          } else if (agent.idleAction === 'warm_hands') {
            // Warming hands near the campfire heat
            agent.idleSitTransition = THREE.MathUtils.lerp(agent.idleSitTransition, 0.0, 0.1);
            rig.root.position.y = THREE.MathUtils.lerp(rig.root.position.y, 0, 0.1);
            rig.leftLeg.rotation.set(0, 0, 0);
            rig.rightLeg.rotation.set(0, 0, 0);

            // Arms extended toward fire with subtle rubbing
            rig.leftArm.rotation.x = THREE.MathUtils.lerp(rig.leftArm.rotation.x, -(0.82 + Math.sin(time * 2.5) * 0.02), 0.1);
            rig.rightArm.rotation.x = THREE.MathUtils.lerp(rig.rightArm.rotation.x, -(0.82 + Math.sin(time * 2.5) * 0.02), 0.1);
            rig.leftArm.rotation.z = THREE.MathUtils.lerp(rig.leftArm.rotation.z, -0.16 + Math.sin(time * 6) * 0.025, 0.1);
            rig.rightArm.rotation.z = THREE.MathUtils.lerp(rig.rightArm.rotation.z, 0.16 - Math.sin(time * 6) * 0.025, 0.1);

            // Gentle forward torso lean into warmth
            rig.body.rotation.x = THREE.MathUtils.lerp(rig.body.rotation.x, 0.12, 0.08);
            rig.body.rotation.y = THREE.MathUtils.lerp(rig.body.rotation.y, 0, 0.08);
            rig.body.rotation.z = THREE.MathUtils.lerp(rig.body.rotation.z, 0, 0.08);

            // Head looking warmly forward/down
            rig.head.rotation.x = THREE.MathUtils.lerp(rig.head.rotation.x, 0.14, 0.08);
            rig.head.rotation.y = THREE.MathUtils.lerp(rig.head.rotation.y, 0, 0.08);
            rig.head.position.y = 1.35 + Math.sin(time * 2.2) * 0.02;
          } else if (agent.idleAction === 'scratch_head') {
            // Pondering: right hand scratches head, body relaxed
            agent.idleSitTransition = THREE.MathUtils.lerp(agent.idleSitTransition, 0.0, 0.1);
            rig.root.position.y = THREE.MathUtils.lerp(rig.root.position.y, 0, 0.1);
            rig.leftLeg.rotation.set(0, 0, 0);
            rig.rightLeg.rotation.set(0, 0, 0);

            rig.rightArm.rotation.x = THREE.MathUtils.lerp(
              rig.rightArm.rotation.x,
              -2.05 + Math.sin(time * 7 + agent.idleSeed) * 0.07,
              0.12
            );
            rig.rightArm.rotation.z = THREE.MathUtils.lerp(rig.rightArm.rotation.z, 0.42, 0.12);
            rig.leftArm.rotation.x = THREE.MathUtils.lerp(rig.leftArm.rotation.x, -0.05, 0.1);
            rig.leftArm.rotation.z = THREE.MathUtils.lerp(rig.leftArm.rotation.z, -0.06, 0.1);

            // Head tilts into the hand
            rig.head.rotation.z = THREE.MathUtils.lerp(rig.head.rotation.z, -0.14, 0.1);
            rig.head.rotation.y = THREE.MathUtils.lerp(rig.head.rotation.y, 0.12, 0.1);
            rig.head.rotation.x = THREE.MathUtils.lerp(rig.head.rotation.x, 0.06, 0.1);
            rig.head.position.y = 1.35 + Math.sin(time * 2.2 + agent.idleSeed) * 0.02;
            rig.body.rotation.set(0, 0, 0);
          }
        }
      }

      // Ensure feet stay firmly planted on undulating terrain height
      const currentGroundY = getTerrainHeight(pos.x, pos.z);
      pos.y = currentGroundY;
      const sitOffset = agent.idleSitTransition ? 0.42 * agent.idleSitTransition : 0;
      rig.root.position.set(pos.x, currentGroundY - sitOffset, pos.z);

      // Highlight selected villager with subtle head scale pulse
      if (isSelected) {
        rig.head.scale.setScalar(1.08 + Math.sin(time * 5) * 0.04);
      } else {
        rig.head.scale.setScalar(1.0);
      }
    });
  };

  // 5. Mouse / Touch Orbit Controls & Raycasting Selection
  // Dispensar as dicas no primeiro arrastar: quem já girou a cena não
  // precisa mais delas, e elas param de brigar com o botão de tarefas.
  const dismissHintsOnce = () => {
    if (!hintsVisible) return;
    markHintsSeen(typeof localStorage !== 'undefined' ? localStorage : null);
    setHintsVisible(false);
  };

  // Segurar numa instalação entra no modo mover com ela selecionada.
  // (O botão "Mover" foi removido na Fase 3.)
  const longPressTimerRef = useRef<number | null>(null);
  const longPressPosRef = useRef<{ x: number; y: number } | null>(null);
  const isMoveModeRef = useRef(isMoveMode);
  useEffect(() => {
    isMoveModeRef.current = isMoveMode;
  }, [isMoveMode]);

  const clearLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    longPressPosRef.current = null;
  };

  const pickFacilityAt = (clientX: number, clientY: number): string | null => {
    if (!mountRef.current || !sceneRef.current || !cameraRef.current) return null;
    const rect = mountRef.current.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * 2 - 1;
    const y = -((clientY - rect.top) / rect.height) * 2 + 1;
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(new THREE.Vector2(x, y), cameraRef.current);
    const facilityRoots: THREE.Object3D[] = [];
    facilityGroupsRef.current.forEach((grp) => facilityRoots.push(grp));
    const facilityHits = raycaster.intersectObjects(facilityRoots, true);
    if (facilityHits.length === 0) return null;
    let obj: THREE.Object3D | null = facilityHits[0].object;
    while (obj && !obj.name.startsWith('facility-')) obj = obj.parent;
    return obj ? obj.name.replace('facility-', '') : null;
  };

  const removeCollectable = (id: string) => {
    const item = collectablesRef.current.get(id);
    if (!item) return;
    collectablesRef.current.delete(id);
    if (item.kind === 'woodPile') {
      sceneRef.current?.remove(item.group);
    } else {
      undergrowthGroupRef.current?.remove(item.group);
    }
  };

  const pickCollectableAt = (clientX: number, clientY: number): Collectable | null => {
    if (!mountRef.current || !cameraRef.current) return null;
    const rect = mountRef.current.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * 2 - 1;
    const y = -((clientY - rect.top) / rect.height) * 2 + 1;
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(new THREE.Vector2(x, y), cameraRef.current);
    const roots: THREE.Object3D[] = [];
    collectablesRef.current.forEach((c) => roots.push(c.group));
    const hits = raycaster.intersectObjects(roots, true);
    if (hits.length === 0) return null;
    let obj: THREE.Object3D | null = hits[0].object;
    while (obj && !(obj instanceof THREE.Group && obj.name.startsWith('collectable-'))) {
      obj = obj.parent;
    }
    if (!obj) return null;
    return Array.from(collectablesRef.current.values()).find((c) => c.group === obj) ?? null;
  };

  const assignCollectTask = (collectable: Collectable) => {
    // Clicar numa pilha que um aldeão já ia recolher sozinho prioriza
    // aquela coleta: vira designada (+2 em 2 s, em vez de +1 em 4 s).
    const autonomousAgent = Array.from(agentsRef.current.values()).find(
      (a) => a.collectTask?.id === collectable.id && a.collectAutonomous
    );
    if (autonomousAgent && collectable.kind === 'woodPile') {
      autonomousAgent.collectAutonomous = false;
      setMoveToast(
        `${autonomousAgent.villager.name} vai priorizar essa pilha de madeira.`
      );
      return;
    }
    // Tocar no mesmo objeto duas vezes não duplica a tarefa.
    const alreadyAssigned = Array.from(agentsRef.current.values()).some(
      (a) => a.collectTask?.id === collectable.id
    );
    const alreadyQueued = collectQueueRef.current.some((c) => c.id === collectable.id);
    if (alreadyAssigned || alreadyQueued) {
      setMoveToast('Isso já está na fila de coleta.');
      return;
    }
    // O aldeão livre mais próximo vai recolher; se os dois já estiverem
    // coletando, o objeto entra na fila e o primeiro que terminar vai.
    const candidates: VillagerAgent[] = [];
    agentsRef.current.forEach((agent) => {
      if (!agent.collectTask) candidates.push(agent);
    });
    candidates.sort(
      (a, b) =>
        Math.hypot(a.pos.x - collectable.x, a.pos.z - collectable.z) -
        Math.hypot(b.pos.x - collectable.x, b.pos.z - collectable.z)
    );
    const best = candidates[0] ?? null;
    if (!best) {
      collectQueueRef.current.push(collectable);
      setMoveToast('Na fila: um aldeão vai recolher assim que terminar.');
      return;
    }
    best.collectTask = collectable;
    best.collectAutonomous = false;
    best.collectTimeout = 0;
    assignAgentJobBehavior(best, best.villager.job, false);
    const label = collectable.kind === 'woodPile' ? 'recolher a madeira' : 'limpar o arbusto';
    setMoveToast(`${best.villager.name} vai ${label}.`);
  };

  const startLongPress = (clientX: number, clientY: number) => {
    clearLongPress();
    longPressPosRef.current = { x: clientX, y: clientY };
    longPressTimerRef.current = window.setTimeout(() => {
      if (isMoveModeRef.current) return;
      const facilityId = pickFacilityAt(clientX, clientY);
      if (facilityId) {
        // Setor natural (bosque, pedreira, argila) não se move: avisa
        // em vez de abrir o modo mover.
        if (isFixedSector(facilityId)) {
          const cfg = DEFAULT_FACILITY_CONFIGS[facilityId];
          setMoveToast(
            `🌲 ${cfg?.name || facilityId} é um setor natural — não pode ser movido.`
          );
          return;
        }
        setIsMoveMode(true);
        setSelectedFacilityId(facilityId);
        audio.playWood();
        const cfg = DEFAULT_FACILITY_CONFIGS[facilityId];
        setMoveToast(`${cfg?.name || facilityId} selecionado. Toque no solo para reposicionar.`);
      }
    }, 600);
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    // Cliques em botões e painéis sobre a cena não giram a câmera nem
    // disparam o segurar-para-mover.
    if ((e.target as HTMLElement).tagName !== 'CANVAS') return;
    isDraggingRef.current = true;
    hasDraggedRef.current = false;
    dragStartRef.current = { x: e.clientX, y: e.clientY };
    isRightClickRef.current = e.button === 2;
    dismissHintsOnce();
    startLongPress(e.clientX, e.clientY);
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDraggingRef.current) return;
    // Arrastar cancela o segurar-para-mover.
    if (
      longPressPosRef.current &&
      Math.hypot(e.clientX - longPressPosRef.current.x, e.clientY - longPressPosRef.current.y) > 8
    ) {
      clearLongPress();
    }
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    if (Math.hypot(dx, dy) > 4) {
      hasDraggedRef.current = true;
    }
    dragStartRef.current = { x: e.clientX, y: e.clientY };

    if (isRightClickRef.current || cameraMode === 'pan') {
      // Pan camera target (botão direito do mouse ou modo mover)
      panCamera(dx, dy, 0.015);
    } else {
      // Rotate camera
      camAngleRef.current.theta -= dx * 0.007;
      camAngleRef.current.phi = Math.max(
        0.2,
        Math.min(Math.PI / 2.6, camAngleRef.current.phi - dy * 0.007)
      );
    }
    updateCameraPosition();
  };

  const handleMouseUp = (e: React.MouseEvent) => {
    isDraggingRef.current = false;
    clearLongPress();
  };

  const handleWheel = (e: React.WheelEvent) => {
    // Rolar sobre um painel (ex.: a lista de instalações) não dá zoom.
    if ((e.target as HTMLElement).tagName !== 'CANVAS') return;
    camAngleRef.current.radius = Math.max(
      5,
      Math.min(24, camAngleRef.current.radius + e.deltaY * 0.02)
    );
    updateCameraPosition();
  };

  // Touch Support (Single touch rotate, pinch zoom)
  const handleTouchStart = (e: React.TouchEvent) => {
    // Toques em botões e painéis sobre a cena não giram a câmera nem
    // disparam o segurar-para-mover.
    if ((e.target as HTMLElement).tagName !== 'CANVAS') return;
    if (e.touches.length === 1) {
      isDraggingRef.current = true;
      hasDraggedRef.current = false;
      dragStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      dismissHintsOnce();
      startLongPress(e.touches[0].clientX, e.touches[0].clientY);
    } else if (e.touches.length === 2) {
      isDraggingRef.current = false;
      clearLongPress();
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      touchStartDistRef.current = Math.hypot(dx, dy);
      touchMidRef.current = {
        x: (e.touches[0].clientX + e.touches[1].clientX) / 2,
        y: (e.touches[0].clientY + e.touches[1].clientY) / 2,
      };
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 1 && isDraggingRef.current) {
      const dx = e.touches[0].clientX - dragStartRef.current.x;
      const dy = e.touches[0].clientY - dragStartRef.current.y;
      if (Math.hypot(dx, dy) > 4) {
        hasDraggedRef.current = true;
      }
      // Arrastar cancela o segurar-para-mover.
      if (
        longPressPosRef.current &&
        Math.hypot(e.touches[0].clientX - longPressPosRef.current.x, e.touches[0].clientY - longPressPosRef.current.y) > 8
      ) {
        clearLongPress();
      }
      dragStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };

      if (cameraMode === 'pan') {
        // Modo mover: arrastar com um dedo desliza o mapa (pan).
        panCamera(dx, dy, 0.06);
      } else {
        // Modo girar: arrastar com um dedo orbita a câmera.
        camAngleRef.current.theta -= dx * 0.007;
        camAngleRef.current.phi = Math.max(
          0.2,
          Math.min(Math.PI / 2.6, camAngleRef.current.phi - dy * 0.007)
        );
      }
      updateCameraPosition();
    } else if (e.touches.length === 2 && touchStartDistRef.current !== null) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const currentDist = Math.hypot(dx, dy);
      const pinchDelta = touchStartDistRef.current - currentDist;
      touchStartDistRef.current = currentDist;

      camAngleRef.current.radius = Math.max(
        5,
        Math.min(24, camAngleRef.current.radius + pinchDelta * 0.05)
      );

      // Deslocar o mapa com dois dedos: o movimento do ponto médio entre
      // os dedos move o alvo da câmera (pan); a pinça continua dando zoom.
      const mid = {
        x: (e.touches[0].clientX + e.touches[1].clientX) / 2,
        y: (e.touches[0].clientY + e.touches[1].clientY) / 2,
      };
      if (touchMidRef.current) {
        panCamera(mid.x - touchMidRef.current.x, mid.y - touchMidRef.current.y, 0.06);
      }
      touchMidRef.current = mid;
      updateCameraPosition();
    }
  };

  const handleTouchEnd = () => {
    isDraggingRef.current = false;
    touchStartDistRef.current = null;
    touchMidRef.current = null;
    clearLongPress();
  };

  // Click on 3D objects (Raycasting)
  const handleClick = (e: React.MouseEvent) => {
    if (hasDraggedRef.current) return;
    // Cliques em botões e painéis sobre a cena não chegam à cena: sem
    // isso, o "Concluir" do modo mover borbulhava até aqui e movia a
    // construção para o ponto do solo atrás da barra (click fantasma).
    if ((e.target as HTMLElement).tagName !== 'CANVAS') return;
    if (!mountRef.current || !sceneRef.current || !cameraRef.current) return;
    const rect = mountRef.current.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(new THREE.Vector2(x, y), cameraRef.current);

    // =========================================================================
    // MOVE FACILITY MODE
    // =========================================================================
    if (isMoveMode) {
      // 1. First check if clicked on any facility or building in the scene to select it
      const facilityRoots: THREE.Object3D[] = [];
      facilityGroupsRef.current.forEach((grp) => facilityRoots.push(grp));
      const facilityHits = raycaster.intersectObjects(facilityRoots, true);
      if (facilityHits.length > 0) {
        let obj: THREE.Object3D | null = facilityHits[0].object;
        while (obj && !obj.name.startsWith('facility-')) {
          obj = obj.parent;
        }
        if (obj) {
          const clickedId = obj.name.replace('facility-', '');
          // Setor natural não se move nem pelo painel do modo mover.
          if (isFixedSector(clickedId)) {
            const cfg = DEFAULT_FACILITY_CONFIGS[clickedId];
            setMoveToast(
              `🌲 ${cfg?.name || clickedId} é um setor natural — não pode ser movido.`
            );
            return;
          }
          setSelectedFacilityId(clickedId);
          audio.playWood();
          const cfg = DEFAULT_FACILITY_CONFIGS[clickedId];
          setMoveToast(`Selecionado: ${cfg?.name || clickedId}. Clique no solo para reposicionar.`);
          return;
        }
      }

      // 2. If a facility is already selected, clicking on the ground moves it!
      if (selectedFacilityId) {
        // Só o solo conta como ponto de destino: antes, qualquer objeto
        // com altura menor que 25 valia, e a instalação caía em cima de
        // árvores, pedras e construções.
        const groundHits = raycaster.intersectObjects(sceneRef.current.children, true);
        const groundHit = groundHits.find((hit) => hit.object.name === 'ground');
        if (groundHit) {
          const newX = Math.round(Math.max(-23, Math.min(23, groundHit.point.x)) * 10) / 10;
          const newZ = Math.round(Math.max(-23, Math.min(23, groundHit.point.z)) * 10) / 10;

          // Não colocar sobre outra instalação ou construção existente.
          const blockedBy = findPlacementBlocker(
            newX,
            newZ,
            selectedFacilityId,
            facilityPositions,
            Array.from(facilityGroupsRef.current.keys()),
          );
          if (blockedBy) {
            const blockerCfg = DEFAULT_FACILITY_CONFIGS[blockedBy];
            setMoveToast(`⚠️ Perto demais de ${blockerCfg?.name || blockedBy}. Escolha um local livre.`);
            return;
          }

          setFacilityPositions((prev) => ({
            ...prev,
            [selectedFacilityId]: { x: newX, z: newZ },
          }));

          audio.playStone();
          const cfg = DEFAULT_FACILITY_CONFIGS[selectedFacilityId];
          setMoveToast(`✓ ${cfg?.name || selectedFacilityId} movido!`);
          return;
        }
      }
      return;
    }

    // Coleta designada (Fase 4): tocar numa pilha de madeira ou num
    // arbusto manda o aldeão livre mais próximo recolher/limpar.
    const collectable = pickCollectableAt(e.clientX, e.clientY);
    if (collectable) {
      assignCollectTask(collectable);
      return;
    }

    // Raycast character roots
    const characterObjects: THREE.Object3D[] = [];
    agentsRef.current.forEach((agent) => {
      characterObjects.push(agent.rig.root);
    });

    const intersects = raycaster.intersectObjects(characterObjects, true);
    if (intersects.length > 0) {
      // Find which villager was clicked
      let obj: THREE.Object3D | null = intersects[0].object;
      while (obj && !obj.name.startsWith('character-')) {
        obj = obj.parent;
      }
      if (obj) {
        const id = obj.name.replace('character-', '');
        const clickedVillager = gameState.villagers.find((v) => v.id === id);
        if (clickedVillager) {
          audio.playWood();
          onSelectVillager(clickedVillager);
          return;
        }
      }
    }

    // Raycast ground / nodes if a villager is already selected to command them!
    if (selectedVillagerId) {
      const groundIntersects = raycaster.intersectObjects(sceneRef.current.children, true);
      const groundHit = groundIntersects.find(
        (hit) => hit.object.name === 'ground' || hit.point.y < 0.2
      );

      if (groundHit) {
        const agent = agentsRef.current.get(selectedVillagerId);
        if (agent) {
          // Um comando manual cancela a coleta designada.
          agent.collectTask = null;
          agent.target.copy(groundHit.point);
          agent.target.y = getTerrainHeight(groundHit.point.x, groundHit.point.z);
          agent.state = 'walking_to_resource';
          audio.playWood();
        }
      }
    }
  };

  const selectedVillager = gameState.villagers.find((v) => v.id === selectedVillagerId);

  return (
    <div
      ref={mountRef}
      className="absolute inset-0 w-full h-full overflow-hidden bg-[#9FB4BD] cursor-grab active:cursor-grabbing select-none touch-none"
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onWheel={handleWheel}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onClick={handleClick}
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Modo da câmera (Fase 4): alterna arrastar com um dedo entre
          girar e deslizar o mapa. Dois dedos sempre dão zoom e pan. */}
      <button
        onClick={() =>
          setCameraMode((m) => (m === 'rotate' ? 'pan' : 'rotate'))
        }
        className="absolute bottom-24 right-3 z-20 px-2.5 py-1.5 rounded-full bg-[#FFFBF5]/95 border-2 border-[#33261D] text-[11px] font-display font-black text-[#2B1A12] shadow-lg flex items-center gap-1 cursor-pointer"
        title={
          cameraMode === 'rotate'
            ? 'Arrastar com um dedo gira a câmera. Toque para deslizar o mapa.'
            : 'Arrastar com um dedo desliza o mapa. Toque para girar a câmera.'
        }
      >
        {cameraMode === 'rotate' ? '🔄 Girar' : '✋ Mover mapa'}
      </button>

      {/* Move Facility Floating Toolbar (entra com segurar numa instalação) */}
      {isMoveMode && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-20 w-[94%] max-w-xl bg-[#FDFBF7]/95 backdrop-blur-md border-3 border-[#33261D] rounded-2xl p-3 shadow-2xl animate-in fade-in slide-in-from-top-3 pointer-events-auto">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-stone-200 pb-2 mb-2">
            <div className="flex items-center gap-2">
              <span className="text-lg">🏗️</span>
              <div>
                <h3 className="font-hand font-extrabold text-sm sm:text-base text-stone-900 leading-tight">
                  Reorganizar Instalações da Vila
                </h3>
                <p className="text-[11px] text-amber-900 font-bold">
                  {selectedFacilityId
                    ? `Selecionado: ${DEFAULT_FACILITY_CONFIGS[selectedFacilityId]?.name || selectedFacilityId}. Toque no solo 3D para reposicionar.`
                    : 'Segure numa instalação na cena para selecioná-la, ou escolha uma abaixo.'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 ml-auto">
              <button
                onClick={handleResetFacilityPositions}
                className="px-2 py-1 text-[11px] font-bold rounded-lg border border-stone-300 text-stone-700 hover:bg-stone-200 transition-colors flex items-center gap-1 cursor-pointer"
                title="Restaurar posições originais da aldeia"
              >
                <RotateCcw size={12} />
                <span>Padrão</span>
              </button>
              <button
                onClick={() => setIsMoveMode(false)}
                className="px-3 py-1 text-xs font-extrabold rounded-lg bg-[#6B7D57] text-white hover:bg-[#5A6B4A] shadow-xs transition-colors flex items-center gap-1 cursor-pointer"
              >
                <Check size={13} />
                <span>Concluir</span>
              </button>
            </div>
          </div>

          {/* Facility Chips Selection List */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 pt-0.5 scrollbar-thin">
            {availableFacilities.map((fac) => {
              const isSelected = selectedFacilityId === fac.id;
              const currentPos = facilityPositions[fac.id];
              return (
                <button
                  key={fac.id}
                  onClick={() => {
                    setSelectedFacilityId(fac.id);
                    audio.playWood();
                  }}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 whitespace-nowrap transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-[#D4A843] text-stone-950 ring-2 ring-stone-900 shadow-xs font-extrabold scale-105'
                      : 'bg-stone-100 hover:bg-[#EFE4CE] text-stone-800 border border-stone-300/80'
                  }`}
                  title={`${fac.description}${currentPos ? ` (X: ${currentPos.x}, Z: ${currentPos.z})` : ''}`}
                >
                  <span>{fac.icon}</span>
                  <span>{fac.name}</span>
                </button>
              );
            })}
          </div>

          <div className="mt-2 text-[11px] text-stone-600 flex items-center justify-between border-t border-stone-200/80 pt-1.5">
            <span className="italic">
              💡 Os aldeões atualizarão automaticamente suas rotas para o novo local!
            </span>
            {selectedFacilityId && facilityPositions[selectedFacilityId] && (
              <span className="font-mono text-[10px] text-stone-500 font-bold">
                X: {facilityPositions[selectedFacilityId].x} | Z: {facilityPositions[selectedFacilityId].z}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Floating Toast Notification */}
      {moveToast && (
        <div className="absolute top-64 left-1/2 -translate-x-1/2 z-30 bg-[#F2E8C9]/95 backdrop-blur-xs text-[#2B1A12] border-2 border-[#33261D] px-4 py-2 rounded-xl text-xs font-bold shadow-xl flex items-center gap-2 animate-in fade-in slide-in-from-top-2 pointer-events-none">
          <span>✨</span>
          <span>{moveToast}</span>
        </div>
      )}

      {/* Selected Character 3D Inspector Card */}
      {selectedVillager && (
        <div className="absolute top-16 left-3 sm:left-4 z-10 bg-[#FDFBF7] border-3 border-[#33261D] rounded-2xl p-3 shadow-xl max-w-xs animate-in fade-in slide-in-from-top-2 pointer-events-auto">
          <div className="flex items-center justify-between gap-3 border-b-2 border-stone-200 pb-2 mb-2">
            <div className="flex items-center gap-2">
              <div
                className="w-8 h-8 rounded-full border-2 border-[#33261D] flex items-center justify-center relative shadow-xs"
                style={{ backgroundColor: selectedVillager.tunicColor }}
              >
                <div className="w-3.5 h-3.5 rounded-full bg-white border border-[#33261D]"></div>
              </div>
              <div>
                <h4 className="font-hand font-extrabold text-base text-stone-900 leading-tight">
                  {selectedVillager.name}
                </h4>
                <p className="text-[11px] text-amber-900 font-bold">
                  Ofício: {selectedVillager.job.toUpperCase()}
                </p>
              </div>
            </div>

            <button
              onClick={() => onSelectVillager(null)}
              className="text-stone-400 hover:text-stone-700 font-bold text-xs p-1 cursor-pointer"
            >
              ✕
            </button>
          </div>

          {/* Health & Alimentation Status */}
          <div className="space-y-1 mb-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-stone-700 flex items-center gap-1">
                ❤️ Vida:
              </span>
              <span className="font-mono font-bold text-stone-900">
                {selectedVillager.health ?? 100}/100
              </span>
            </div>
            <div className="w-full h-1.5 bg-stone-200 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all ${
                  (selectedVillager.health ?? 100) > 50
                    ? 'bg-[#7A8B6F]'
                    : (selectedVillager.health ?? 100) > 25
                    ? 'bg-[#C9A227]'
                    : 'bg-[#B0563A]'
                }`}
                style={{ width: `${selectedVillager.health ?? 100}%` }}
              ></div>
            </div>

            <div className="flex items-center justify-between text-[11px] pt-1">
              <span className="text-stone-600">Alimentação:</span>
              <span
                className={`font-bold ${
                  selectedVillager.isFed !== false ? 'text-[#55684A]' : 'text-[#A84A32]'
                }`}
              >
                {selectedVillager.isFed !== false ? '🍞 Saciado' : '⚠️ Com Fome (-20 HP/turno)'}
              </span>
            </div>

            {/* Current Daily Routine / Meal Status */}
            <div className="flex items-center justify-between text-[11px] pt-1 border-t border-stone-200/80">
              <span className="text-stone-600">Rotina Atual:</span>
              <span className="font-extrabold text-amber-900 flex items-center gap-1">
                <span>{getCelestialTimeInfo(gameState.gameHour ?? 6.0).routineIcon}</span>
                <span>{getCelestialTimeInfo(gameState.gameHour ?? 6.0).routineTitle}</span>
              </span>
            </div>
          </div>

          {/* Horário Individual de Trabalho */}
          <div className="border-t border-stone-200/90 pt-2 mb-2">
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="font-bold text-stone-800 flex items-center gap-1">
                ⏱️ Horário de trabalho
              </span>
              <span
                className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                  selectedVillager.job === 'idle'
                    ? 'bg-stone-100 text-stone-500 border border-stone-200'
                    : selectedVillager.isWorking
                    ? 'bg-[#E7EADF] text-[#46543C] border border-[#A9B89A]'
                    : 'bg-amber-50 text-amber-800 border border-amber-200'
                }`}
              >
                {selectedVillager.job === 'idle'
                  ? '💤 Ocioso'
                  : selectedVillager.isWorking
                  ? '🔨 Em Expediente'
                  : '☕ Fora do Expediente'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 bg-[#F8F5EE] p-2 rounded-xl border border-stone-300/80">
              <div>
                <label className="block text-[11px] font-bold text-stone-700 mb-0.5">
                  Início:
                </label>
                <input
                  type="time"
                  value={decimalToTimeString(selectedVillager.workStart ?? 7.0)}
                  onChange={(e) => {
                    const newStart = timeStringToDecimal(e.target.value);
                    onUpdateVillagerSchedule?.(
                      selectedVillager.id,
                      newStart,
                      selectedVillager.workEnd ?? 17.0
                    );
                  }}
                  className="w-full bg-white border-2 border-stone-300 hover:border-[#C9A227] focus:border-[#A87B1F] rounded-lg px-2 py-1 text-xs font-mono font-bold text-stone-900 focus:outline-none cursor-pointer"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-stone-700 mb-0.5">
                  Fim:
                </label>
                <input
                  type="time"
                  value={decimalToTimeString(selectedVillager.workEnd ?? 17.0)}
                  onChange={(e) => {
                    const newEnd = timeStringToDecimal(e.target.value);
                    onUpdateVillagerSchedule?.(
                      selectedVillager.id,
                      selectedVillager.workStart ?? 7.0,
                      newEnd
                    );
                  }}
                  className="w-full bg-white border-2 border-stone-300 hover:border-[#C9A227] focus:border-[#A87B1F] rounded-lg px-2 py-1 text-xs font-mono font-bold text-stone-900 focus:outline-none cursor-pointer"
                />
              </div>
            </div>

            <p className="text-[10px] text-stone-500 mt-1 leading-tight">
              {selectedVillager.workStart === selectedVillager.workEnd
                ? '⚠️ Início igual ao fim: sem expediente de trabalho.'
                : selectedVillager.workStart > selectedVillager.workEnd
                ? '🌙 Turno noturno ativo (passa pela madrugada).'
                : '☀️ Turno diurno ativo.'}
            </p>
          </div>

          <p className="text-xs text-stone-600 mb-2">
            Perk: <strong className="text-stone-800">{selectedVillager.trait.name}</strong> ({selectedVillager.trait.description})
          </p>

          <p className="text-[11px] text-stone-500 italic">
            💡 Dica: Clique no chão 3D para ordenar este aldeão a se mover para aquele ponto!
          </p>
        </div>
      )}

      {/* Controls helper hint in corner — só até ser dispensada uma vez */}
      {hintsVisible && (
        <div className="absolute bottom-3 right-3 z-10 bg-[#FDFBF7]/85 backdrop-blur-xs border-2 border-[#33261D] px-3 py-1.5 rounded-xl text-[11px] font-medium text-stone-700 shadow-sm flex items-center gap-2">
          <span>🖱️ Arraste para girar</span>
          <span>·</span>
          <span>📜 Zoom</span>
          <span>·</span>
          <span>🗺️ Dois dedos deslocam o mapa</span>
          <span>·</span>
          <span>🎯 Clique nos aldeões</span>
          <button
            onClick={() => {
              markHintsSeen(typeof localStorage !== 'undefined' ? localStorage : null);
              setHintsVisible(false);
            }}
            className="ml-1 p-0.5 rounded-md text-stone-500 hover:text-stone-900 hover:bg-stone-200 cursor-pointer pointer-events-auto"
            title="Dispensar dicas"
            aria-label="Dispensar dicas"
          >
            <X size={12} />
          </button>
        </div>
      )}
    </div>
  );
};
