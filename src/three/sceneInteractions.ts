import * as THREE from 'three';
import type {
  MouseEvent as ReactMouseEvent,
  TouchEvent as ReactTouchEvent,
  WheelEvent as ReactWheelEvent,
} from 'react';
import { GameState, JobType, Villager } from '../types/game';
import { audio } from '../utils/audio';
import { markHintsSeen } from '../utils/hints';
import {
  CameraAngle,
  CameraControls,
  rotateCameraBy,
  zoomCameraBy,
} from './cameraControls';
import { Collectable } from './collectables';
import {
  DEFAULT_FACILITY_CONFIGS,
  findPlacementBlocker,
  isFixedSector,
  ResourceNodes,
} from './facilities';
import { getTerrainHeight } from './environmentMeshes';
import { VillagerAgent } from './villagerAgents';

/**
 * Contexto de um render do componente da cena: estado e seleções são
 * os daquele render (como nas closures originais dos handlers), e os
 * refs compartilhados são os mesmos objetos.
 */
export interface SceneInteractionsContext {
  mountRef: { current: HTMLDivElement | null };
  sceneRef: { current: THREE.Scene | null };
  cameraRef: { current: THREE.PerspectiveCamera | null };
  facilityGroupsRef: { current: Map<string, THREE.Group> };
  collectablesRef: { current: Map<string, Collectable> };
  agentsRef: { current: Map<string, VillagerAgent> };
  collectQueueRef: { current: Collectable[] };
  buildingsGroupRef: { current: THREE.Group | null };
  camAngleRef: { current: CameraAngle };
  isDraggingRef: { current: boolean };
  hasDraggedRef: { current: boolean };
  dragStartRef: { current: { x: number; y: number } };
  isRightClickRef: { current: boolean };
  touchStartDistRef: { current: number | null };
  touchMidRef: { current: { x: number; y: number } | null };
  longPressTimerRef: { current: number | null };
  longPressPosRef: { current: { x: number; y: number } | null };
  isMoveModeRef: { current: boolean };
  hintsVisible: boolean;
  setHintsVisible: (visible: boolean) => void;
  isMoveMode: boolean;
  selectedFacilityId: string | null;
  setIsMoveMode: (value: boolean) => void;
  setSelectedFacilityId: (value: string | null) => void;
  setMoveToast: (message: string) => void;
  facilityPositions: Record<string, { x: number; z: number }>;
  setFacilityPositions: (
    updater: (
      prev: Record<string, { x: number; z: number }>
    ) => Record<string, { x: number; z: number }>
  ) => void;
  cameraMode: 'rotate' | 'pan';
  selectedVillagerId: string | null;
  gameState: GameState;
  resourceNodes: ResourceNodes;
  onSelectVillager: (villager: Villager | null) => void;
  assignAgentJobBehavior: (
    agent: VillagerAgent,
    job: JobType,
    forceWork?: boolean
  ) => void;
  startCollectTask: (agent: VillagerAgent) => void;
  cameraControls: CameraControls;
}

export interface SceneInteractions {
  dismissHintsOnce: () => void;
  clearLongPress: () => void;
  pickFacilityAt: (clientX: number, clientY: number) => string | null;
  pickCollectableAt: (
    clientX: number,
    clientY: number
  ) => Collectable | null;
  assignCollectTask: (collectable: Collectable) => void;
  startLongPress: (clientX: number, clientY: number) => void;
  handleMouseDown: (e: ReactMouseEvent) => void;
  handleMouseMove: (e: ReactMouseEvent) => void;
  handleMouseUp: (e: ReactMouseEvent) => void;
  handleWheel: (e: ReactWheelEvent) => void;
  handleTouchStart: (e: ReactTouchEvent) => void;
  handleTouchMove: (e: ReactTouchEvent) => void;
  handleTouchEnd: () => void;
  handleClick: (e: ReactMouseEvent) => void;
}

