import * as THREE from 'three';
import { GameState, JobType } from '../types/game';
import { getCelestialTimeInfo } from '../utils/timeCycle';
import { needsCampfireWood } from '../game/OpeningSystem';
import { setupToolForJob } from './characterMesh';
import { Collectable, selectAutonomousWoodPile } from './collectables';
import { getTerrainHeight } from './environmentMeshes';
import { isFarmEstablished, ResourceNodes } from './facilities';
import { resetWorkPose, VillagerAgent } from './villagerAgents';

/**
 * Contexto de um render do componente da cena. Criar o comportamento
 * por render preserva as capturas que o código já tinha: o loop de
 * animação inicial usa a primeira versão, enquanto efeitos e toques
 * usam a versão do render atual. Os refs compartilhados são os mesmos.
 */
export interface VillagerBehaviorContext {
  agentsRef: { current: Map<string, VillagerAgent> };
  collectablesRef: { current: Map<string, Collectable> };
  collectQueueRef: { current: Collectable[] };
  lastChatRef: { current: number };
  gameStateRef: { current: GameState };
  gameState: GameState;
  resourceNodes: ResourceNodes;
  getNodePos: (
    key: string,
    fallback: { x: number; z: number }
  ) => THREE.Vector3;
}

export interface VillagerBehavior {
  startCollectTask: (agent: VillagerAgent) => void;
  tryStartAutonomousCollect: (agent: VillagerAgent) => boolean;
  tryStartChat: (agent: VillagerAgent, time: number) => boolean;
  endChat: (agent: VillagerAgent) => void;
  assignAgentJobBehavior: (
    agent: VillagerAgent,
    job: JobType,
    forceWork?: boolean
  ) => void;
}

