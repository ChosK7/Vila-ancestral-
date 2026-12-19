export type ResourceType = 'food' | 'wood' | 'stone' | 'clay' | 'knowledge';

export interface Resources {
  food: number;
  wood: number;
  stone: number;
  clay: number;
  knowledge: number;
}

export type JobType =
  | 'idle'
  | 'farmer'
  | 'lumberjack'
  | 'quarryman'
  | 'potter'
  | 'elder'
  | 'guard'
  | 'builder';

export interface Villager {
  id: string;
  name: string;
  gender: 'male' | 'female';
  tunicColor: string; // hex or tailwind class
  hairStyle: 'spiky' | 'side' | 'wavy' | 'elder' | 'bun' | 'bald';
  job: JobType;
  morale: number; // 0 - 100
  health: number; // 0 - 100
  maxHealth: number; // 100
  isFed: boolean;
  workStart: number; // 0.0 to 24.0 (decimal hour)
  workEnd: number;   // 0.0 to 24.0 (decimal hour)
  isWorking?: boolean;
  trait: {
    name: string;
    description: string;
    bonusJob?: JobType;
    multiplier?: number;
  };
}

export interface DailyMission {
  id: string;
  title: string;
  description: string;
  category: 'food' | 'wood' | 'stone' | 'knowledge' | 'build' | 'villagers';
  target: number;
  progress: number;
  rewardText: string;
  rewardXP: number;
  rewardKnowledge?: number;
  rewardResources?: Partial<Resources>;
  unlockJob?: JobType;
  completed: boolean;
  claimed: boolean;
}

export interface Building {
  id: string;
  name: string;
  description: string;
  category: 'housing' | 'production' | 'defense' | 'wonder';
  cost: Partial<Resources>;
  requiredEra: number;
  requiredTech?: string;
  count: number;
  maxCount?: number;
  housingCap?: number;
  benefitsDescription: string;
  icon: string;
  constructionTurnsTotal: number;
  constructionTurnsLeft: number;
}

export interface Technology {
  id: string;
  name: string;
  description: string;
  era: number;
  cost: number; // knowledge cost
  prerequisites: string[];
  unlocked: boolean;
  effectDescription: string;
  icon: string;
}

export interface EraInfo {
  id: number;
  name: string;
  subtitle: string;
  description: string;
  bgPalette: {
    sky: string;
    hills: string;
    fields: string;
    accent: string;
  };
  requiredTechsCount: number;
}

export interface GameEvent {
  id: string;
  title: string;
  description: string;
  imageTheme: 'harvest' | 'wanderers' | 'scout' | 'rain' | 'locust' | 'trader' | 'darkness';
  options: {
    text: string;
    effectText: string;
    action: (state: GameState) => Partial<GameState>;
  }[];
}

export type Season = 'Primavera' | 'Verão' | 'Outono' | 'Inverno';

export interface JournalEntry {
  id: string;
  turn: number;
  year: number;
  season: Season;
  text: string;
}

export interface TurnReport {
  turn: number;
  year: number;
  season: Season;
  foodProduced: number;
  foodConsumed: number;
  woodProduced: number;
  stoneProduced: number;
  clayProduced: number;
  knowledgeProduced: number;
  completedBuildings: string[];
  populationChange: number;
  eventNote?: string;
}

export interface GameState {
  playerName?: string;
  // Nome da vila só pode ser alterado uma vez por save (Fase 3).
  playerNameLocked?: boolean;
  autoAssignIdle?: boolean;
  gameHour: number; // 0.0 to 24.0 (continuous time of day)
  isTimePaused?: boolean;
  villageLevel: number;
  villageXP: number;
  xpToNextLevel: number;
  unlockedJobs: JobType[];
  dailyMissions: DailyMission[];
  woodConsumedPerTurn: number;
  turn: number;
  year: number;
  seasonIndex: number;
  dayOfSeason: number;
  currentEra: number;
  resources: Resources;
  maxStorage: {
    food: number;
    wood: number;
    stone: number;
    clay: number;
  };
  villagers: Villager[];
  buildings: Record<string, Building>;
  technologies: Record<string, Technology>;
  activeEvent: GameEvent | null;
  lastTurnReport: TurnReport | null;
  isGameOver: boolean;
  soundEnabled: boolean;
  gameWon: boolean;
  zigguratStagesCompleted: number;
  /** Crônica da jornada: entradas em ordem cronológica. */
  journal: JournalEntry[];
  /** Objetivos de era já cumpridos (ids de ERA_OBJECTIVES). */
  completedObjectives: string[];
  /** A introdução da história já foi apresentada ao jogador. */
  introSeen: boolean;
  /**
   * Abertura (Fase 4): a primeira fogueira não começa pronta. O jogador
   * precisa recolher madeira e acendê-la antes da primeira noite.
   */
  campfireLit: boolean;
  /** A primeira noite já foi resolvida (evento dos olhos ou derrota). */
  firstNightResolved?: boolean;
  /**
   * Cinemática da escuridão (Fase 4): quando a noite 1 chega sem fogo, a
   * derrota não é instantânea — o breu cobre a vila, olhos vermelhos
   * brilham na escuridão e só depois aparece a mensagem de game over.
   * Fica no estado (e no save) para o jogador não escapar dela
   * recarregando a página no meio da cena.
   */
  darknessCinematic?: boolean;
  /** Como a vila acabou: fome (padrão) ou as trevas da primeira noite. */
  gameOverReason?: 'starvation' | 'darkness';
  /**
   * Descoberta de setores (Fase 4): o mapa começa selvagem — a pedreira
   * só aparece quando a vila chega ao nível 2, e a argila, na era 3.
   */
  quarryDiscovered?: boolean;
  clayDiscovered?: boolean;
  /**
   * Aceleração noturna: ao manter a fogueira alta (2 madeiras), o
   * relógio roda 3x mais rápido até o amanhecer (06:00). O campo é
   * limpo ao amanhecer e não acumula para a noite seguinte.
   */
  nightAccelerated?: boolean;
}
