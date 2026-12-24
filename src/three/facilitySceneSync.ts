import * as THREE from 'three';
import { GameState } from '../types/game';
import {
  createGranaryMesh,
  createHutMesh,
  createLonghouseMesh,
  createStoneDwellingMesh,
  createWellMesh,
  createZigguratMesh,
} from './buildingMeshes';
import { getTerrainHeight } from './environmentMeshes';
import { DEFAULT_FACILITY_CONFIGS, isFarmEstablished } from './facilities';

type FacilityPositions = Record<string, { x: number; z: number }>;
type FacilityGroupsRef = { current: Map<string, THREE.Group> };
type GroupRef = { current: THREE.Group | null };

export interface MoveRingSyncContext {
  moveRingRef: { current: THREE.Mesh | null };
  isMoveMode: boolean;
  selectedFacilityId: string | null;
  facilityPositions: FacilityPositions;
}

export interface FacilityGroupSyncContext {
  facilityGroupsRef: FacilityGroupsRef;
  facilityPositions: FacilityPositions;
}

export interface BuildingsSyncContext {
  buildingsGroupRef: GroupRef;
  facilityGroupsRef: FacilityGroupsRef;
  facilityPositions: FacilityPositions;
  gameState: GameState;
}

export interface CampfireSyncContext {
  campfireGroupRef: GroupRef;
  facilityGroupsRef: FacilityGroupsRef;
  gameState: GameState;
}

export interface SectorDiscoverySyncContext {
  stoneGroupRef: GroupRef;
  clayGroupRef: GroupRef;
  facilityGroupsRef: FacilityGroupsRef;
  gameState: GameState;
}

export interface JobPostSyncContext {
  builderGroupRef: GroupRef;
  elderGroupRef: GroupRef;
  guardPost1Ref: GroupRef;
  guardPost2Ref: GroupRef;
  facilityGroupsRef: FacilityGroupsRef;
  gameState: GameState;
}

export interface WheatFarmSyncContext {
  wheatGroupRef: GroupRef;
  facilityGroupsRef: FacilityGroupsRef;
  gameState: GameState;
}

// Synchronize Move Ring indicator position with terrain height
export function syncMoveRing(context: MoveRingSyncContext): void {
    if (!context.moveRingRef.current) return;
    if (context.isMoveMode && context.selectedFacilityId) {
      const p = context.facilityPositions[context.selectedFacilityId];
      if (p) {
        const y = getTerrainHeight(p.x, p.z);
        context.moveRingRef.current.position.set(p.x, y + 0.06, p.z);
        // O anel mostra o tamanho da instalação selecionada.
        const r = DEFAULT_FACILITY_CONFIGS[context.selectedFacilityId]?.radius ?? 2;
        context.moveRingRef.current.scale.setScalar(r / 1.8);
        context.moveRingRef.current.visible = true;
      }
    } else {
      context.moveRingRef.current.visible = false;
    }
}

// Synchronize 3D facility groups whenever facilityPositions updates
export function syncFacilityGroupPositions(context: FacilityGroupSyncContext): void {
    context.facilityGroupsRef.current.forEach((group, id) => {
      const p = context.facilityPositions[id];
      if (p) {
        const y = getTerrainHeight(p.x, p.z);
        group.position.set(p.x, y, p.z);
      }
    });
}

// 2. Synchronize Buildings in 3D Scene
export function syncBuildings(context: BuildingsSyncContext): void {
    if (!context.buildingsGroupRef.current) return;
    const bg = context.buildingsGroupRef.current;

    // Clear old building meshes
    while (bg.children.length > 0) {
      bg.remove(bg.children[0]);
    }

    // Clear building keys from facilityGroupsRef
    ['shelter_1', 'shelter_2', 'shelter_3', 'granary', 'village_well', 'longhouse', 'ziggurat'].forEach((id) => {
      context.facilityGroupsRef.current.delete(id);
    });

    const { buildings, zigguratStagesCompleted } = context.gameState;

    const registerBuilding = (id: string, mesh: THREE.Group, fallbackPos: { x: number; z: number }) => {
      const p = context.facilityPositions[id] || fallbackPos;
      const y = getTerrainHeight(p.x, p.z);
      mesh.position.set(p.x, y, p.z);
      mesh.name = `facility-${id}`;
      bg.add(mesh);
      context.facilityGroupsRef.current.set(id, mesh);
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
}

// 2b. Abertura (Fase 4): a fogueira só existe na cena depois de acesa.
// Enquanto apagada, ela some da cena e não pode ser selecionada nem
// movida (sai de facilityGroupsRef, então o raycast não a alcança).
export function syncCampfireVisibility(context: CampfireSyncContext): void {
    const camp = context.campfireGroupRef.current;
    if (!camp) return;
    const lit = context.gameState.campfireLit ?? true;
    camp.visible = lit;
    if (lit) {
      context.facilityGroupsRef.current.set('campfire', camp);
    } else {
      context.facilityGroupsRef.current.delete('campfire');
    }
}

// 2c. Descoberta de setores (Fase 4): pedreira e argila ficam ocultas
// até serem descobertas (nível 2 e era 3). Saves antigos não têm os
// campos — neles os setores já existiam, então contam como descobertos.
export function syncSectorDiscovery(context: SectorDiscoverySyncContext): void {
    const stone = context.stoneGroupRef.current;
    if (stone) {
      const discovered = context.gameState.quarryDiscovered ?? true;
      stone.visible = discovered;
      if (discovered) context.facilityGroupsRef.current.set('stone', stone);
      else context.facilityGroupsRef.current.delete('stone');
    }
    const clay = context.clayGroupRef.current;
    if (clay) {
      const discovered = context.gameState.clayDiscovered ?? true;
      clay.visible = discovered;
      if (discovered) context.facilityGroupsRef.current.set('clay', clay);
      else context.facilityGroupsRef.current.delete('clay');
    }
}

// 2d. Postos de trabalho construídos (Fase 4): canteiro de obras, mesa
// do ancião e postos de guarda só existem quando o ofício desbloqueia.
// No início não há nenhuma construção — só mato e as pilhas de madeira.
export function syncJobPostVisibility(context: JobPostSyncContext): void {
    const jobs = context.gameState.unlockedJobs ?? ['farmer', 'lumberjack'];
    const toggle = (group: THREE.Group | null, id: string, unlocked: boolean) => {
      if (!group) return;
      group.visible = unlocked;
      if (unlocked) context.facilityGroupsRef.current.set(id, group);
      else context.facilityGroupsRef.current.delete(id);
    };
    toggle(context.builderGroupRef.current, 'buildersite', jobs.includes('builder'));
    toggle(context.elderGroupRef.current, 'elderDesk', jobs.includes('elder'));
    toggle(context.guardPost1Ref.current, 'guardPost', jobs.includes('guard'));
    // O segundo posto é decorativo (não está em facilityGroupsRef).
    if (context.guardPost2Ref.current) context.guardPost2Ref.current.visible = jobs.includes('guard');
}

// 2e. Fazenda (Fase 4): o campo de trigo só aparece depois da primeira
// moradia. Sem cabana ou casa de pedra, não há fazenda — o trigo é uma
// construção do jogador, não uma plantação selvagem no início.
export function syncWheatFarmVisibility(context: WheatFarmSyncContext): void {
    const wheat = context.wheatGroupRef.current;
    if (!wheat) return;
    const established = isFarmEstablished(context.gameState.buildings);
    wheat.visible = established;
    if (established) context.facilityGroupsRef.current.set('wheat', wheat);
    else context.facilityGroupsRef.current.delete('wheat');
}

