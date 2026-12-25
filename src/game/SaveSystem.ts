import {
  FIRST_NIGHT_EVENT,
  INITIAL_STATE,
  RANDOM_EVENTS,
} from '../data/initialData';
import {
  Building,
  DailyMission,
  GameState,
  JobType,
  JournalEntry,
  Resources,
  Technology,
  TurnReport,
  Villager,
} from '../types/game';

/**
 * Persistência versionada do Vila Ancestral.
 *
 * O formato antigo gravava o GameState "cru" no localStorage. O formato
 * atual usa um envelope com `schemaVersion`, para migrações futuras
 * saberem exatamente o que estão lendo. Saves crus continuam sendo
 * aceitos e migrados; save corrompido ou de uma versão desconhecida
 * volta ao início limpo em vez de travar o jogo numa tela branca.
 */
export const GAME_SAVE_STORAGE_KEY = 'vila_ancestral_save_3d_v2';
export const FACILITY_POSITIONS_STORAGE_KEY =
  'vila_ancestral_facility_positions_v1';
export const SAVE_SCHEMA_VERSION = 1;

export interface SaveStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export type FacilityPositions = Record<string, { x: number; z: number }>;

type UnknownRecord = Record<string, unknown>;

const JOB_TYPES: JobType[] = [
  'idle',
  'farmer',
  'lumberjack',
  'quarryman',
  'potter',
  'elder',
  'guard',
  'builder',
];

