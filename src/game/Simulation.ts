import { DailyMission, GameEvent, GameState, TurnReport } from '../types/game';
import { ERAS_INFO, RANDOM_EVENTS } from '../data/initialData';
import { applyDailyResourceProduction, ResourceRates } from './ResourceSystem';
import { autoAssignIdleVillagers } from './JobSystem';
import { advanceBuildingsConstruction, calculateStorageCaps } from './BuildingSystem';
import { DAYS_PER_SEASON } from './GameClock';
import { updateVillagerWorkStatus } from './ScheduleSystem';
import { addJournalEntry, checkEraObjectives } from './StorySystem';

export interface AdvanceDayResult {
  nextState: GameState;
  shouldPlayAlert: boolean;
  completedBuildings: string[];
}

export interface DailyGains {
  food: number;
  wood: number;
  stone: number;
  knowledge: number;
  buildingsCompleted: number;
}

/**
 * Atualiza o progresso das missões diárias pelo que foi ACUMULADO no dia
 * (produção do dia, não o saldo em estoque): gastar o recurso depois de
 * produzi-lo não apaga o progresso. A missão de população continua usando
 * a contagem atual de aldeões, e a de construção usa obras concluídas.
 */
export function updateDailyMissionsProgress(
  missions: DailyMission[],
  gains: DailyGains,
  villagersCount: number
): DailyMission[] {
  return (missions || []).map((m) => {
    if (m.claimed) return m;
    let curProgress = m.progress;
    if (m.category === 'food') curProgress += gains.food;
    if (m.category === 'wood') curProgress += gains.wood;
    if (m.category === 'stone') curProgress += gains.stone;
    if (m.category === 'knowledge') curProgress += gains.knowledge;
    if (m.category === 'build') curProgress += gains.buildingsCompleted;
    if (m.category === 'villagers') curProgress = Math.max(curProgress, villagersCount);

    return {
      ...m,
      progress: curProgress,
      completed: curProgress >= m.target,
    };
  });
}

/**
 * Função principal de simulação de avanço de um dia/turno completo.
 * Coordena ResourceSystem, BuildingSystem e JobSystem.
 */