export function createSceneInteractions(
  context: SceneInteractionsContext
): SceneInteractions {
  // 5. Mouse / Touch Orbit Controls & Raycasting Selection
  // Dispensar as dicas no primeiro arrastar: quem já girou a cena não
  // precisa mais delas, e elas param de brigar com o botão de tarefas.
  function dismissHintsOnce(): void {
    if (!context.hintsVisible) return;
    markHintsSeen(typeof localStorage !== 'undefined' ? localStorage : null);
    context.setHintsVisible(false);
  }

  // Segurar numa instalação entra no modo mover com ela selecionada.
  // (O botão "Mover" foi removido na Fase 3.)
  function clearLongPress(): void {
    if (context.longPressTimerRef.current !== null) {
      window.clearTimeout(context.longPressTimerRef.current);
      context.longPressTimerRef.current = null;
    }
    context.longPressPosRef.current = null;
  }

  function pickFacilityAt(clientX: number, clientY: number): string | null {
    if (!context.mountRef.current || !context.sceneRef.current || !context.cameraRef.current) return null;
    const rect = context.mountRef.current.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * 2 - 1;
    const y = -((clientY - rect.top) / rect.height) * 2 + 1;
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(new THREE.Vector2(x, y), context.cameraRef.current);
    const facilityRoots: THREE.Object3D[] = [];
    context.facilityGroupsRef.current.forEach((grp) => facilityRoots.push(grp));
    const facilityHits = raycaster.intersectObjects(facilityRoots, true);
    if (facilityHits.length === 0) return null;
    let obj: THREE.Object3D | null = facilityHits[0].object;
    while (obj && !obj.name.startsWith('facility-')) obj = obj.parent;
    return obj ? obj.name.replace('facility-', '') : null;
  }

  function pickCollectableAt(clientX: number, clientY: number): Collectable | null {
    if (!context.mountRef.current || !context.cameraRef.current) return null;
    const rect = context.mountRef.current.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * 2 - 1;
    const y = -((clientY - rect.top) / rect.height) * 2 + 1;
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(new THREE.Vector2(x, y), context.cameraRef.current);
    const roots: THREE.Object3D[] = [];
    context.collectablesRef.current.forEach((c) => roots.push(c.group));
    const hits = raycaster.intersectObjects(roots, true);
    if (hits.length === 0) return null;
    let obj: THREE.Object3D | null = hits[0].object;
    while (obj && !(obj instanceof THREE.Group && obj.name.startsWith('collectable-'))) {
      obj = obj.parent;
    }
    if (!obj) return null;
    return Array.from(context.collectablesRef.current.values()).find((c) => c.group === obj) ?? null;
  }

  function assignCollectTask(collectable: Collectable): void {
    // Clicar numa pilha que um aldeão já ia recolher sozinho prioriza
    // aquela coleta: vira designada (+2 em 2 s, em vez de +1 em 4 s).
    const autonomousAgent = Array.from(context.agentsRef.current.values()).find(
      (a) => a.collectTask?.id === collectable.id && a.collectAutonomous
    );
    if (autonomousAgent && collectable.kind === 'woodPile') {
      autonomousAgent.collectAutonomous = false;
      context.setMoveToast(
        `${autonomousAgent.villager.name} vai priorizar essa pilha de madeira.`
      );
      return;
    }
    // Tocar no mesmo objeto duas vezes não duplica a tarefa.
    const alreadyAssigned = Array.from(context.agentsRef.current.values()).some(
      (a) => a.collectTask?.id === collectable.id
    );
    const alreadyQueued = context.collectQueueRef.current.some((c) => c.id === collectable.id);
    if (alreadyAssigned || alreadyQueued) {
      context.setMoveToast('Isso já está na fila de coleta.');
      return;
    }
    // O aldeão livre mais próximo vai recolher; se os dois já estiverem
    // coletando, o objeto entra na fila e o primeiro que terminar vai.
    const candidates: VillagerAgent[] = [];
    context.agentsRef.current.forEach((agent) => {
      if (!agent.collectTask) candidates.push(agent);
    });
    candidates.sort(
      (a, b) =>
        Math.hypot(a.pos.x - collectable.x, a.pos.z - collectable.z) -
        Math.hypot(b.pos.x - collectable.x, b.pos.z - collectable.z)
    );
    const best = candidates[0] ?? null;
    if (!best) {
      context.collectQueueRef.current.push(collectable);
      context.setMoveToast('Na fila: um aldeão vai recolher assim que terminar.');
      return;
    }
    best.collectTask = collectable;
    best.collectAutonomous = false;
    best.collectTimeout = 0;
    context.assignAgentJobBehavior(best, best.villager.job, false);
    const label = collectable.kind === 'woodPile' ? 'recolher a madeira' : 'limpar o arbusto';
    context.setMoveToast(`${best.villager.name} vai ${label}.`);
  }

  function startLongPress(clientX: number, clientY: number): void {
    clearLongPress();
    context.longPressPosRef.current = { x: clientX, y: clientY };
    context.longPressTimerRef.current = window.setTimeout(() => {
      if (context.isMoveModeRef.current) return;
      const facilityId = pickFacilityAt(clientX, clientY);
      if (facilityId) {
        // Setor natural (bosque, pedreira, argila) não se move: avisa
        // em vez de abrir o modo mover.
        if (isFixedSector(facilityId)) {
          const cfg = DEFAULT_FACILITY_CONFIGS[facilityId];
          context.setMoveToast(
            `🌲 ${cfg?.name || facilityId} é um setor natural — não pode ser movido.`
          );
          return;
        }
        context.setIsMoveMode(true);
        context.setSelectedFacilityId(facilityId);
        audio.playWood();
        const cfg = DEFAULT_FACILITY_CONFIGS[facilityId];
        context.setMoveToast(`${cfg?.name || facilityId} selecionado. Toque no solo para reposicionar.`);
      }
    }, 600);
  }

  function handleMouseDown(e: ReactMouseEvent): void {
    // Cliques em botões e painéis sobre a cena não giram a câmera nem
    // disparam o segurar-para-mover.
    if ((e.target as HTMLElement).tagName !== 'CANVAS') return;
    context.isDraggingRef.current = true;
    context.hasDraggedRef.current = false;
    context.dragStartRef.current = { x: e.clientX, y: e.clientY };
    context.isRightClickRef.current = e.button === 2;
    dismissHintsOnce();
    startLongPress(e.clientX, e.clientY);
  }

  function handleMouseMove(e: ReactMouseEvent): void {
    if (!context.isDraggingRef.current) return;
    // Arrastar cancela o segurar-para-mover.
    if (
      context.longPressPosRef.current &&
      Math.hypot(e.clientX - context.longPressPosRef.current.x, e.clientY - context.longPressPosRef.current.y) > 8
    ) {
      clearLongPress();
    }
    const dx = e.clientX - context.dragStartRef.current.x;
    const dy = e.clientY - context.dragStartRef.current.y;
    if (Math.hypot(dx, dy) > 4) {
      context.hasDraggedRef.current = true;
    }
    context.dragStartRef.current = { x: e.clientX, y: e.clientY };

    if (context.isRightClickRef.current || context.cameraMode === 'pan') {
      // Pan camera target (botão direito do mouse ou modo mover)
      context.cameraControls.panCamera(dx, dy, 0.015);
    } else {
      // Rotate camera
      rotateCameraBy(context.camAngleRef.current, dx, dy);
    }
    context.cameraControls.updateCameraPosition();
  }

  function handleMouseUp(e: ReactMouseEvent): void {
    context.isDraggingRef.current = false;
    clearLongPress();
  }

  function handleWheel(e: ReactWheelEvent): void {
    // Rolar sobre um painel (ex.: a lista de instalações) não dá zoom.
    if ((e.target as HTMLElement).tagName !== 'CANVAS') return;
    zoomCameraBy(context.camAngleRef.current, e.deltaY, 0.02);
    context.cameraControls.updateCameraPosition();
  }

  // Touch Support (Single touch rotate, pinch zoom)
  function handleTouchStart(e: ReactTouchEvent): void {
    // Toques em botões e painéis sobre a cena não giram a câmera nem
    // disparam o segurar-para-mover.
    if ((e.target as HTMLElement).tagName !== 'CANVAS') return;
    if (e.touches.length === 1) {
      context.isDraggingRef.current = true;
      context.hasDraggedRef.current = false;
      context.dragStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      dismissHintsOnce();
      startLongPress(e.touches[0].clientX, e.touches[0].clientY);
    } else if (e.touches.length === 2) {
      context.isDraggingRef.current = false;
      clearLongPress();
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      context.touchStartDistRef.current = Math.hypot(dx, dy);
      context.touchMidRef.current = {
        x: (e.touches[0].clientX + e.touches[1].clientX) / 2,
        y: (e.touches[0].clientY + e.touches[1].clientY) / 2,
      };
    }
  }

  function handleTouchMove(e: ReactTouchEvent): void {
    if (e.touches.length === 1 && context.isDraggingRef.current) {
      const dx = e.touches[0].clientX - context.dragStartRef.current.x;
      const dy = e.touches[0].clientY - context.dragStartRef.current.y;
      if (Math.hypot(dx, dy) > 4) {
        context.hasDraggedRef.current = true;
      }
      // Arrastar cancela o segurar-para-mover.
      if (
        context.longPressPosRef.current &&
        Math.hypot(e.touches[0].clientX - context.longPressPosRef.current.x, e.touches[0].clientY - context.longPressPosRef.current.y) > 8
      ) {
        clearLongPress();
      }
      context.dragStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };

      if (context.cameraMode === 'pan') {
        // Modo mover: arrastar com um dedo desliza o mapa (pan).
        context.cameraControls.panCamera(dx, dy, 0.06);
      } else {
        // Modo girar: arrastar com um dedo orbita a câmera.
        rotateCameraBy(context.camAngleRef.current, dx, dy);
      }
      context.cameraControls.updateCameraPosition();
    } else if (e.touches.length === 2 && context.touchStartDistRef.current !== null) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const currentDist = Math.hypot(dx, dy);
      const pinchDelta = context.touchStartDistRef.current - currentDist;
      context.touchStartDistRef.current = currentDist;

      zoomCameraBy(context.camAngleRef.current, pinchDelta, 0.05);

      // Deslocar o mapa com dois dedos: o movimento do ponto médio entre
      // os dedos move o alvo da câmera (pan); a pinça continua dando zoom.
      const mid = {
        x: (e.touches[0].clientX + e.touches[1].clientX) / 2,
        y: (e.touches[0].clientY + e.touches[1].clientY) / 2,
      };
      if (context.touchMidRef.current) {
        context.cameraControls.panCamera(mid.x - context.touchMidRef.current.x, mid.y - context.touchMidRef.current.y, 0.06);
      }
      context.touchMidRef.current = mid;
      context.cameraControls.updateCameraPosition();
    }
  }

  function handleTouchEnd(): void {
    context.isDraggingRef.current = false;
    context.touchStartDistRef.current = null;
    context.touchMidRef.current = null;
    clearLongPress();
  }

  // Click on 3D objects (Raycasting)
  function handleClick(e: ReactMouseEvent): void {
    if (context.hasDraggedRef.current) return;
    // Cliques em botões e painéis sobre a cena não chegam à cena: sem
    // isso, o "Concluir" do modo mover borbulhava até aqui e movia a
    // construção para o ponto do solo atrás da barra (click fantasma).
    if ((e.target as HTMLElement).tagName !== 'CANVAS') return;
    if (!context.mountRef.current || !context.sceneRef.current || !context.cameraRef.current) return;
    const rect = context.mountRef.current.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(new THREE.Vector2(x, y), context.cameraRef.current);

    // =========================================================================
    // MOVE FACILITY MODE
    // =========================================================================
    if (context.isMoveMode) {
      // 1. First check if clicked on any facility or building in the scene to select it
      const facilityRoots: THREE.Object3D[] = [];
      context.facilityGroupsRef.current.forEach((grp) => facilityRoots.push(grp));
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
            context.setMoveToast(
              `🌲 ${cfg?.name || clickedId} é um setor natural — não pode ser movido.`
            );
            return;
          }
          context.setSelectedFacilityId(clickedId);
          audio.playWood();
          const cfg = DEFAULT_FACILITY_CONFIGS[clickedId];
          context.setMoveToast(`Selecionado: ${cfg?.name || clickedId}. Clique no solo para reposicionar.`);
          return;
        }
      }

      // 2. If a facility is already selected, clicking on the ground moves it!
      if (context.selectedFacilityId) {
        // Só o solo conta como ponto de destino: antes, qualquer objeto
        // com altura menor que 25 valia, e a instalação caía em cima de
        // árvores, pedras e construções.
        const groundHits = raycaster.intersectObjects(context.sceneRef.current.children, true);
        const groundHit = groundHits.find((hit) => hit.object.name === 'ground');
        if (groundHit) {
          const newX = Math.round(Math.max(-23, Math.min(23, groundHit.point.x)) * 10) / 10;
          const newZ = Math.round(Math.max(-23, Math.min(23, groundHit.point.z)) * 10) / 10;

          // Não colocar sobre outra instalação ou construção existente.
          const blockedBy = findPlacementBlocker(
            newX,
            newZ,
            context.selectedFacilityId,
            context.facilityPositions,
            Array.from(context.facilityGroupsRef.current.keys()),
          );
          if (blockedBy) {
            const blockerCfg = DEFAULT_FACILITY_CONFIGS[blockedBy];
            context.setMoveToast(`⚠️ Perto demais de ${blockerCfg?.name || blockedBy}. Escolha um local livre.`);
            return;
          }

          context.setFacilityPositions((prev) => ({
            ...prev,
            [context.selectedFacilityId as string]: { x: newX, z: newZ },
          }));

          audio.playStone();
          const cfg = DEFAULT_FACILITY_CONFIGS[context.selectedFacilityId];
          context.setMoveToast(`✓ ${cfg?.name || context.selectedFacilityId} movido!`);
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
    context.agentsRef.current.forEach((agent) => {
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
        const clickedVillager = context.gameState.villagers.find((v) => v.id === id);
        if (clickedVillager) {
          audio.playWood();
          context.onSelectVillager(clickedVillager);
          return;
        }
      }
    }

    // Raycast ground / nodes if a villager is already selected to command them!
    if (context.selectedVillagerId) {
      const groundIntersects = raycaster.intersectObjects(context.sceneRef.current.children, true);
      const groundHit = groundIntersects.find(
        (hit) => hit.object.name === 'ground' || hit.point.y < 0.2
      );

      if (groundHit) {
        const agent = context.agentsRef.current.get(context.selectedVillagerId);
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
  }
  return {
    dismissHintsOnce,
    clearLongPress,
    pickFacilityAt,
    pickCollectableAt,
    assignCollectTask,
    startLongPress,
    handleMouseDown,
    handleMouseMove,
    handleMouseUp,
    handleWheel,
    handleTouchStart,
    handleTouchMove,
    handleTouchEnd,
    handleClick,
  };
}