function defaultStorage(): SaveStorage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function finiteNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function booleanValue(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function stringValue(value: unknown, fallback: string): string {
  return typeof value === 'string' ? value : fallback;
}

function cloneInitialState(): GameState {
  // INITIAL_STATE só contém dados serializáveis (activeEvent é null);
  // clonar evita que o estado inicial compartilhe objetos aninhados
  // com as constantes de initialData entre um save e outro.
  return JSON.parse(JSON.stringify(INITIAL_STATE)) as GameState;
}

function sanitizeResources(
  value: unknown,
  fallback: Resources
): Resources {
  const raw = isRecord(value) ? value : {};
  return {
    food: finiteNumber(raw.food, fallback.food),
    wood: finiteNumber(raw.wood, fallback.wood),
    stone: finiteNumber(raw.stone, fallback.stone),
    clay: finiteNumber(raw.clay, fallback.clay),
    knowledge: finiteNumber(raw.knowledge, fallback.knowledge),
  };
}

function sanitizeMaxStorage(
  value: unknown,
  fallback: GameState['maxStorage']
): GameState['maxStorage'] {
  const raw = isRecord(value) ? value : {};
  return {
    food: finiteNumber(raw.food, fallback.food),
    wood: finiteNumber(raw.wood, fallback.wood),
    stone: finiteNumber(raw.stone, fallback.stone),
    clay: finiteNumber(raw.clay, fallback.clay),
  };
}

function sanitizeVillager(value: unknown): Villager | null {
  if (!isRecord(value)) return null;
  if (typeof value.id !== 'string' || typeof value.name !== 'string') {
    return null;
  }
  const trait = isRecord(value.trait) ? value.trait : {};
  const job = JOB_TYPES.includes(value.job as JobType)
    ? (value.job as JobType)
    : 'idle';
  const bonusJob = JOB_TYPES.includes(trait.bonusJob as JobType)
    ? (trait.bonusJob as JobType)
    : undefined;
  const hairStyles: Villager['hairStyle'][] = [
    'spiky',
    'side',
    'wavy',
    'elder',
    'bun',
    'bald',
  ];

  return {
    id: value.id,
    name: value.name,
    gender: value.gender === 'female' ? 'female' : 'male',
    tunicColor: stringValue(value.tunicColor, '#8C5A32'),
    hairStyle: hairStyles.includes(value.hairStyle as Villager['hairStyle'])
      ? (value.hairStyle as Villager['hairStyle'])
      : 'spiky',
    job,
    morale: finiteNumber(value.morale, 85),
    health: finiteNumber(value.health, 100),
    maxHealth: finiteNumber(value.maxHealth, 100),
    isFed: booleanValue(value.isFed, true),
    workStart: finiteNumber(value.workStart, 7),
    workEnd: finiteNumber(value.workEnd, 17),
    isWorking:
      typeof value.isWorking === 'boolean' ? value.isWorking : undefined,
    trait: {
      name: stringValue(trait.name, 'Sem traço'),
      description: stringValue(trait.description, ''),
      bonusJob,
      multiplier:
        typeof trait.multiplier === 'number' &&
        Number.isFinite(trait.multiplier)
          ? trait.multiplier
          : undefined,
    },
  };
}

function sanitizeBuildings(
  value: unknown,
  fallback: Record<string, Building>
): Record<string, Building> {
  const raw = isRecord(value) ? value : {};
  const result: Record<string, Building> = {};

  for (const [id, initial] of Object.entries(fallback)) {
    const saved = isRecord(raw[id]) ? raw[id] : {};
    result[id] = {
      ...initial,
      ...saved,
      id: initial.id,
      cost: isRecord(saved.cost)
        ? (saved.cost as Partial<Resources>)
        : initial.cost,
      count: finiteNumber(saved.count, initial.count),
      constructionTurnsTotal: finiteNumber(
        saved.constructionTurnsTotal,
        initial.constructionTurnsTotal
      ),
      constructionTurnsLeft: finiteNumber(
        saved.constructionTurnsLeft,
        initial.constructionTurnsLeft
      ),
    } as Building;
  }
  return result;
}

function sanitizeTechnologies(
  value: unknown,
  fallback: Record<string, Technology>
): Record<string, Technology> {
  const raw = isRecord(value) ? value : {};
  const result: Record<string, Technology> = {};

  for (const [id, initial] of Object.entries(fallback)) {
    const saved = isRecord(raw[id]) ? raw[id] : {};
    result[id] = {
      ...initial,
      ...saved,
      id: initial.id,
      prerequisites: Array.isArray(saved.prerequisites)
        ? saved.prerequisites.filter(
            (item): item is string => typeof item === 'string'
          )
        : initial.prerequisites,
      unlocked: booleanValue(saved.unlocked, initial.unlocked),
      cost: finiteNumber(saved.cost, initial.cost),
      era: finiteNumber(saved.era, initial.era),
    } as Technology;
  }
  return result;
}

function sanitizeDailyMissions(
  value: unknown,
  fallback: DailyMission[]
): DailyMission[] {
  if (!Array.isArray(value)) return fallback;
  return value.filter(
    (mission): mission is DailyMission =>
      isRecord(mission) &&
      typeof mission.id === 'string' &&
      typeof mission.title === 'string' &&
      typeof mission.description === 'string' &&
      typeof mission.target === 'number' &&
      Number.isFinite(mission.target) &&
      typeof mission.progress === 'number' &&
      Number.isFinite(mission.progress)
  );
}

function sanitizeJournal(
  value: unknown,
  fallback: JournalEntry[]
): JournalEntry[] {
  if (!Array.isArray(value)) return fallback;
  return value.filter(
    (entry): entry is JournalEntry =>
      isRecord(entry) &&
      typeof entry.id === 'string' &&
      typeof entry.text === 'string' &&
      typeof entry.turn === 'number' &&
      Number.isFinite(entry.turn) &&
      typeof entry.year === 'number' &&
      Number.isFinite(entry.year)
  );
}

function sanitizeTurnReport(value: unknown): TurnReport | null {
  if (!isRecord(value)) return null;
  const numericFields = [
    'turn',
    'year',
    'foodProduced',
    'foodConsumed',
    'woodProduced',
    'stoneProduced',
    'clayProduced',
    'knowledgeProduced',
    'populationChange',
  ] as const;
  if (
    numericFields.some(
      (field) =>
        typeof value[field] !== 'number' || !Number.isFinite(value[field])
    ) ||
    !Array.isArray(value.completedBuildings)
  ) {
    return null;
  }
  return value as unknown as TurnReport;
}

function looksLikeGameState(value: UnknownRecord): boolean {
  return [
    'resources',
    'villagers',
    'buildings',
    'technologies',
    'turn',
    'gameHour',
  ].some((field) => field in value);
}

function migrateAndSanitizeGameState(raw: UnknownRecord): GameState {
  const initial = cloneInitialState();

  // Migração da abertura (Fase 4): saves antigos não têm campfireLit
  // — neles a fogueira já existia acesa e a noite 1 já passou.
  const campfireLit =
    raw.campfireLit === undefined
      ? true
      : booleanValue(raw.campfireLit, initial.campfireLit);
  const firstNightResolved =
    raw.campfireLit === undefined
      ? true
      : booleanValue(raw.firstNightResolved, initial.firstNightResolved ?? false);
  // Migração dos setores (Fase 4): saves antigos já tinham pedreira
  // e argila à vista e funcionais — contam como descobertos.
  const quarryDiscovered =
    raw.quarryDiscovered === undefined
      ? true
      : booleanValue(raw.quarryDiscovered, initial.quarryDiscovered ?? false);
  const clayDiscovered =
    raw.clayDiscovered === undefined
      ? true
      : booleanValue(raw.clayDiscovered, initial.clayDiscovered ?? false);

  // Eventos têm funções (action) e não sobrevivem ao JSON: restaura o
  // evento canônico pelo id; id desconhecido vira nenhum evento.
  const rawEvent = isRecord(raw.activeEvent) ? raw.activeEvent : null;
  const activeEvent = rawEvent
    ? (RANDOM_EVENTS.find((event) => event.id === rawEvent.id) ??
      (rawEvent.id === FIRST_NIGHT_EVENT.id ? FIRST_NIGHT_EVENT : null))
    : null;

  const seasonIndex = finiteNumber(raw.seasonIndex, initial.seasonIndex);

  return {
    ...initial,
    playerName:
      typeof raw.playerName === 'string' ? raw.playerName : initial.playerName,
    playerNameLocked: booleanValue(
      raw.playerNameLocked,
      initial.playerNameLocked ?? false
    ),
    autoAssignIdle: booleanValue(
      raw.autoAssignIdle,
      initial.autoAssignIdle ?? true
    ),
    gameHour: finiteNumber(raw.gameHour, initial.gameHour),
    // O botão de pausa não existe mais: um save antigo com
    // isTimePaused: true deixaria o relógio parado para sempre.
    isTimePaused: false,
    villageLevel: finiteNumber(raw.villageLevel, initial.villageLevel),
    villageXP: finiteNumber(raw.villageXP, initial.villageXP),
    xpToNextLevel: finiteNumber(raw.xpToNextLevel, initial.xpToNextLevel),
    unlockedJobs: Array.isArray(raw.unlockedJobs)
      ? raw.unlockedJobs.filter((job): job is JobType =>
          JOB_TYPES.includes(job as JobType)
        )
      : initial.unlockedJobs,
    dailyMissions: sanitizeDailyMissions(
      raw.dailyMissions,
      initial.dailyMissions
    ),
    woodConsumedPerTurn: finiteNumber(
      raw.woodConsumedPerTurn,
      initial.woodConsumedPerTurn
    ),
    turn: finiteNumber(raw.turn, initial.turn),
    year: finiteNumber(raw.year, initial.year),
    seasonIndex:
      Number.isInteger(seasonIndex) && seasonIndex >= 0 && seasonIndex <= 3
        ? seasonIndex
        : initial.seasonIndex,
    dayOfSeason: finiteNumber(raw.dayOfSeason, initial.dayOfSeason),
    currentEra: finiteNumber(raw.currentEra, initial.currentEra),
    resources: sanitizeResources(raw.resources, initial.resources),
    maxStorage: sanitizeMaxStorage(raw.maxStorage, initial.maxStorage),
    villagers: Array.isArray(raw.villagers)
      ? raw.villagers
          .map(sanitizeVillager)
          .filter((villager): villager is Villager => villager !== null)
      : initial.villagers,
    buildings: sanitizeBuildings(raw.buildings, initial.buildings),
    technologies: sanitizeTechnologies(
      raw.technologies,
      initial.technologies
    ),
    activeEvent,
    lastTurnReport: sanitizeTurnReport(raw.lastTurnReport),
    isGameOver: booleanValue(raw.isGameOver, initial.isGameOver),
    soundEnabled: booleanValue(raw.soundEnabled, initial.soundEnabled),
    gameWon: booleanValue(raw.gameWon, initial.gameWon),
    zigguratStagesCompleted: finiteNumber(
      raw.zigguratStagesCompleted,
      initial.zigguratStagesCompleted
    ),
    journal: sanitizeJournal(raw.journal, initial.journal),
    completedObjectives: Array.isArray(raw.completedObjectives)
      ? raw.completedObjectives.filter(
          (item): item is string => typeof item === 'string'
        )
      : initial.completedObjectives,
    introSeen: booleanValue(raw.introSeen, initial.introSeen),
    campfireLit,
    firstNightResolved,
    darknessCinematic: booleanValue(
      raw.darknessCinematic,
      initial.darknessCinematic ?? false
    ),
    gameOverReason:
      raw.gameOverReason === 'darkness' || raw.gameOverReason === 'starvation'
        ? raw.gameOverReason
        : undefined,
    quarryDiscovered,
    clayDiscovered,
    nightAccelerated: booleanValue(
      raw.nightAccelerated,
      initial.nightAccelerated ?? false
    ),
  };
}

export function serializeGameState(state: GameState): string {
  return JSON.stringify({
    schemaVersion: SAVE_SCHEMA_VERSION,
    state,
  });
}

function tryParseGameStateSave(raw: string | null): GameState | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return null;

    if ('schemaVersion' in parsed || 'state' in parsed) {
      if (parsed.schemaVersion !== SAVE_SCHEMA_VERSION) return null;
      if (!isRecord(parsed.state) || !looksLikeGameState(parsed.state)) {
        return null;
      }
      return migrateAndSanitizeGameState(parsed.state);
    }

    // Formato antigo: o próprio GameState, sem envelope.
    if (!looksLikeGameState(parsed)) return null;
    return migrateAndSanitizeGameState(parsed);
  } catch {
    return null;
  }
}

