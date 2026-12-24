import { GameState, Resources, Technology, Villager } from '../types/game';

/**
 * Rendimento da coleta contínua em tempo real (o ciclo de gesto de
 * ~4 s + ida e volta ao armazenamento), no modelo de ritmo aprovado
 * por Carlos em 2026-12-12: chegar à fase 10 em ~30h reais, ou seja
 * 600 dias de jogo (dia de 3 min).
 *
 * A coleta total por aldeão/dia por ferramenta é: pedra 3, pedra
 * polida 4, cobre 7, bronze 10, ferro 14. Os tiers de ferramenta,
 * o aprendizado (+25%) e o mestre (+50%) entram nas fases deles;
 * por enquanto valem os números base. Com ~4-5 ciclos por dia de
 * jogo, cada ciclo deposita 1 e a produção diária (bases em
 * calculateProductionRates) completa o total — sem somar duas
 * rendas cheias, que era o que fazia um lenhador render ~17
 * madeiras/dia e o jogo acabar em poucas horas.
 * Isto NÃO muda a coleta da abertura (pilhas/arbustos designados e
 * autônomos), que continua como foi calculada para a fogueira.
 */
export const WORK_GATHER_YIELD = {
  food: 1,
  wood: 1,
  stone: 1,
  clay: 1,
} as const;

export type WorkGatherResource = keyof typeof WORK_GATHER_YIELD;

export interface ResourceRates {
  foodNet: number;
  foodProduced: number;
  foodConsumed: number;
  wood: number;
  stone: number;
  clay: number;
  knowledge: number;
}

/**
 * Calcula a taxa de produção e consumo de todos os recursos com base nos
 * aldeões, tecnologias desbloqueadas, edifícios construídos e estação do ano.
 */
export function calculateProductionRates(
  state: Pick<GameState, 'villagers' | 'buildings' | 'technologies' | 'seasonIndex'>
): ResourceRates {
  const { villagers, buildings, technologies, seasonIndex } = state;
  const seasons = ['Primavera', 'Verão', 'Outono', 'Inverno'] as const;
  const season = seasons[seasonIndex] || 'Primavera';

  const sicklesBonus = technologies.curved_sickles?.unlocked ? 0.35 : 0;
  const wellBonus = (buildings.village_well?.count || 0) > 0 ? 0.25 : 0;
  const grindingBonus = (buildings.grain_grinding?.count || 0) > 0 ? 0.2 : 0;
  const longhouseBonus = (buildings.longhouse?.count || 0) > 0 ? 1 : 0;
  const schoolBonus = (buildings.scribal_school?.count || 0) > 0 ? 2 : 1;
  const tabletsBonus = technologies.clay_tablets?.unlocked ? 1 : 0;

  let seasonFarmMultiplier = 1;
  if (season === 'Primavera') seasonFarmMultiplier = 1.25;
  if (season === 'Outono') seasonFarmMultiplier = 1.35;
  if (season === 'Inverno') seasonFarmMultiplier = 0.65;

  let foodProduced = 0;
  let woodProduced = 0;
  let stoneProduced = 0;
  let clayProduced = 0;
  let knowledgeProduced = 0;

  villagers.forEach((v) => {
    // Sem expediente configurado (início == fim), o aldeão não produz.
    if (v.workStart === v.workEnd) return;
    // O multiplicador do traço só vale no ofício dele; traço sem
    // bonusJob definido (ex.: "Trabalhador Dedicado" de eventos) vale
    // para qualquer ofício de produção.
    const traitMult =
      !v.trait?.bonusJob || v.trait.bonusJob === v.job ? v.trait?.multiplier || 1 : 1;
    const moraleMult = v.morale >= 80 ? 1.15 : v.morale <= 40 ? 0.8 : 1;

    // Bases do modelo de ritmo de 30h (600 dias de jogo): somadas à
    // coleta em tempo real (~4-5 ciclos/dia de 1 por ciclo), o total
    // por aldeão fica na ordem da coleta por ferramenta aprovada
    // (pedra 3/dia no início). O agricultor tem base maior porque a
    // comida é o gasto constante das refeições. Tiers de ferramenta,
    // aprendizado e mestre multiplicam isto nas fases deles.
    if (v.job === 'farmer') {
      const base = 3 + longhouseBonus;
      foodProduced += base * (1 + sicklesBonus + wellBonus) * seasonFarmMultiplier * traitMult * moraleMult;
    } else if (v.job === 'lumberjack') {
      const base = 1 + longhouseBonus;
      woodProduced += base * traitMult * moraleMult;
    } else if (v.job === 'quarryman') {
      const base = 1 + longhouseBonus;
      stoneProduced += base * traitMult * moraleMult;
    } else if (v.job === 'potter') {
      const base = 1 + longhouseBonus;
      clayProduced += base * traitMult * moraleMult;
    } else if (v.job === 'elder') {
      const base = 1 + longhouseBonus;
      knowledgeProduced += base * (1 + tabletsBonus) * schoolBonus * traitMult * moraleMult;
    }
  });

  const foodConsumed = Math.round(villagers.length * (1 - grindingBonus));
  const foodNet = Math.round(foodProduced) - foodConsumed;

  return {
    foodNet,
    foodProduced: Math.round(foodProduced),
    foodConsumed,
    wood: Math.round(woodProduced),
    stone: Math.round(stoneProduced),
    clay: Math.round(clayProduced),
    knowledge: Math.round(knowledgeProduced),
  };
}