export function createVillagerBehavior(
  context: VillagerBehaviorContext
): VillagerBehavior {
  // Envia o aldeão para a coleta designada (pilha de madeira ou arbusto).
  function startCollectTask(agent: VillagerAgent): void {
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
  }

  /**
   * Autonomia (decisão de Carlos, 2026-12-12): recolher madeira é
   * tarefa dos aldeões, desde o começo e antes da fogueira acesa. O
   * alvo autônomo é só a pilha de madeira livre mais próxima — nunca
   * arbusto, cuja remoção é o clique de limpar a área. Rende +1 e
   * demora 4 s; clicar numa pilha prioriza e rende +2 em 2 s.
   */
  function tryStartAutonomousCollect(agent: VillagerAgent): boolean {
    if (agent.collectTask) return false;
    const unavailableIds = new Set<string>();
    context.agentsRef.current.forEach((other) => {
      if (other !== agent && other.collectTask) {
        unavailableIds.add(other.collectTask.id);
      }
    });
    context.collectQueueRef.current.forEach((queued) => unavailableIds.add(queued.id));
    const nearest = selectAutonomousWoodPile(
      Array.from(context.collectablesRef.current.values()),
      agent.pos,
      unavailableIds
    );
    if (!nearest) return false;
    agent.collectTask = nearest;
    agent.collectAutonomous = true;
    agent.collectTimeout = 0;
    startCollectTask(agent);
    return true;
  }

  /**
   * Inteligência (Fase 4): quando os dois aldeões estão ociosos, um vai
   * até o outro conversar (balão 💬, gestos, ~6-8 s). No máximo uma
   * conversa a cada 45 s. Se há o que coletar, a conversa é só 25% das
   * vezes; se não há nada para fazer, é sempre.
   */
  function tryStartChat(agent: VillagerAgent, time: number): boolean {
    // Antes da fogueira, com madeira faltando, ninguém para para
    // conversar: recolher pilhas é a prioridade de sobrevivência.
    if (needsCampfireWood(context.gameStateRef.current)) return false;
    if (time - context.lastChatRef.current < 45) return false;
    const other =
      Array.from(context.agentsRef.current.values()).find((a) => a !== agent) ?? null;
    if (!other) return false;
    // O outro precisa estar ocioso (ou já conversando); se estiver indo
    // conversar com este, não começa outra conversa ao mesmo tempo.
    if (other.state !== 'idle' && other.state !== 'chatting') return false;
    const hasCollectables = Array.from(context.collectablesRef.current.values()).some(
      (collectable) => collectable.kind === 'woodPile'
    );
    if (hasCollectables && Math.random() >= 0.25) return false;
    context.lastChatRef.current = time;
    agent.chatTargetId = other.villager.id;
    agent.chatTimer = 0;
    agent.target = other.pos.clone();
    agent.state = 'walking_to_chat';
    agent.rig.mealBowl.visible = false;
    agent.rig.toolSlot.visible = true;
    agent.rig.branchCarry.visible = false;
    return true;
  }

  function endChat(agent: VillagerAgent): void {
    agent.chatTargetId = null;
    agent.chatTimer = 0;
    if (agent.chatBubble) agent.chatBubble.visible = false;
    assignAgentJobBehavior(agent, agent.villager.job, false);
  }

  function assignAgentJobBehavior(
      agent: VillagerAgent,
      job: JobType,
      forceWork: boolean = false
    ): void {
    const routine = getCelestialTimeInfo(context.gameStateRef.current.gameHour ?? 15.0).routine;
    const isWorking = agent.villager.isWorking ?? false;

    // Abertura (Fase 4): enquanto a intro está aberta, os dois estão
    // desacordados no chão — só se levantam quando o jogador começa.
    // Usa o ref: esta função também é chamada pelo loop de animação,
    // que guarda a primeira versão dela (gameState desatualizado).
    if (!context.gameStateRef.current.introSeen) {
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
      const agentKeys = Array.from(context.agentsRef.current.keys());
      const idx = agentKeys.indexOf(agent.villager.id);
      const angle = (idx / Math.max(1, agentKeys.length)) * Math.PI * 2 + Math.PI;
      // Ao redor da fogueira, não em cima dela (anel antigo: 1,8).
      const radius = 2.4 + Math.cos(angle * 3) * 0.3;
      agent.target = context.resourceNodes.campfire.clone().add(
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
    while (context.collectQueueRef.current.length > 0) {
      const next = context.collectQueueRef.current.shift();
      if (!next || !context.collectablesRef.current.has(next.id)) continue;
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
      needsCampfireWood(context.gameStateRef.current) &&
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
      const agentKeys = Array.from(context.agentsRef.current.keys());
      const idx = agentKeys.indexOf(agent.villager.id);
      const angle = (idx / Math.max(1, agentKeys.length)) * Math.PI * 2;
      // Ao redor da fogueira, não em cima dela: o anel antigo (1,45)
      // deixava o aldeão com os pés no fogo.
      const radius = 2.1 + Math.sin(angle * 4) * 0.25;
      agent.target = context.resourceNodes.campfire.clone().add(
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
      const agentKeys = Array.from(context.agentsRef.current.keys());
      const idx = agentKeys.indexOf(agent.villager.id);
      const angle = (idx / Math.max(1, agentKeys.length)) * Math.PI * 2;
      const radius = 2.0 + (idx % 3) * 0.45;
      agent.target = context.resourceNodes.campfire.clone().add(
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
      if (!isFarmEstablished(context.gameState.buildings)) {
        agent.target = context.getNodePos('campfire', { x: 0, z: 1.2 }).add(
          new THREE.Vector3((Math.random() - 0.5) * 2, 0, (Math.random() - 0.5) * 2)
        );
        agent.state = 'idle';
        agent.idleDuration = 4.0 + Math.random() * 4.0;
        agent.rig.wheatCarry.visible = false;
        return;
      }
      agent.workFaceTarget = context.resourceNodes.wheat.clone();
      agent.target = context.resourceNodes.wheat.clone().add(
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
      const treePos = context.resourceNodes.wood.clone().add(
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
      agent.workFaceTarget = context.resourceNodes.stone.clone();
      agent.target = context.resourceNodes.stone.clone().add(
        new THREE.Vector3((Math.random() - 0.5) * 1.8, 0, (Math.random() - 0.5) * 1.8)
      );
      agent.state = 'walking_to_resource';
      agent.rig.wheatCarry.visible = false;
    } else if (job === 'potter') {
      // 🧱 Move para a MARGEM FLUVIAL DE ARGILA
      agent.workFaceTarget = context.resourceNodes.clay.clone();
      agent.target = context.resourceNodes.clay.clone().add(
        new THREE.Vector3((Math.random() - 0.5) * 1.8, 0, (Math.random() - 0.5) * 1.8)
      );
      agent.state = 'walking_to_resource';
      agent.rig.wheatCarry.visible = false;
    } else if (job === 'builder') {
      // 🔨 Move para o CANTEIRO DE OBRAS E ANDAIMES
      agent.workFaceTarget = context.resourceNodes.buildersite.clone();
      agent.target = context.resourceNodes.buildersite.clone().add(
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
      agent.workFaceTarget = context.resourceNodes.elderDesk.clone();
      agent.target = context.resourceNodes.elderDesk.clone().add(
        new THREE.Vector3((Math.random() - 0.5) * 0.8, 0, (Math.random() - 0.5) * 0.8)
      );
      agent.state = 'walking_to_resource';
      agent.rig.wheatCarry.visible = false;
    } else {
      // 💤 Aldeão livre / desocupado: permanece no Centro / Fogueira
      agent.target = context.resourceNodes.campfire.clone().add(
        new THREE.Vector3((Math.random() - 0.5) * 2.8, 0, (Math.random() - 0.5) * 2.8)
      );
      agent.state = 'idle';
      agent.rig.wheatCarry.visible = false;
      agent.idleTimer = 0;
      agent.idleDuration = 4.0 + Math.random() * 4.0;
    }
  }
  return {
    startCollectTask,
    tryStartAutonomousCollect,
    tryStartChat,
    endChat,
    assignAgentJobBehavior,
  };
}
