import * as THREE from 'three';
import { JobType, Villager } from '../types/game';
import {
  CharacterRig,
  createCharacterMesh,
  setupToolForJob,
} from './characterMesh';
import { Collectable } from './collectables';
import { WorkGesturePose } from './workGestures';

export type IdleActionType =
  | 'sway'
  | 'look_around'
  | 'sit'
  | 'warm_hands'
  | 'scratch_head';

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

/** Balão de susto ❗ (bolha branca com a exclamação) para acordar assustado. */
let wakeBubbleTexture: THREE.Texture | null = null;
export const getWakeBubbleTexture = (): THREE.Texture => {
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
export const getChatBubbleTexture = (): THREE.Texture => {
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

export interface VillagerAgent {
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
export function resetWorkPose(rig: CharacterRig): void {
  rig.body.rotation.set(0, 0, 0);
  rig.head.rotation.set(0, 0, 0);
  rig.leftArm.rotation.z = 0;
  rig.rightArm.rotation.z = 0;
  rig.leftForearm.rotation.x = -0.28;
  rig.rightForearm.rotation.x = -0.28;
  rig.branchCarry.visible = false;
}

/** Aplica uma pose de gesto de trabalho ao rig. */
export function applyWorkGesturePose(rig: CharacterRig, pose: WorkGesturePose, baseY = 0): void {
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


export interface VillagerSyncContext {
  scene: THREE.Scene;
  agentsRef: { current: Map<string, VillagerAgent> };
  villagers: Villager[];
  assignAgentJobBehavior: (
    agent: VillagerAgent,
    job: JobType,
    forceWork?: boolean
  ) => void;
}

export function syncVillagerAgents(context: VillagerSyncContext): void {
  const { scene, agentsRef, villagers, assignAgentJobBehavior } = context;
  const currentAgents = agentsRef.current;

  // Existing IDs
  const currentIds = new Set(villagers.map((v) => v.id));

  // Remove deleted agents
  currentAgents.forEach((agent, id) => {
    if (!currentIds.has(id)) {
      scene.remove(agent.rig.root);
      currentAgents.delete(id);
    }
  });

  // Add or update agents
  villagers.forEach((villager, index) => {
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
}

export function wakeSleepingAgents(
  agentsRef: { current: Map<string, VillagerAgent> }
): void {
  // 2b. Acordar (Fase 4): quando o jogador fecha a intro, quem estava
  // desacordado (deitado) se levanta e estranha o lugar. Num save
  // antigo os aldeões já estão de pé, então nada acontece.
  agentsRef.current.forEach((agent) => {
    if (agent.state !== 'sleeping') return;
    agent.state = 'waking';
    agent.wakeTimer = 0;
    agent.idleSitTransition = 1;
    if (agent.wakeBubble) agent.wakeBubble.visible = true;
  });
}