export function parseGameStateSave(raw: string | null): GameState {
  return tryParseGameStateSave(raw) ?? cloneInitialState();
}

/**
 * Resumo do save para a tela de título decidir se existe um
 * "Continuar" — e o que mostrar nele — sem montar o jogo. Save
 * ausente, corrompido ou de versão desconhecida retorna null: para o
 * menu, é como se nunca houvesse vila salva.
 */
export interface SavedGameSummary {
  playerName: string;
  turn: number;
  year: number;
  seasonIndex: number;
  dayOfSeason: number;
  villagersCount: number;
  villageLevel: number;
  introSeen: boolean;
  campfireLit: boolean;
  isGameOver: boolean;
}

export function inspectSavedGame(
  storage: SaveStorage | null = defaultStorage()
): SavedGameSummary | null {
  try {
    const state = tryParseGameStateSave(
      storage?.getItem(GAME_SAVE_STORAGE_KEY) ?? null
    );
    if (!state) return null;
    return {
      playerName: state.playerName ?? 'Líder da Vila',
      turn: state.turn,
      year: state.year,
      seasonIndex: state.seasonIndex,
      dayOfSeason: state.dayOfSeason,
      villagersCount: state.villagers.length,
      villageLevel: state.villageLevel,
      introSeen: state.introSeen,
      campfireLit: state.campfireLit ?? true,
      isGameOver: state.isGameOver,
    };
  } catch {
    return null;
  }
}

