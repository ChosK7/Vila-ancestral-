import { describe, expect, test } from 'bun:test';
import { INITIAL_STATE, RANDOM_EVENTS } from '../../data/initialData';
import { ERA_OBJECTIVES } from '../../data/story';
import { advanceSimulationDay } from '../Simulation';
import {
  addJournalEntry,
  checkEraObjectives,
  getEraObjectiveStatus,
  isEraObjectiveComplete,
} from '../StorySystem';
import { calculateProductionRates } from '../ResourceSystem';
import type { GameState } from '../../types/game';

function baseState(): GameState {
  return JSON.parse(JSON.stringify(INITIAL_STATE)) as GameState;
}

describe('introdução e crônica', () => {
  test('novo jogo começa com a introdução não vista e 1 entrada na crônica', () => {
    const state = baseState();
    expect(state.introSeen).toBe(false);
    expect(state.journal.length).toBe(1);
    expect(state.journal[0].text).toContain('Enki e Inanna');
  });

  test('crônica é limitada a 100 entradas', () => {
    let state = baseState();
    for (let i = 0; i < 120; i++) {
      state = { ...state, journal: addJournalEntry(state, `Evento ${i}`) };
    }
    expect(state.journal.length).toBe(100);
    expect(state.journal[state.journal.length - 1].text).toBe('Evento 119');
  });
});

describe('objetivos por era', () => {
  test('existem 4 objetivos, um por era', () => {
    expect(ERA_OBJECTIVES.length).toBe(4);
    expect(ERA_OBJECTIVES.map((o) => o.era)).toEqual([1, 2, 3, 4]);
  });

  test('Era 1 completa com 4 aldeões e rende conhecimento uma só vez', () => {
    const state = baseState();
    expect(isEraObjectiveComplete(state, 'era1_roots')).toBe(false);
    state.villagers.push(
      { ...state.villagers[0], id: 'vil-3', name: 'Dara' },
      { ...state.villagers[0], id: 'vil-4', name: 'Ninsun' }
    );
    expect(isEraObjectiveComplete(state, 'era1_roots')).toBe(true);
    const after = checkEraObjectives(state);
    expect(after.completedObjectives).toContain('era1_roots');
    expect(after.resources.knowledge).toBe(state.resources.knowledge + 15);
    const again = checkEraObjectives(after);
    expect(again.resources.knowledge).toBe(after.resources.knowledge);
    expect(again.completedObjectives.length).toBe(1);
  });

  test('Era 2 exige poço e moenda juntos', () => {
    const state = baseState();
    state.buildings.village_well.count = 1;
    expect(isEraObjectiveComplete(state, 'era2_bread_water')).toBe(false);
    state.buildings.grain_grinding.count = 1;
    expect(isEraObjectiveComplete(state, 'era2_bread_water')).toBe(true);
  });

  test('Era 3 exige a Casa Longa e Era 4 o zigurate', () => {
    const state = baseState();
    expect(isEraObjectiveComplete(state, 'era3_longhouse')).toBe(false);
    state.buildings.longhouse.count = 1;
    expect(isEraObjectiveComplete(state, 'era3_longhouse')).toBe(true);
    expect(isEraObjectiveComplete(state, 'era4_ziggurat')).toBe(false);
    state.buildings.ziggurat.count = 1;
    expect(isEraObjectiveComplete(state, 'era4_ziggurat')).toBe(true);
  });

  test('status mostra progresso atual de cada objetivo', () => {
    const status = getEraObjectiveStatus(baseState());
    expect(status[0].progressText).toBe('2/4 aldeões');
    expect(status[0].completed).toBe(false);
    expect(status[1].progressText).toContain('Poço ✗');
  });

  test('avanço de dia registra o objetivo cumprido na crônica', () => {
    const state = baseState();
    state.villagers.push(
      { ...state.villagers[0], id: 'vil-3', name: 'Dara' },
      { ...state.villagers[0], id: 'vil-4', name: 'Ninsun' }
    );
    const { nextState } = advanceSimulationDay(state, 0, calculateProductionRates(state));
    expect(nextState.completedObjectives).toContain('era1_roots');
    expect(nextState.journal.some((e) => e.text.includes('Primeiras Raízes'))).toBe(true);
  });
});

describe('eventos com consequência', () => {
  test('existem 7 eventos, incluindo mercador e seca', () => {
    expect(RANDOM_EVENTS.length).toBe(7);
    expect(RANDOM_EVENTS.map((e) => e.id)).toContain('river_trader');
    expect(RANDOM_EVENTS.map((e) => e.id)).toContain('drought');
  });

  test('todo evento oferece pelo menos 2 escolhas', () => {
    for (const ev of RANDOM_EVENTS) {
      expect(ev.options.length).toBeGreaterThanOrEqual(2);
    }
  });

  test('troca do mercador é proporcional ao que a vila tem', () => {
    const state = baseState();
    state.resources.wood = 10;
    const ev = RANDOM_EVENTS.find((e) => e.id === 'river_trader')!;
    const result = ev.options[0].action(state);
    expect(result.resources?.wood).toBe(0);
    expect(result.resources?.food).toBe(state.resources.food + 15);
  });

  test('abrir os celeiros na seca só anima o quanto foi partilhado', () => {
    const state = baseState();
    state.resources.food = 5;
    const ev = RANDOM_EVENTS.find((e) => e.id === 'drought')!;
    const result = ev.options[1].action(state);
    expect(result.resources?.food).toBe(0);
    expect(result.villagers?.[0].morale).toBe(state.villagers[0].morale + 5);
  });
});
