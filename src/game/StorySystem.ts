import { GameState, JournalEntry } from '../types/game';
import { ERA_OBJECTIVES, ERA_OBJECTIVE_KNOWLEDGE_REWARD } from '../data/story';

export const MAX_JOURNAL_ENTRIES = 100;

function seasonName(seasonIndex: number): JournalEntry['season'] {
  return (['Primavera', 'Verão', 'Outono', 'Inverno'] as const)[seasonIndex] || 'Primavera';
}

/**
 * Cria uma entrada da crônica para o turno atual do estado.
 */
export function createJournalEntry(state: GameState, text: string): JournalEntry {
  const journal = state.journal || [];
  return {
    id: `j-${state.turn}-${journal.length}`,
    turn: state.turn,
    year: state.year,
    season: seasonName(state.seasonIndex),
    text,
  };
}

/**
 * Acrescenta uma entrada à crônica, mantendo no máximo 100 entradas.
 */
export function addJournalEntry(state: GameState, text: string): JournalEntry[] {
  const journal = [...(state.journal || []), createJournalEntry(state, text)];
  return journal.slice(-MAX_JOURNAL_ENTRIES);
}

/**
 * Condição de cada objetivo de era, avaliada sobre o estado atual.
 */
export function isEraObjectiveComplete(state: GameState, objectiveId: string): boolean {
  switch (objectiveId) {
    case 'era1_roots':
      return state.villagers.length >= 4;
    case 'era2_bread_water':
      return (
        (state.buildings.village_well?.count || 0) > 0 &&
        (state.buildings.grain_grinding?.count || 0) > 0
      );
    case 'era3_longhouse':
      return (state.buildings.longhouse?.count || 0) > 0;
    case 'era4_ziggurat':
      return (state.buildings.ziggurat?.count || 0) > 0;
    default:
      return false;
  }
}

export interface EraObjectiveStatus {
  id: string;
  era: number;
  title: string;
  description: string;
  completed: boolean;
  progressText: string;
}

/**
 * Estado dos 4 objetivos de era para exibição (painel de História).
 */
export function getEraObjectiveStatus(state: GameState): EraObjectiveStatus[] {
  const completed = new Set(state.completedObjectives || []);
  return ERA_OBJECTIVES.map((o) => {
    let progressText = '';
    if (o.id === 'era1_roots') progressText = `${state.villagers.length}/4 aldeões`;
    if (o.id === 'era2_bread_water') {
      const well = (state.buildings.village_well?.count || 0) > 0;
      const mill = (state.buildings.grain_grinding?.count || 0) > 0;
      progressText = `Poço ${well ? '✓' : '✗'} · Moenda ${mill ? '✓' : '✗'}`;
    }
    if (o.id === 'era3_longhouse') {
      progressText = (state.buildings.longhouse?.count || 0) > 0 ? 'Construída ✓' : 'Não construída';
    }
    if (o.id === 'era4_ziggurat') {
      progressText = (state.buildings.ziggurat?.count || 0) > 0 ? 'Erguido ✓' : 'Não construído';
    }
    return {
      id: o.id,
      era: o.era,
      title: o.title,
      description: o.description,
      completed: completed.has(o.id) || isEraObjectiveComplete(state, o.id),
      progressText,
    };
  });
}

/**
 * Verifica os objetivos de era ao fim de um dia: cada objetivo cumprido
 * pela primeira vez rende conhecimento e entra para a crônica.
 * Devolve o estado atualizado (recursos, objetivos e crônica).
 */
export function checkEraObjectives(state: GameState): GameState {
  const completed = [...(state.completedObjectives || [])];
  let knowledge = state.resources.knowledge;
  let journal = state.journal || [];
  let changed = false;

  for (const objective of ERA_OBJECTIVES) {
    if (completed.includes(objective.id)) continue;
    if (!isEraObjectiveComplete(state, objective.id)) continue;
    completed.push(objective.id);
    knowledge += ERA_OBJECTIVE_KNOWLEDGE_REWARD;
    journal = addJournalEntry(
      { ...state, journal },
      `🏆 Objetivo cumprido: ${objective.title} (+${ERA_OBJECTIVE_KNOWLEDGE_REWARD} Conhecimento).`
    );
    changed = true;
  }

  if (!changed) return state;
  return {
    ...state,
    completedObjectives: completed,
    resources: { ...state.resources, knowledge },
    journal,
  };
}
