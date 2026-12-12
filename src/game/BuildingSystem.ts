import { Building, GameState, Resources, Technology } from '../types/game';

/**
 * Calcula os limites máximos de armazenamento com base no número de celeiros (granary).
 *
 * Tetos dimensionados para os custos do modelo de ritmo de 30h
 * (600 dias de jogo): a base de 200 já paga as construções de meio
 * de jogo (Casa Longa, Adobe, Guindastes), as Muralhas (220 de
 * pedra) pedem 1 celeiro e o Grande Zigurate (400/800/600) pede 4
 * celeiros — armazenamento vira parte do planejamento do fim de
 * jogo, sem exigir dezenas de celeiros.
 */
export function calculateStorageCaps(buildings: Record<string, Building>): GameState['maxStorage'] {
  const granariesCount = buildings.granary?.count || 0;
  return {
    food: 200 + granariesCount * 200,
    wood: 200 + granariesCount * 150,
    stone: 200 + granariesCount * 150,
    clay: 200 + granariesCount * 150,
  };
}

/**
 * Calcula o limite populacional/habitacional com base nos edifícios da aldeia.
 */
export function calculateHousingCapacity(buildings: Record<string, Building>): number {
  return Object.values(buildings).reduce(
    (acc, b) => acc + (b.housingCap || 0) * b.count,
    0
  );
}

/**
 * Avança o andamento das obras ativas com base no número de construtores e guindastes.
 */
export function advanceBuildingsConstruction(
  buildings: Record<string, Building>,
  buildersCount: number
): {
  updatedBuildings: Record<string, Building>;
  completedBuildings: string[];
} {
  const craneMultiplier = (buildings.crane_scaffolding?.count || 0) > 0 ? 2 : 1;
  const constructionSpeed = Math.max(1, buildersCount * craneMultiplier);

  const updatedBuildings: Record<string, Building> = { ...buildings };
  const completedBuildings: string[] = [];

  Object.keys(updatedBuildings).forEach((key) => {
    const b = { ...updatedBuildings[key] };
    if (b.constructionTurnsLeft > 0) {
      b.constructionTurnsLeft = Math.max(0, b.constructionTurnsLeft - constructionSpeed);
      if (b.constructionTurnsLeft === 0) {
        b.count += 1;
        completedBuildings.push(b.name);
      }
      updatedBuildings[key] = b;
    }
  });

  return {
    updatedBuildings,
    completedBuildings,
  };
}

/**
 * Verifica se a aldeia possui recursos suficientes para iniciar a construção de um edifício.
 */
export function canAffordBuilding(resources: Resources, cost: Partial<Resources>): boolean {
  if (cost.food && resources.food < cost.food) return false;
  if (cost.wood && resources.wood < cost.wood) return false;
  if (cost.stone && resources.stone < cost.stone) return false;
  if (cost.clay && resources.clay < cost.clay) return false;
  if (cost.knowledge && resources.knowledge < cost.knowledge) return false;
  return true;
}

/**
 * Regra única de construção (a interface já aplicava, o sistema não):
 * era e tecnologia exigidas, limite máximo e nenhuma obra igual em andamento.
 */
export function canStartBuilding(
  buildings: Record<string, Building>,
  building: Building,
  currentEra: number,
  technologies: Record<string, Technology>
): boolean {
  if (building.requiredEra > currentEra) return false;
  if (building.requiredTech && !technologies[building.requiredTech]?.unlocked) return false;
  if (building.maxCount && building.count >= building.maxCount) return false;
  if (building.constructionTurnsLeft > 0) return false;
  return true;
}

/**
 * Deduz o custo de construção dos recursos da aldeia.
 */
export function deductBuildingCost(resources: Resources, cost: Partial<Resources>): Resources {
  return {
    food: Math.max(0, resources.food - (cost.food || 0)),
    wood: Math.max(0, resources.wood - (cost.wood || 0)),
    stone: Math.max(0, resources.stone - (cost.stone || 0)),
    clay: Math.max(0, resources.clay - (cost.clay || 0)),
    knowledge: Math.max(0, resources.knowledge - (cost.knowledge || 0)),
  };
}

/**
 * Inicia uma nova construção colocando-a na fila com constructionTurnsLeft.
 */
export function startBuildingConstruction(
  buildings: Record<string, Building>,
  resources: Resources,
  buildingId: string,
  currentEra?: number,
  technologies?: Record<string, Technology>
): {
  success: boolean;
  updatedBuildings: Record<string, Building>;
  updatedResources: Resources;
} {
  const building = buildings[buildingId];
  if (!building || !canAffordBuilding(resources, building.cost)) {
    return {
      success: false,
      updatedBuildings: buildings,
      updatedResources: resources,
    };
  }
  // Quando era e tecnologias são informadas, as travas de desbloqueio
  // valem no sistema, não só no botão da interface.
  if (
    currentEra !== undefined &&
    technologies !== undefined &&
    !canStartBuilding(buildings, building, currentEra, technologies)
  ) {
    return {
      success: false,
      updatedBuildings: buildings,
      updatedResources: resources,
    };
  }

  const updatedResources = deductBuildingCost(resources, building.cost);
  const updatedBuildings = {
    ...buildings,
    [buildingId]: {
      ...building,
      constructionTurnsLeft: building.constructionTurnsTotal,
    },
  };

  return {
    success: true,
    updatedBuildings,
    updatedResources,
  };
}
