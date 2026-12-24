import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { GameState, Villager } from '../types/game';
import { DailyRoutine, getCelestialTimeInfo } from '../utils/timeCycle';
import { audio } from '../utils/audio';
import {
  loadFacilityPositions,
  saveFacilityPositions,
} from '../game/SaveSystem';
import { hasSeenHints } from '../utils/hints';
import { Collectable, createCollectableRemover } from './collectables';
import {
  createResourceNodes,
  getAvailableFacilities,
  getDefaultFacilityPositions,
  getFacilityNodePosition,
} from './facilities';
import { NightEyePair, TimeOfDay } from './sceneLighting';
import {
  syncVillagerAgents,
  VillagerAgent,
  wakeSleepingAgents,
} from './villagerAgents';
import { createCameraControls } from './cameraControls';
import { SceneOverlay } from './SceneOverlay';
import { createSceneInteractions } from './sceneInteractions';
import {
  syncBuildings,
  syncCampfireVisibility,
  syncFacilityGroupPositions,
  syncJobPostVisibility,
  syncMoveRing,
  syncSectorDiscovery,
  syncWheatFarmVisibility,
} from './facilitySceneSync';
import { setupVillageScene } from './villageSceneSetup';
import { createVillagerAnimation } from './villagerAnimation';
import { createVillagerBehavior } from './villagerBehavior';

interface ThreeVillageSceneProps {
  gameState: GameState;
  selectedVillagerId: string | null;
  onSelectVillager: (villager: Villager | null) => void;
  onVillagerGathers?: (resource: 'food' | 'wood' | 'stone' | 'clay', amount: number) => void;
  onUpdateVillagerSchedule?: (villagerId: string, workStart: number, workEnd: number) => void;
}