export function loadGameState(
  storage: SaveStorage | null = defaultStorage()
): GameState {
  try {
    return parseGameStateSave(storage?.getItem(GAME_SAVE_STORAGE_KEY) ?? null);
  } catch {
    return cloneInitialState();
  }
}

export function saveGameState(
  state: GameState,
  storage: SaveStorage | null = defaultStorage()
): void {
  try {
    storage?.setItem(GAME_SAVE_STORAGE_KEY, serializeGameState(state));
  } catch {
    // Armazenamento cheio/indisponível não pode derrubar o jogo.
  }
}

function sanitizeFacilityPositions(
  value: unknown,
  defaults: FacilityPositions
): FacilityPositions {
  const result: FacilityPositions = {};
  for (const [id, position] of Object.entries(defaults)) {
    result[id] = { ...position };
  }
  if (!isRecord(value)) return result;

  for (const [id, position] of Object.entries(value)) {
    if (
      isRecord(position) &&
      typeof position.x === 'number' &&
      Number.isFinite(position.x) &&
      typeof position.z === 'number' &&
      Number.isFinite(position.z)
    ) {
      result[id] = { x: position.x, z: position.z };
    }
  }
  return result;
}

export function serializeFacilityPositions(
  positions: FacilityPositions
): string {
  return JSON.stringify({
    schemaVersion: SAVE_SCHEMA_VERSION,
    positions,
  });
}

export function parseFacilityPositionsSave(
  raw: string | null,
  defaults: FacilityPositions
): FacilityPositions {
  if (!raw) return sanitizeFacilityPositions(null, defaults);
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return sanitizeFacilityPositions(null, defaults);

    if ('schemaVersion' in parsed || 'positions' in parsed) {
      if (parsed.schemaVersion !== SAVE_SCHEMA_VERSION) {
        return sanitizeFacilityPositions(null, defaults);
      }
      return sanitizeFacilityPositions(parsed.positions, defaults);
    }

    // Formato antigo: o registro de posições, sem envelope.
    return sanitizeFacilityPositions(parsed, defaults);
  } catch {
    return sanitizeFacilityPositions(null, defaults);
  }
}

export function loadFacilityPositions(
  defaults: FacilityPositions,
  storage: SaveStorage | null = defaultStorage()
): FacilityPositions {
  try {
    return parseFacilityPositionsSave(
      storage?.getItem(FACILITY_POSITIONS_STORAGE_KEY) ?? null,
      defaults
    );
  } catch {
    return sanitizeFacilityPositions(null, defaults);
  }
}

export function saveFacilityPositions(
  positions: FacilityPositions,
  storage: SaveStorage | null = defaultStorage()
): void {
  try {
    storage?.setItem(
      FACILITY_POSITIONS_STORAGE_KEY,
      serializeFacilityPositions(positions)
    );
  } catch {
    // Armazenamento cheio/indisponível não pode derrubar o jogo.
  }
}

export function clearSavedGame(
  storage: SaveStorage | null = defaultStorage()
): void {
  try {
    storage?.removeItem(GAME_SAVE_STORAGE_KEY);
    storage?.removeItem(FACILITY_POSITIONS_STORAGE_KEY);
  } catch {
    // Mesmo sem conseguir limpar, o reinício em memória continua.
  }
}