export function advanceSimulationDay(
  prevState: GameState,
  remainingHour: number,
  rates: ResourceRates
): AdvanceDayResult {
  const nextTurn = prevState.turn + 1;
  let nextDayOfSeason = (prevState.dayOfSeason ?? 1) + 1;
  let nextSeasonIdx = prevState.seasonIndex;
  let nextYear = prevState.year;

  if (nextDayOfSeason > DAYS_PER_SEASON) {
    nextDayOfSeason = 1;
    nextSeasonIdx += 1;

    if (nextSeasonIdx >= 4) {
      nextSeasonIdx = 0;
      nextYear += 1;
    }
  }

  const seasons = ['Primavera', 'Verão', 'Outono', 'Inverno'] as const;
  const currentSeasonName = seasons[prevState.seasonIndex];

  // 1. BuildingSystem: Avança obras e recalcula limites de armazenamento
  const buildersCount = prevState.villagers.filter((v) => v.job === 'builder').length;
  const { updatedBuildings, completedBuildings } = advanceBuildingsConstruction(
    prevState.buildings,
    buildersCount
  );
  const maxStorage = calculateStorageCaps(updatedBuildings);

  // 2. ResourceSystem: Aplica produção diária de recursos e aquecimento
  const isWinter = nextSeasonIdx === 3;
  const { newResources, eventNote: woodNote } = applyDailyResourceProduction(
    prevState.resources,
    rates,
    maxStorage,
    isWinter
  );

  // 3. Atualiza progresso das missões diárias pelo produzido no dia
  const updatedMissions = updateDailyMissionsProgress(
    prevState.dailyMissions,
    {
      food: rates.foodProduced,
      wood: rates.wood,
      stone: rates.stone,
      knowledge: rates.knowledge,
      buildingsCompleted: completedBuildings.length,
    },
    prevState.villagers.length
  );

  // 4. JobSystem: Distribui aldeões ociosos se auto-assign estiver ativado
  let updatedVillagers = [...prevState.villagers];
  if (prevState.autoAssignIdle !== false) {
    updatedVillagers = autoAssignIdleVillagers(updatedVillagers, prevState, rates);
  }
  updatedVillagers = updateVillagerWorkStatus(updatedVillagers, remainingHour);

  // 5. Verifica avanço de Era civilizatória
  let nextEra = prevState.currentEra;
  const unlockedCount = Object.values(prevState.technologies).filter(
    (t) => t.era === prevState.currentEra && t.unlocked
  ).length;

  let eraNote = '';
  if (unlockedCount >= 3 && nextEra < 4) {
    nextEra += 1;
    eraNote = `🌟 Sua civilização evoluiu para a ${ERAS_INFO[nextEra].name}!`;
  }

  // 6. Condição de vitória por monumento (Zigurate)
  let gameWon = prevState.gameWon;
  if (updatedBuildings.ziggurat && updatedBuildings.ziggurat.count > 0 && !gameWon) {
    gameWon = true;
  }

  // 6b. Fome pode matar: aldeão com saúde zerada morre ao fim do dia.
  // Se não sobrar ninguém e a vitória ainda não veio, a vila acabou.
  const survivors = updatedVillagers.filter((v) => (v.health ?? 100) > 0);
  const deaths = updatedVillagers.length - survivors.length;
  updatedVillagers = survivors;
  let isGameOver = prevState.isGameOver;
  let gameOverReason = prevState.gameOverReason;
  if (!gameWon && updatedVillagers.length === 0) {
    isGameOver = true;
    gameOverReason = 'starvation';
  }

  // 7. Sorteio de evento aleatório a cada 3 turnos
  let activeEvent: GameEvent | null = prevState.activeEvent;
  let shouldPlayAlert = false;
  if (!activeEvent && nextTurn % 3 === 0 && Math.random() > 0.3) {
    const ev = RANDOM_EVENTS[Math.floor(Math.random() * RANDOM_EVENTS.length)];
    activeEvent = ev;
    shouldPlayAlert = true;
  }

  const deathNote =
    deaths > 0
      ? `💀 ${deaths} ${deaths === 1 ? 'aldeão morreu' : 'aldeões morreram'} de fome.`
      : '';
  const combinedNote = [woodNote, eraNote, deathNote].filter(Boolean).join(' ');

  // 8. Relatório da estação/turno
  const report: TurnReport = {
    turn: prevState.turn,
    year: prevState.year,
    season: currentSeasonName,
    foodProduced: rates.foodProduced,
    foodConsumed: rates.foodConsumed,
    woodProduced: rates.wood,
    stoneProduced: rates.stone,
    clayProduced: rates.clay,
    knowledgeProduced: rates.knowledge,
    completedBuildings,
    populationChange: -deaths,
    eventNote: combinedNote || undefined,
  };

  // 9. Crônica: registra os marcos do dia (era, primeira obra de cada
  // tipo, mortes, vitória e derrota) e verifica os objetivos de era.
  let journal = prevState.journal || [];
  const withJournal = (text: string) => {
    journal = addJournalEntry(
      { ...prevState, turn: nextTurn, year: nextYear, seasonIndex: nextSeasonIdx, journal },
      text
    );
  };
  if (eraNote) withJournal(`🌟 ${eraNote}`);
  completedBuildings.forEach((name) => {
    const id = Object.values(updatedBuildings).find((b) => b.name === name)?.id;
    if (id && (prevState.buildings[id]?.count || 0) === 0) {
      withJournal(`🏗️ A primeira ${name} da vila foi concluída.`);
    }
  });
  if (deaths > 0) {
    withJournal(
      `💀 ${deaths} ${deaths === 1 ? 'aldeão morreu' : 'aldeões morreram'} de fome.`
    );
  }
  if (gameWon && !prevState.gameWon) {
    withJournal('🌟 O Grande Zigurate foi erguido. A vila tornou-se lenda.');
  }
  if (isGameOver && !prevState.isGameOver) {
    withJournal('💀 A última fogueira se apagou. A vila não resistiu.');
  }

  const nextState: GameState = {
    ...prevState,
    gameHour: remainingHour,
    turn: nextTurn,
    year: nextYear,
    seasonIndex: nextSeasonIdx,
    dayOfSeason: nextDayOfSeason,
    currentEra: nextEra,
    resources: newResources,
    maxStorage,
    buildings: updatedBuildings,
    villagers: updatedVillagers,
    dailyMissions: updatedMissions,
    activeEvent,
    lastTurnReport: report,
    gameWon,
    isGameOver,
    gameOverReason,
    journal,
  };

  return {
    nextState: checkEraObjectives(nextState),
    shouldPlayAlert,
    completedBuildings,
  };
}
