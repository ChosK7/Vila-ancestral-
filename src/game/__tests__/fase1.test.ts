import { describe, expect, test } from 'bun:test';
import { INITIAL_BUILDINGS, INITIAL_STATE, INITIAL_TECHNOLOGIES } from '../../data/initialData';
import { canStartBuilding, startBuildingConstruction } from '../BuildingSystem';
import { autoAssignIdleVillagers } from '../JobSystem';
import {
  calculateDefense,
  calculateProductionRates,
  canResearchTech,
} from '../ResourceSystem';
import { advanceSimulationDay, updateDailyMissionsProgress } from '../Simulation';
import type { GameState } from '../../types/game';

function baseState(): GameState {
  return JSON.parse(JSON.stringify(INITIAL_STATE)) as GameState;
}

describe('pesquisa de tecnologias', () => {
  test('não permite pesquisar sem pré-requisito', () => {
    const state = baseState();
    state.resources.knowledge = 100;
    expect(canResearchTech(state, state.technologies.basketry)).toBe(false);
  });

  test('permite pesquisar com pré-requisito cumprido', () => {
    const state = baseState();
    state.resources.knowledge = 100;
    state.technologies.curved_sickles.unlocked = true;
    expect(canResearchTech(state, state.technologies.basketry)).toBe(true);
  });

  test('não permite pesquisar tecnologia de era futura', () => {
    const state = baseState();
    state.resources.knowledge = 100;
    expect(canResearchTech(state, state.technologies.circular_masonry)).toBe(false);
  });
});

describe('construção', () => {
  test('não permite construir sem era e tecnologia exigidas', () => {
    const state = baseState();
    expect(
      canStartBuilding(state.buildings, state.buildings.granary, state.currentEra, state.technologies)
    ).toBe(false);
    expect(
      startBuildingConstruction(state.buildings, state.resources, 'granary', state.currentEra, state.technologies)
        .success
    ).toBe(false);
  });

  test('permite construir com era e tecnologia exigidas', () => {
    const state = baseState();
    state.technologies.curved_sickles.unlocked = true;
    state.technologies.basketry.unlocked = true;
    state.resources.wood = 100;
    state.resources.stone = 100;
    expect(
      startBuildingConstruction(state.buildings, state.resources, 'granary', state.currentEra, state.technologies)
        .success
    ).toBe(true);
  });

  test('não permite construir além do limite máximo', () => {
    const buildings = JSON.parse(JSON.stringify(INITIAL_BUILDINGS));
    buildings.longhouse.count = 1;
    expect(canStartBuilding(buildings, buildings.longhouse, 3, INITIAL_TECHNOLOGIES)).toBe(false);
  });
});

describe('coleta e aldeões', () => {
  test('distribuição automática designa oleiro quando a olaria existe', () => {
    const state = baseState();
    state.technologies.pottery.unlocked = true;
    state.resources.food = 100;
    state.resources.wood = 100;
    state.resources.stone = 100;
    state.resources.clay = 0;
    const villagers = autoAssignIdleVillagers(
      state.villagers.map((v) => ({ ...v, job: 'idle' as const })),
      state,
      calculateProductionRates(state)
    );
    // O primeiro ocioso vira agricultor (segurança alimentar); com
    // comida e madeira fartas, o segundo vira oleiro antes do ancião.
    expect(villagers.some((v) => v.job === 'potter')).toBe(true);
  });

  test('traço só multiplica o ofício dele', () => {
    const state = baseState();
    // Moral neutra (50) para isolar o efeito do traço.
    state.villagers.forEach((v) => {
      v.morale = 50;
    });
    // Enki é agricultor com traço de agricultor: 3 * 1,25 (primavera) * 1,25 = 5.
    const farmerRates = calculateProductionRates(state);
    expect(farmerRates.foodProduced).toBe(5);
    // Mesmo aldeão como lenhador não leva o bônus de agricultor: 1.
    state.villagers[0].job = 'lumberjack';
    state.villagers[1].job = 'idle';
    const lumberRates = calculateProductionRates(state);
    expect(lumberRates.wood).toBe(1);
  });

  test('aldeão sem expediente não produz', () => {
    const state = baseState();
    state.villagers.forEach((v) => {
      v.workStart = 0;
      v.workEnd = 0;
    });
    const rates = calculateProductionRates(state);
    expect(rates.foodProduced).toBe(0);
    expect(rates.wood).toBe(0);
  });

  test('defesa conta guarda, muralha e traço de guarda', () => {
    const state = baseState();
    expect(calculateDefense(state.villagers, state.buildings)).toBe(0);
    const guard = { ...state.villagers[0], job: 'guard' as const };
    expect(calculateDefense([guard], state.buildings)).toBe(15);
    const braveGuard = {
      ...guard,
      trait: { name: 'Espírito Valente', description: '', bonusJob: 'guard' as const, multiplier: 1.15 },
    };
    expect(calculateDefense([braveGuard], state.buildings)).toBe(17);
  });
});

describe('missões diárias', () => {
  test('progresso é acumulado, não saldo máximo', () => {
    const missions = updateDailyMissionsProgress(
      baseState().dailyMissions,
      { food: 10, wood: 0, stone: 0, knowledge: 0, buildingsCompleted: 0 },
      2
    );
    expect(missions[0].progress).toBe(10);
    const again = updateDailyMissionsProgress(
      missions,
      { food: 10, wood: 0, stone: 0, knowledge: 0, buildingsCompleted: 0 },
      2
    );
    expect(again[0].progress).toBe(20);
  });

  test('missão de construção conta obras concluídas no dia', () => {
    const missions = updateDailyMissionsProgress(
      [{ id: 'm-build', title: 't', description: 't', category: 'build', target: 1, progress: 0, rewardText: '', rewardXP: 0, completed: false, claimed: false }],
      { food: 0, wood: 0, stone: 0, knowledge: 0, buildingsCompleted: 1 },
      2
    );
    expect(missions[0].completed).toBe(true);
  });
});

describe('derrota por fome', () => {
  test('aldeão com saúde zerada morre e vila vazia perde o jogo', () => {
    const state = baseState();
    state.villagers = state.villagers.map((v) => ({ ...v, health: 0 }));
    const { nextState } = advanceSimulationDay(state, 0, calculateProductionRates(state));
    expect(nextState.villagers.length).toBe(0);
    expect(nextState.isGameOver).toBe(true);
  });

  test('aldeão vivo não morre nem perde o jogo', () => {
    const state = baseState();
    const { nextState } = advanceSimulationDay(state, 0, calculateProductionRates(state));
    expect(nextState.isGameOver).toBe(false);
  });
});