/**
 * Calcula o custo de comida para cada uma das refeições diárias (café, almoço ou jantar).
 */
export function calculateMealFoodCost(villagerCount: number): number {
  return Math.max(1, Math.ceil(villagerCount * 0.34));
}

/**
 * Aplica o processamento de uma refeição coletiva, consumindo comida e ajustando saúde e moral.
 */
export function processMealConsumption(
  currentFood: number,
  villagers: Villager[]
): {
  hasFood: boolean;
  updatedFood: number;
  updatedVillagers: Villager[];
} {
  const foodNeeded = calculateMealFoodCost(villagers.length);
  const hasFood = currentFood >= foodNeeded;
  const updatedFood = Math.max(0, currentFood - (hasFood ? foodNeeded : 0));

  const updatedVillagers = villagers.map((v) => ({
    ...v,
    isFed: hasFood,
    health: hasFood
      ? Math.min(100, (v.health ?? 100) + 4)
      : Math.max(0, (v.health ?? 100) - 10),
    morale: hasFood
      ? Math.min(100, v.morale + 3)
      : Math.max(20, v.morale - 8),
  }));

  return {
    hasFood,
    updatedFood,
    updatedVillagers,
  };
}

/**
 * Calcula a quantidade de lenha necessária para aquecer a fogueira da aldeia na estação.
 */
export function calculateWoodHeatingNeeded(isWinter: boolean): number {
  return isWinter ? 2 : 1;
}

/**
 * Aplica a produção diária de recursos e consumo de lenha, respeitando limites de armazenamento.
 */
export function applyDailyResourceProduction(
  currentResources: Resources,
  rates: ResourceRates,
  maxStorage: GameState['maxStorage'],
  isWinter: boolean
): {
  newResources: Resources;
  eventNote?: string;
} {
  const newFood = Math.min(maxStorage.food, currentResources.food + rates.foodProduced);

  const woodNeeded = calculateWoodHeatingNeeded(isWinter);
  let newWood = currentResources.wood + rates.wood;
  let eventNote = '';

  if (newWood >= woodNeeded) {
    newWood -= woodNeeded;
  } else {
    newWood = 0;
    eventNote = '❄️ Faltou lenha na fogueira central para aquecimento.';
  }
  newWood = Math.min(maxStorage.wood, Math.max(0, newWood));

  const newStone = Math.min(maxStorage.stone, currentResources.stone + rates.stone);
  const newClay = Math.min(maxStorage.clay, currentResources.clay + rates.clay);
  const newKnowledge = currentResources.knowledge + rates.knowledge;

  return {
    newResources: {
      food: newFood,
      wood: newWood,
      stone: newStone,
      clay: newClay,
      knowledge: newKnowledge,
    },
    eventNote: eventNote || undefined,
  };
}

