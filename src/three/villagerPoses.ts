import * as THREE from 'three';
import { JobType } from '../types/game';
import { ResourceNodes } from './facilities';
import {
  getFacingRotation,
  lerpFacingRotation,
  VillagerAgent,
} from './villagerAgents';

export interface VillagerPoseContext {
  resourceNodes: ResourceNodes;
  assignAgentJobBehavior: (
    agent: VillagerAgent,
    job: JobType,
    forceWork?: boolean
  ) => void;
  tryStartAutonomousCollect: (agent: VillagerAgent) => boolean;
  tryStartChat: (agent: VillagerAgent, time: number) => boolean;
  endChat: (agent: VillagerAgent) => void;
}

export function updateEatingPose(
  agent: VillagerAgent,
  delta: number,
  time: number,
  context: VillagerPoseContext
): void {
  const { rig, pos } = agent;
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
    getFacingRotation(pos, context.resourceNodes.campfire),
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
}

export function updateWakingPose(
  agent: VillagerAgent,
  delta: number,
  time: number,
  context: VillagerPoseContext
): void {
  const { rig, pos } = agent;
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
    getFacingRotation(pos, context.resourceNodes.campfire),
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
    context.assignAgentJobBehavior(agent, agent.villager.job, false);
  }
}

export function updateSleepingPose(
  agent: VillagerAgent,
  delta: number,
  time: number,
  context: VillagerPoseContext
): void {
  const { rig, pos } = agent;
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
    getFacingRotation(pos, context.resourceNodes.campfire),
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
}

/**
 * Retorna true quando o aldeão sai do ócio para conversar ou coletar:
 * nesse caso a animação principal encerra o frame dele aqui, como
 * fazia o `return` dentro do forEach original.
 */
export function updateIdlePose(
  agent: VillagerAgent,
  delta: number,
  time: number,
  context: VillagerPoseContext
): boolean {
  const { rig, pos } = agent;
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
    if (context.tryStartChat(agent, time) || context.tryStartAutonomousCollect(agent)) {
      return true;
    }

    agent.idleDuration = 4.5 + Math.random() * 4.0;

    const distToFire = pos.distanceTo(context.resourceNodes.campfire);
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
      agent.target = context.resourceNodes.campfire.clone().add(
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
    getFacingRotation(pos, context.resourceNodes.campfire),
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
  return false;
}