export const ThreeVillageScene: React.FC<ThreeVillageSceneProps> = ({
  gameState,
  selectedVillagerId,
  onSelectVillager,
  onVillagerGathers,
  onUpdateVillagerSchedule,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);

  // Facility Placement State & Storage
  const [facilityPositions, setFacilityPositions] = useState<Record<string, { x: number; z: number }>>(() =>
    loadFacilityPositions(getDefaultFacilityPositions())
  );

  const facilityPositionsRef = useRef(facilityPositions);
  useEffect(() => {
    facilityPositionsRef.current = facilityPositions;
    saveFacilityPositions(facilityPositions);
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
  const [selectedFacilityId, setSelectedFacilityId] = useState<string | null>(null);
  const [moveToast, setMoveToast] = useState<string | null>(null);

  const facilityGroupsRef = useRef<Map<string, THREE.Group>>(new Map());
  const moveRingRef = useRef<THREE.Mesh | null>(null);
  const undergrowthGroupRef = useRef<THREE.Group | null>(null);

  const availableFacilities = useMemo(
    () => getAvailableFacilities(gameState),
    [gameState.buildings, gameState.zigguratStagesCompleted, gameState.campfireLit, gameState.quarryDiscovered, gameState.clayDiscovered, gameState.unlockedJobs]
  );

  // Reset facility positions to default
  const handleResetFacilityPositions = () => {
    const initial = getDefaultFacilityPositions();
    setFacilityPositions(initial);
    saveFacilityPositions(initial);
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
    syncMoveRing({ moveRingRef, isMoveMode, selectedFacilityId, facilityPositions });
  }, [isMoveMode, selectedFacilityId, facilityPositions]);

  // Helper to obtain dynamic node position with terrain elevation
  const getNodePos = (key: string, fallback: { x: number; z: number }): THREE.Vector3 =>
    getFacilityNodePosition(facilityPositions, key, fallback);

  // Camera state refs
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const camAngleRef = useRef({ theta: Math.PI / 4, phi: Math.PI / 3.2, radius: 14 });
  const camTargetRef = useRef(new THREE.Vector3(0, 0.8, 0));
  const isDraggingRef = useRef(false);
  const hasDraggedRef = useRef(false);
  const dragStartRef = useRef({ x: 0, y: 0 });
  const isRightClickRef = useRef(false);
  const cameraControls = createCameraControls({
    cameraRef,
    camAngleRef,
    camTargetRef,
  });
  const { updateCameraPosition } = cameraControls;

  // Three.js scene refs
  const sceneRef = useRef<THREE.Scene | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const agentsRef = useRef<Map<string, VillagerAgent>>(new Map());
  const buildingsGroupRef = useRef<THREE.Group | null>(null);
  const campfireGroupRef = useRef<THREE.Group | null>(null);
  const stoneGroupRef = useRef<THREE.Group | null>(null);
  const clayGroupRef = useRef<THREE.Group | null>(null);
  const wheatGroupRef = useRef<THREE.Group | null>(null);
  const nightEyesRef = useRef<NightEyePair[]>([]);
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
  const RESOURCE_NODES = useMemo(
    () => createResourceNodes(facilityPositions),
    [facilityPositions]
  );

  const villagerBehavior = createVillagerBehavior({
    agentsRef,
    collectablesRef,
    collectQueueRef,
    lastChatRef,
    gameStateRef,
    gameState,
    resourceNodes: RESOURCE_NODES,
    getNodePos,
  });
  const {
    startCollectTask,
    tryStartAutonomousCollect,
    tryStartChat,
    endChat,
    assignAgentJobBehavior,
  } = villagerBehavior;
  const removeCollectable = createCollectableRemover({
    collectablesRef,
    sceneRef,
    undergrowthGroupRef,
  });
  const updateVillagersAnimation = createVillagerAnimation({
    agentsRef,
    facilityGroupsRef,
    facilityPositionsRef,
    resourceNodes: RESOURCE_NODES,
    selectedVillagerId,
    onVillagerGathersRef,
    setMoveToast,
    removeCollectable,
    assignAgentJobBehavior,
    tryStartAutonomousCollect,
    tryStartChat,
    endChat,
  });

  // Synchronize 3D facility groups whenever facilityPositions updates
  useEffect(() => {
    syncFacilityGroupPositions({ facilityGroupsRef, facilityPositions });
  }, [facilityPositions]);

  // 1. Initial Scene Setup
  useEffect(() => {
    return setupVillageScene({
      mountRef,
      sceneRef,
      cameraRef,
      rendererRef,
      facilityGroupsRef,
      facilityPositionsRef,
      moveRingRef,
      undergrowthGroupRef,
      wheatGroupRef,
      stoneGroupRef,
      campfireGroupRef,
      clayGroupRef,
      collectablesRef,
      builderGroupRef,
      elderGroupRef,
      guardPost1Ref,
      guardPost2Ref,
      buildingsGroupRef,
      nightEyesRef,
      ambientLightRef,
      dirLightRef,
      groundMatRef,
      moonMeshRef,
      currentSkyColorRef,
      currentFogColorRef,
      effectiveTimeOfDayRef,
      gameStateRef,
      updateCameraPosition,
      updateVillagersAnimation,
    });
  }, []);

  // 2. Synchronize Buildings in 3D Scene
  useEffect(() => {
    syncBuildings({ buildingsGroupRef, facilityGroupsRef, facilityPositions, gameState });
  }, [gameState.buildings, gameState.zigguratStagesCompleted, facilityPositions]);

  // 2b. Abertura (Fase 4): a fogueira só existe na cena depois de acesa.
  // Enquanto apagada, ela some da cena e não pode ser selecionada nem
  // movida (sai de facilityGroupsRef, então o raycast não a alcança).
  useEffect(() => {
    syncCampfireVisibility({ campfireGroupRef, facilityGroupsRef, gameState });
  }, [gameState.campfireLit]);

  // 2b. Acordar (Fase 4): quando o jogador fecha a intro, quem estava
  // desacordado (deitado) se levanta e estranha o lugar. Num save
  // antigo os aldeões já estão de pé, então nada acontece.
  useEffect(() => {
    if (!gameState.introSeen) return;
    wakeSleepingAgents(agentsRef);
  }, [gameState.introSeen]);

  // 2c. Descoberta de setores (Fase 4): pedreira e argila ficam ocultas
  // até serem descobertas (nível 2 e era 3). Saves antigos não têm os
  // campos — neles os setores já existiam, então contam como descobertos.
  useEffect(() => {
    syncSectorDiscovery({ stoneGroupRef, clayGroupRef, facilityGroupsRef, gameState });
  }, [gameState.quarryDiscovered, gameState.clayDiscovered]);

  // 2d. Postos de trabalho construídos (Fase 4): canteiro de obras, mesa
  // do ancião e postos de guarda só existem quando o ofício desbloqueia.
  // No início não há nenhuma construção — só mato e as pilhas de madeira.
  useEffect(() => {
    syncJobPostVisibility({
      builderGroupRef,
      elderGroupRef,
      guardPost1Ref,
      guardPost2Ref,
      facilityGroupsRef,
      gameState,
    });
  }, [gameState.unlockedJobs]);

  // 2e. Fazenda (Fase 4): o campo de trigo só aparece depois da primeira
  // moradia. Sem cabana ou casa de pedra, não há fazenda — o trigo é uma
  // construção do jogador, não uma plantação selvagem no início.
  useEffect(() => {
    syncWheatFarmVisibility({ wheatGroupRef, facilityGroupsRef, gameState });
  }, [gameState.buildings]);

  // 3. Synchronize 3D Villagers
  useEffect(() => {
    if (!sceneRef.current) return;
    syncVillagerAgents({
      scene: sceneRef.current,
      agentsRef,
      villagers: gameState.villagers,
      assignAgentJobBehavior,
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

  // Synchronize villager pathing whenever facilities are moved
  useEffect(() => {
    agentsRef.current.forEach((agent) => {
      assignAgentJobBehavior(agent, agent.villager.job, false);
    });
  }, [facilityPositions]);

  const longPressTimerRef = useRef<number | null>(null);
  const longPressPosRef = useRef<{ x: number; y: number } | null>(null);
  const isMoveModeRef = useRef(isMoveMode);
  useEffect(() => {
    isMoveModeRef.current = isMoveMode;
  }, [isMoveMode]);

  const sceneInteractions = createSceneInteractions({
    mountRef,
    sceneRef,
    cameraRef,
    facilityGroupsRef,
    collectablesRef,
    agentsRef,
    collectQueueRef,
    buildingsGroupRef,
    camAngleRef,
    isDraggingRef,
    hasDraggedRef,
    dragStartRef,
    isRightClickRef,
    touchStartDistRef,
    touchMidRef,
    longPressTimerRef,
    longPressPosRef,
    isMoveModeRef,
    hintsVisible,
    setHintsVisible,
    isMoveMode,
    selectedFacilityId,
    setIsMoveMode,
    setSelectedFacilityId,
    setMoveToast,
    facilityPositions,
    setFacilityPositions,
    cameraMode,
    selectedVillagerId,
    gameState,
    resourceNodes: RESOURCE_NODES,
    onSelectVillager,
    assignAgentJobBehavior,
    startCollectTask,
    cameraControls,
  });
  const {
    handleMouseDown,
    handleMouseMove,
    handleMouseUp,
    handleWheel,
    handleTouchStart,
    handleTouchMove,
    handleTouchEnd,
    handleClick,
  } = sceneInteractions;

  return (
    <SceneOverlay
      mountRef={mountRef}
      gameState={gameState}
      selectedVillagerId={selectedVillagerId}
      onSelectVillager={onSelectVillager}
      onUpdateVillagerSchedule={onUpdateVillagerSchedule}
      cameraMode={cameraMode}
      setCameraMode={setCameraMode}
      isMoveMode={isMoveMode}
      setIsMoveMode={setIsMoveMode}
      selectedFacilityId={selectedFacilityId}
      setSelectedFacilityId={setSelectedFacilityId}
      availableFacilities={availableFacilities}
      facilityPositions={facilityPositions}
      handleResetFacilityPositions={handleResetFacilityPositions}
      moveToast={moveToast}
      setMoveToast={setMoveToast}
      hintsVisible={hintsVisible}
      setHintsVisible={setHintsVisible}
      handleMouseDown={handleMouseDown}
      handleMouseMove={handleMouseMove}
      handleMouseUp={handleMouseUp}
      handleWheel={handleWheel}
      handleTouchStart={handleTouchStart}
      handleTouchMove={handleTouchMove}
      handleTouchEnd={handleTouchEnd}
      handleClick={handleClick}
    />
  );
};