/**
 * Adiciona recursos coletados respeitando o limite máximo de armazenamento.
 */
export function depositGatheredResource(
  currentResources: Resources,
  maxStorage: GameState['maxStorage'],
  resource: 'food' | 'wood' | 'stone' | 'clay',
  amount: number
): Resources {
  const maxCap = maxStorage[resource];
  const curVal = currentResources[resource];
  if (curVal >= maxCap) return currentResources;
  return {
    ...currentResources,
    [resource]: Math.min(maxCap, curVal + amount),
  };
}

export const RECRUIT_VILLAGER_FOOD_COST = 15;

/**
 * Verifica se há comida suficiente para recrutar um novo aldeão.
 */
export function canAffordVillagerRecruitment(food: number): boolean {
  return food >= RECRUIT_VILLAGER_FOOD_COST;
}

/**
 * Deduz o custo de comida para recrutamento de aldeão.
 */
export function deductVillagerRecruitmentCost(resources: Resources): Resources {
  return {
    ...resources,
    food: Math.max(0, resources.food - RECRUIT_VILLAGER_FOOD_COST),
  };
}

/**
 * Verifica se há conhecimento suficiente para pesquisar uma tecnologia.
 */
export function canAffordTechResearch(knowledge: number, cost: number): boolean {
  return knowledge >= cost;
}

/**
 * Deduz o custo de conhecimento ao pesquisar uma tecnologia.
 */
export function deductTechResearchCost(resources: Resources, cost: number): Resources {
  return {
    ...resources,
    knowledge: Math.max(0, resources.knowledge - cost),
  };
}

/**
 * Verifica se todos os pré-requisitos de uma tecnologia já foram pesquisados.
 */
export function prerequisitesMet(
  technologies: Record<string, Technology>,
  tech: Technology
): boolean {
  return tech.prerequisites.every((prereqId) => technologies[prereqId]?.unlocked);
}

/**
 * Regra única de pesquisa (a interface já aplicava, o sistema não):
 * tecnologia ainda não pesquisada, da era atual ou anterior, com
 * pré-requisitos cumpridos e conhecimento suficiente.
 */
export function canResearchTech(
  state: Pick<GameState, 'technologies' | 'resources' | 'currentEra'>,
  tech: Technology
): boolean {
  if (tech.unlocked) return false;
  if (tech.era > state.currentEra) return false;
  if (!prerequisitesMet(state.technologies, tech)) return false;
  return canAffordTechResearch(state.resources.knowledge, tech.cost);
}

/**
 * Defesa da aldeia, com uma única regra para toda a interface:
 * cada guarda vale 15, cada muralha vale 50, e o traço de guarda
 * multiplica a defesa do próprio guarda (ex.: Espírito Valente, 1,15x).
 */
export function calculateDefense(
  villagers: Villager[],
  buildings: GameState['buildings']
): number {
  const guardDefense = villagers
    .filter((v) => v.job === 'guard')
    .reduce((acc, v) => {
      const traitMult =
        !v.trait?.bonusJob || v.trait.bonusJob === 'guard' ? v.trait?.multiplier || 1 : 1;
      return acc + 15 * traitMult;
    }, 0);
  const wallBonus = (buildings.stone_wall?.count || 0) * 50;
  return Math.floor(guardDefense) + wallBonus;
}

/**
 * Adiciona recompensa de conhecimento obtida em missões.
 */
export function addKnowledgeReward(resources: Resources, amount: number): Resources {
  return {
    ...resources,
    knowledge: resources.knowledge + amount,
  };
}

