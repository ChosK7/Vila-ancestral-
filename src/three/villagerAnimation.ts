import * as THREE from 'three';
import { JobType } from '../types/game';
import { WORK_GATHER_YIELD } from '../game/ResourceSystem';
import { getCollectYield } from './collectables';
import { getTerrainHeight } from './environmentMeshes';
import { DEFAULT_FACILITY_CONFIGS, ResourceNodes } from './facilities';
import {
  applyWorkGesturePose,
  getFacingRotation,
  lerpFacingRotation,
  VillagerAgent,
} from './villagerAgents';
import {
  updateEatingPose,
  updateIdlePose,
  updateSleepingPose,
  updateWakingPose,
  VillagerPoseContext,
} from './villagerPoses';
import { audio } from '../utils/audio';
import {
  getWorkGesturePose,
  isBranchHeld,
  JOB_WORK_GESTURE,
} from './workGestures';

/**
 * Contexto de um render do componente da cena, pelo mesmo motivo do
 * comportamento: o loop inicial captura a primeira versão (inclusive
 * o aldeão selecionado daquele render), como no código original.
 */
export interface VillagerAnimationContext {
  agentsRef: { current: Map<string, VillagerAgent> };
  facilityGroupsRef: { current: Map<string, THREE.Group> };
  facilityPositionsRef: {
    current: Record<string, { x: number; z: number }>;
  };
  resourceNodes: ResourceNodes;
  selectedVillagerId: string | null;
  onVillagerGathersRef: {
    current:
      | ((
          resource: 'food' | 'wood' | 'stone' | 'clay',
          amount: number
        ) => void)
      | undefined;
  };
  setMoveToast: (message: string) => void;
  removeCollectable: (id: string) => void;
  assignAgentJobBehavior: (
    agent: VillagerAgent,
    job: JobType,
    forceWork?: boolean
  ) => void;
  tryStartAutonomousCollect: (agent: VillagerAgent) => boolean;
  tryStartChat: (agent: VillagerAgent, time: number) => boolean;
  endChat: (agent: VillagerAgent) => void;
}

export function createVillagerAnimation(
  context: VillagerAnimationContext
): (delta: number, time: number) => void {
  const poseContext: VillagerPoseContext = {
    resourceNodes: context.resourceNodes,
    assignAgentJobBehavior: context.assignAgentJobBehavior,
    tryStartAutonomousCollect: context.tryStartAutonomousCollect,
    tryStartChat: context.tryStartChat,
    endChat: context.endChat,
  };

  // 4. Update Villagers Animation Frame Loop
  function updateVillagersAnimation(delta: number, time: number): void {
    context.agentsRef.current.forEach((agent) => {
      const { rig, pos, target } = agent;
      const isSelected = context.selectedVillagerId === agent.villager.id;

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
            context.setMoveToast('Não foi possível alcançar o local.');
            context.assignAgentJobBehavior(agent, agent.villager.job, false);
          }
        }

        // Conversa: acompanha o outro aldeão se ele estiver andando.
        if (agent.state === 'walking_to_chat' && agent.chatTargetId) {
          const partner = context.agentsRef.current.get(agent.chatTargetId);
          if (partner) agent.target.copy(partner.pos);
          else context.endChat(agent);
        }

        // Colisão: aldeões não atravessam uns aos outros nem instalações
        // e construções. Só desvia em trânsito: perto do destino, deixa
        // chegar, senão o aldeão nunca alcançaria o trabalho ou a refeição.
        if (dist > 1.2) {
          // Separação entre aldeões
          context.agentsRef.current.forEach((other) => {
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
          context.facilityGroupsRef.current.forEach((_, id) => {
            const p = context.facilityPositionsRef.current[id];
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
            context.assignAgentJobBehavior(agent, agent.villager.job, false);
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
              ? context.resourceNodes.wheat
              : agent.villager.job === 'lumberjack'
                ? context.resourceNodes.wood
                : agent.villager.job === 'quarryman'
                  ? context.resourceNodes.stone
                  : agent.villager.job === 'potter'
                    ? context.resourceNodes.clay
                    : agent.villager.job === 'builder'
                      ? context.resourceNodes.buildersite
                      : agent.villager.job === 'elder'
                        ? context.resourceNodes.elderDesk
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
              getFacingRotation(context.resourceNodes.campfire, pos),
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
              agent.target = context.resourceNodes.storage.clone();
              agent.state = 'carrying_to_storage';
              audio.playHarvest();
            } else if (agent.villager.job === 'lumberjack') {
              agent.target = context.resourceNodes.storage.clone();
              agent.state = 'carrying_to_storage';
              audio.playWood();
            } else if (agent.villager.job === 'quarryman') {
              agent.target = context.resourceNodes.storage.clone();
              agent.state = 'carrying_to_storage';
              audio.playStone();
            } else if (agent.villager.job === 'potter') {
              // A argila moldada vai para o armazenamento, como os
              // outros recursos coletados em tempo real.
              agent.target = context.resourceNodes.storage.clone();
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
            context.onVillagerGathersRef.current?.('food', WORK_GATHER_YIELD.food);
          } else if (agent.villager.job === 'lumberjack') {
            context.onVillagerGathersRef.current?.('wood', WORK_GATHER_YIELD.wood);
          } else if (agent.villager.job === 'quarryman') {
            context.onVillagerGathersRef.current?.('stone', WORK_GATHER_YIELD.stone);
          } else if (agent.villager.job === 'potter') {
            context.onVillagerGathersRef.current?.('clay', WORK_GATHER_YIELD.clay);
          }

          // Return to assigned resource area (or join meal if currently breakfast/lunch/dinner)
          context.assignAgentJobBehavior(agent, agent.villager.job, false);
        } else if (agent.state === 'walking_to_resource') {
          // Se o expediente encerrou no trajeto, retorna à vila
          if (!agent.villager.isWorking) {
            context.assignAgentJobBehavior(agent, agent.villager.job, false);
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
            ? context.agentsRef.current.get(agent.chatTargetId)
            : null;
          if (
            !partner ||
            (partner.state !== 'idle' &&
              partner.state !== 'chatting' &&
              partner.state !== 'walking_to_chat')
          ) {
            context.endChat(agent);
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
            context.endChat(agent);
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
              context.onVillagerGathersRef.current?.(task.resource, yieldAmount);
              context.removeCollectable(task.id);
              audio.playWood();
              // A autônoma não avisa (o contador de madeira sobe
              // sozinho); a designada mostra o ganho para o jogador.
              if (!wasAutonomous) {
                context.setMoveToast(
                  task.kind === 'woodPile'
                    ? `🪵 +${yieldAmount} madeiras recolhidas!`
                    : `🌿 Arbusto limpo: +${yieldAmount} madeira!`
                );
              }
            }
            // Ao ficar livre, a designação já resolve a próxima tarefa
            // na ordem certa: fila designada, urgência da fogueira
            // (próxima pilha autônoma), refeição ou ofício.
            context.assignAgentJobBehavior(agent, agent.villager.job, false);
          }
        } else if (agent.state === 'eating_meal') {
          updateEatingPose(agent, delta, time, poseContext);
        } else if (agent.state === 'waking') {
          updateWakingPose(agent, delta, time, poseContext);
        } else if (agent.state === 'sleeping') {
          updateSleepingPose(agent, delta, time, poseContext);
        } else {
          if (updateIdlePose(agent, delta, time, poseContext)) return;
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
  }

  return updateVillagersAnimation;
}
