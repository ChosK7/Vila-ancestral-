import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { GameState, JobType, Villager } from './types/game';
import { FIRST_NIGHT_EVENT, INITIAL_STATE, RANDOM_EVENTS } from './data/initialData';
import { ThreeVillageScene, FACILITY_STORAGE_KEY } from './three/ThreeVillageScene';
import { ExpandableResourceBar } from './components/ExpandableResourceBar';
import { TaskAssignmentBar } from './components/TaskAssignmentBar';
import { BuildingPanel } from './components/BuildingPanel';
import { TechTreeModal } from './components/TechTreeModal';
import { CelestialTimeCycle } from './components/CelestialTimeCycle';
import { TurnReportModal } from './components/TurnReportModal';
import { EventModal } from './components/EventModal';
import { HelpModal } from './components/HelpModal';
import { VictoryModal } from './components/VictoryModal';
import { IntroModal } from './components/IntroModal';
import { StoryModal } from './components/StoryModal';
import { DarknessCinematic } from './components/DarknessCinematic';
import { addJournalEntry } from './game/StorySystem';
import { audio } from './utils/audio';
import {
  useGameClock,
  activateNightAcceleration,
  canAccelerateNight,
  getNightAccelerationCost,
  isNightHour,
} from './game/GameClock';
import {
  calculateProductionRates,
  depositGatheredResource,
  canAffordVillagerRecruitment,
  deductVillagerRecruitmentCost,
  canResearchTech,
  deductTechResearchCost,
  addKnowledgeReward,
} from './game/ResourceSystem';
import {
  assignVillagerToJob,
  unassignVillagerFromJob,
  applyAutoAssignIdle,
  toggleAutoAssignIdle,
  finalizeRecruitedVillagers,
} from './game/JobSystem';
import {
  calculateHousingCapacity,
  startBuildingConstruction,
} from './game/BuildingSystem';
import { advanceSimulationDay } from './game/Simulation';
import { CAMPFIRE_WOOD_COST, canLightCampfire } from './game/OpeningSystem';
import { checkSectorDiscovery } from './game/SectorSystem';
import { updateVillagerWorkStatus } from './game/ScheduleSystem';
import {
  BookOpen,
  Edit2,
  Hammer,
  HelpCircle,
  Menu,
  Play,
  Volume2,
  VolumeX,
} from 'lucide-react';

const STORAGE_KEY = 'vila_ancestral_save_3d_v2';

export default function App() {
  const [gameState, setGameState] = useState<GameState>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.activeEvent) {
          const canonical =
            RANDOM_EVENTS.find((e) => e.id === parsed.activeEvent.id) ||
            (parsed.activeEvent.id === FIRST_NIGHT_EVENT.id ? FIRST_NIGHT_EVENT : null);
          parsed.activeEvent = canonical || null;
        }
        // Migração da abertura (Fase 4): saves antigos não têm campfireLit
        // — neles a fogueira já existia acesa e a noite 1 já passou.
        if (parsed.campfireLit === undefined) {
          parsed.campfireLit = true;
          parsed.firstNightResolved = true;
        }
        // Migração dos setores (Fase 4): saves antigos já tinham pedreira
        // e argila à vista e funcionais — contam como descobertos.
        if (parsed.quarryDiscovered === undefined) parsed.quarryDiscovered = true;
        if (parsed.clayDiscovered === undefined) parsed.clayDiscovered = true;
        return parsed;
      }
    } catch (e) {
      // fallback
    }
    return INITIAL_STATE;
  });

  // UI Drawer / Modal states
  const [isResourceExpanded, setIsResourceExpanded] = useState(false);
  const [isTaskBarExpanded, setIsTaskBarExpanded] = useState(false);
  const [isBuildingDrawerOpen, setIsBuildingDrawerOpen] = useState(false);
  const [isTechTreeOpen, setIsTechTreeOpen] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [isStoryOpen, setIsStoryOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [selectedVillagerId, setSelectedVillagerId] = useState<string | null>(null);
  // Abertura (Fase 4): o aviso da fogueira pode ser dispensado — o
  // objetivo continua na aba Missões até ser concluído.
  const [isCampfireBannerDismissed, setIsCampfireBannerDismissed] = useState(false);

  // Player name editing state
  const [isEditingName, setIsEditingName] = useState(false);
  const [tempPlayerName, setTempPlayerName] = useState('');

  // Save state on change
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(gameState));
    } catch (e) {
      // Ignore
    }
  }, [gameState]);

  // Synchronize audio manager
  useEffect(() => {
    audio.setEnabled(gameState.soundEnabled);
  }, [gameState.soundEnabled]);

  // A hora do jogo alimenta o ambiente (pássaros só de dia).
  useEffect(() => {
    audio.setGameHour(gameState.gameHour ?? 6.0);
  }, [gameState.gameHour]);

  // A fogueira acesa liga o estalo de brasa no ambiente.
  useEffect(() => {
    audio.setCampfireLit(gameState.campfireLit ?? true);
  }, [gameState.campfireLit]);

  // Production rates calculation via ResourceSystem
  const rates = useMemo(() => calculateProductionRates(gameState), [gameState]);

  // Automatic Day / Turn completion when 24-hour cycle completes
  const executeAutoDayAdvance = useCallback(
    (prev: GameState, remainingHour: number): GameState => {
      audio.playTurn();
      const { nextState, shouldPlayAlert } = advanceSimulationDay(prev, remainingHour, rates);
      if (shouldPlayAlert) {
        audio.playAlert();
      }
      return nextState;
    },
    [rates]
  );

  // AUTOMATIC TIME CYCLE (gerenciado pelo módulo GameClock).
  // Modais de decisão/leitura pausam o relógio: com o dia de
  // 3 minutos, ler ajuda/história ou decidir construção/pesquisa
  // não pode custar tempo de jogo. Evento, relatório da estação,
  // intro, vitória e cinemática pausam pelo próprio GameState
  // (ver isGameClockPaused). Painéis de jogo (tarefas, recursos,
  // menu) não pausam — são controles, não leitura.
  const isDecisionModalOpen =
    isBuildingDrawerOpen || isTechTreeOpen || isHelpOpen || isStoryOpen;
  useGameClock(setGameState, executeAutoDayAdvance, isDecisionModalOpen);

  // Descoberta de setores (Fase 4): a pedreira aparece no nível 2 da
  // vila e a argila, na era 3. O pedreiro é desbloqueado junto com a
  // pedreira; a argila libera o desbloqueio do oleiro no painel de tarefas.
  useEffect(() => {
    setGameState((prev) => {
      const result = checkSectorDiscovery(prev);
      if (result.newlyDiscovered.length === 0) return prev;
      let next: GameState = {
        ...prev,
        quarryDiscovered: result.quarryDiscovered,
        clayDiscovered: result.clayDiscovered,
        unlockedJobs: result.unlockJobs.length
          ? [...prev.unlockedJobs, ...result.unlockJobs]
          : prev.unlockedJobs,
      };
      if (result.newlyDiscovered.includes('quarry')) {
        next = {
          ...next,
          journal: addJournalEntry(
            next,
            '🪨 Os aldeões encontraram uma pedreira nas colinas! A pedra agora pode ser extraída — o ofício de Pedreiro foi desbloqueado.'
          ),
        };
      }
      if (result.newlyDiscovered.includes('clay')) {
        next = {
          ...next,
          journal: addJournalEntry(
            next,
            '🧱 Com a Era 3, os aldeões encontraram campos de argila na margem do rio. O ofício de Oleiro pode ser desbloqueado.'
          ),
        };
      }
      return next;
    });
  }, [gameState.villageLevel, gameState.currentEra]);

  // Add 1 villager to a task
  const handleAddTaskVillager = (job: JobType) => {
    setGameState((prev) => ({
      ...prev,
      villagers: assignVillagerToJob(prev.villagers, job),
    }));
  };

  // Remove 1 villager from a task
  const handleRemoveTaskVillager = (job: JobType) => {
    setGameState((prev) => ({
      ...prev,
      villagers: unassignVillagerFromJob(prev.villagers, job),
    }));
  };

  // Distribute idle villagers immediately to greatest need
  const handleAutoAssignNow = () => {
    audio.playWood();
    setGameState((prev) => applyAutoAssignIdle(prev, rates));
  };

  // Toggle autoAssignIdle
  const handleToggleAutoAssign = () => {
    setGameState(toggleAutoAssignIdle);
  };

  // Recruit new villager (automatically assigned if auto-assign is on)
  const handleRecruitVillager = () => {
    const housingCap = calculateHousingCapacity(gameState.buildings);

    if (gameState.villagers.length >= housingCap || !canAffordVillagerRecruitment(gameState.resources.food)) {
      return;
    }

    audio.playRecruit();

    const names = [
      'Gudea', 'Naram', 'Shulgi', 'Ur-Nammu', 'Rimush', 'Kubi', 'Puabi', 'Tiamat',
      'Gilgamesh', 'Aya', 'Eresh', 'Sin', 'Nanna', 'Lugal', 'Babu', 'Enheduanna'
    ];
    const availableNames = names.filter((n) => !gameState.villagers.some((v) => v.name === n));
    const randomName =
      availableNames.length > 0
        ? availableNames[Math.floor(Math.random() * availableNames.length)]
        : `Aldeão ${gameState.villagers.length + 1}`;
    const colors = ['#8C5A32', '#4A7C8E', '#A66B38', '#5E748B', '#7A9A60', '#B8860B'];
    const hairs: ('spiky' | 'side' | 'wavy' | 'bun')[] = ['spiky', 'side', 'wavy', 'bun'];

    const traits = [
      {
        name: 'Ceifador Veloz',
        description: '+20% de produção como Agricultor',
        bonusJob: 'farmer' as JobType,
        multiplier: 1.2,
      },
      {
        name: 'Força de Titã',
        description: '+20% de produção como Lenhador',
        bonusJob: 'lumberjack' as JobType,
        multiplier: 1.2,
      },
      {
        name: 'Olho Mineral',
        description: '+20% de produção como Pedreiro',
        bonusJob: 'quarryman' as JobType,
        multiplier: 1.2,
      },
      {
        name: 'Mente Curiosa',
        description: '+20% de produção como Ancião',
        bonusJob: 'elder' as JobType,
        multiplier: 1.2,
      },
      {
        name: 'Espírito Valente',
        description: '+15% de Defesa como Guarda',
        bonusJob: 'guard' as JobType,
        multiplier: 1.15,
      },
    ];

    const newVil: Villager = {
      id: `vil-${Date.now()}`,
      name: randomName,
      gender: Math.random() > 0.5 ? 'male' : 'female',
      tunicColor: colors[Math.floor(Math.random() * colors.length)],
      hairStyle: hairs[Math.floor(Math.random() * hairs.length)],
      job: 'idle',
      morale: 85,
      health: 100,
      maxHealth: 100,
      isFed: true,
      workStart: 7.0,
      workEnd: 17.0,
      isWorking: false,
      trait: traits[Math.floor(Math.random() * traits.length)],
    };

    setGameState((prev) => {
      const allVillagers = [...prev.villagers, newVil];
      const finalizedVillagers = finalizeRecruitedVillagers(allVillagers, prev, rates);

      return {
        ...prev,
        resources: deductVillagerRecruitmentCost(prev.resources),
        villagers: finalizedVillagers,
        journal: addJournalEntry(prev, `👶 ${newVil.name} juntou-se à vila.`),
      };
    });
  };

  // Fecha a introdução da história (só aparece uma vez por save).
  // É o primeiro toque do jogador, então a música de fundo e o
  // ambiente (vento, pássaros) começam aqui.
  const handleCloseIntro = () => {
    audio.startAmbience();
    setGameState((prev) => ({ ...prev, introSeen: true }));
  };

  // Update individual villager work schedule
  const handleUpdateVillagerSchedule = (
    villagerId: string,
    workStart: number,
    workEnd: number
  ) => {
    setGameState((prev) => {
      const updatedVillagers = prev.villagers.map((v) =>
        v.id === villagerId ? { ...v, workStart, workEnd } : v
      );
      return {
        ...prev,
        villagers: updateVillagerWorkStatus(updatedVillagers, prev.gameHour ?? 6.0),
      };
    });
  };

  // Unlock a collection job
  const handleUnlockJob = (job: JobType) => {
    setGameState((prev) => {
      if (prev.unlockedJobs?.includes(job)) return prev;
      audio.playFanfare();
      return {
        ...prev,
        unlockedJobs: [...(prev.unlockedJobs || ['farmer', 'lumberjack', 'quarryman']), job],
      };
    });
  };

  // Claim Daily Mission Reward
  const handleClaimMissionReward = (missionId: string) => {
    setGameState((prev) => {
      const mission = prev.dailyMissions?.find((m) => m.id === missionId);
      if (!mission || mission.claimed || !mission.completed) return prev;

      audio.playFanfare();

      let newXP = (prev.villageXP || 0) + mission.rewardXP;
      let newLevel = prev.villageLevel || 1;
      let nextXP = prev.xpToNextLevel || 100;
      let newUnlockedJobs = [...(prev.unlockedJobs || ['farmer', 'lumberjack', 'quarryman'])];

      // Check level up
      if (newXP >= nextXP) {
        newLevel += 1;
        newXP = newXP - nextXP;
        nextXP = Math.round(nextXP * 1.6);
        // Level up unlocks jobs!
        if (newLevel >= 2 && !newUnlockedJobs.includes('potter')) {
          newUnlockedJobs.push('potter');
        }
        if (newLevel >= 2 && !newUnlockedJobs.includes('elder')) {
          newUnlockedJobs.push('elder');
        }
        if (newLevel >= 3 && !newUnlockedJobs.includes('guard')) {
          newUnlockedJobs.push('guard');
        }
      }

      if (mission.unlockJob && !newUnlockedJobs.includes(mission.unlockJob)) {
        newUnlockedJobs.push(mission.unlockJob);
      }

      // Mark claimed and keep mission state updated
      const updatedMissions = prev.dailyMissions.map((m) => {
        if (m.id === missionId) {
          return { ...m, claimed: true };
        }
        return m;
      });

      return {
        ...prev,
        villageXP: newXP,
        villageLevel: newLevel,
        xpToNextLevel: nextXP,
        unlockedJobs: newUnlockedJobs,
        resources: addKnowledgeReward(prev.resources, mission.rewardKnowledge || 0),
        dailyMissions: updatedMissions,
      };
    });
  };

  // Start construction via BuildingSystem
  const handleStartConstruction = (buildingId: string) => {
    setGameState((prev) => {
      const { success, updatedBuildings, updatedResources } = startBuildingConstruction(
        prev.buildings,
        prev.resources,
        buildingId,
        prev.currentEra,
        prev.technologies
      );
      if (!success) return prev;
      return {
        ...prev,
        resources: updatedResources,
        buildings: updatedBuildings,
      };
    });
  };

  // Research Tech
  const handleResearchTech = (techId: string) => {
    setGameState((prev) => {
      const tech = prev.technologies[techId];
      if (!tech || !canResearchTech(prev, tech)) return prev;

      return {
        ...prev,
        resources: deductTechResearchCost(prev.resources, tech.cost),
        technologies: {
          ...prev.technologies,
          [techId]: { ...tech, unlocked: true },
        },
      };
    });
  };

  // Resolve Event
  const handleResolveEventOption = (optionIndex: number) => {
    if (!gameState.activeEvent) return;

    // Look up canonical event to guarantee action function exists even if state had been serialized
    const canonicalEvent =
      RANDOM_EVENTS.find((e) => e.id === gameState.activeEvent?.id) ||
      (gameState.activeEvent?.id === FIRST_NIGHT_EVENT.id ? FIRST_NIGHT_EVENT : undefined);
    const targetOption = canonicalEvent?.options[optionIndex] || gameState.activeEvent.options[optionIndex];

    if (targetOption && typeof targetOption.action === 'function') {
      try {
        const updates = targetOption.action(gameState);
        const eventTitle = gameState.activeEvent.title;
        setGameState((prev) => ({
          ...prev,
          ...updates,
          activeEvent: null,
          journal: addJournalEntry(prev, `📜 ${eventTitle}: ${targetOption.text} — ${targetOption.effectText}`),
        }));
        return;
      } catch (err) {
        console.error('Error executing event action:', err);
      }
    }

    setGameState((prev) => ({ ...prev, activeEvent: null }));
  };

  // Toggle Sound
  const handleToggleSound = () => {
    setGameState((prev) => {
      const nextVal = !prev.soundEnabled;
      audio.setEnabled(nextVal);
      return { ...prev, soundEnabled: nextVal };
    });
  };

  // Chave que força a cena 3D a remontar do zero num recomeço.
  const [sceneKey, setSceneKey] = useState(0);

  // Reinício de verdade (derrota ou vitória): limpa o save, as posições
  // das instalações e remonta a cena 3D — as pilhas de madeira e os
  // arbustos voltam, a câmera volta ao centro e o aviso da fogueira
  // reaparece. O reinício antigo só trocava o estado e deixava o mapa
  // no estado anterior (por isso "não reiniciava de fato").
  const performFullReset = () => {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(FACILITY_STORAGE_KEY);
    setIsCampfireBannerDismissed(false);
    setSelectedVillagerId(null);
    setSceneKey((k) => k + 1);
    setGameState(INITIAL_STATE);
  };

  // Reset Game (só a tela de vitória usa: recomeçar depois de vencer)
  const handleResetGame = () => {
    if (window.confirm('Deseja realmente recomeçar a vila com os 2 aldeões iniciais?')) {
      performFullReset();
    }
  };

  // Restart after game over (o botão da tela de derrota já é a confirmação)
  const handleRestartAfterGameOver = () => {
    performFullReset();
  };

  // Fim da cinemática da escuridão: só agora a derrota se confirma e a
  // mensagem de game over aparece — o breu já cobriu tudo.
  const handleDarknessCinematicComplete = useCallback(() => {
    setGameState((prev) => ({
      ...prev,
      isGameOver: true,
      gameOverReason: 'darkness',
      darknessCinematic: false,
    }));
  }, []);

  // Abertura (Fase 4): acender a primeira fogueira. Custa madeira, é
  // instantâneo e só existe enquanto a fogueira ainda não foi acesa.
  const handleLightCampfire = () => {
    if (gameState.campfireLit) return;
    if (!canLightCampfire(gameState.resources.wood)) return;
    audio.playWood();
    setGameState((prev) => ({
      ...prev,
      resources: {
        ...prev.resources,
        wood: prev.resources.wood - CAMPFIRE_WOOD_COST,
      },
      campfireLit: true,
      journal: addJournalEntry(
        prev,
        '🔥 A primeira fogueira foi acesa. A chama afasta o breu — a noite não os pegará desprevenidos.'
      ),
    }));
  };

  // Manter a fogueira alta: acelera a noite 3x até o amanhecer. O
  // custo sobe com o nível da vila (2 madeiras no nível 1, +1 por
  // nível) e é descontado uma única vez por noite.
  const handleAccelerateNight = () => {
    if (!canAccelerateNight(gameState)) return;
    audio.playWood();
    setGameState((prev) => activateNightAcceleration(prev));
  };

  // Real-time small deposit from 3D villager carrying goods to storehouse
  const handleVillagerGathers = (resource: 'food' | 'wood' | 'stone' | 'clay', amount: number) => {
    setGameState((prev) => ({
      ...prev,
      resources: depositGatheredResource(prev.resources, prev.maxStorage, resource, amount),
    }));
  };

  // Voltar ao menu principal (⋯) a partir de um painel lateral: fecha o
  // painel aberto e reabre o menu, sem precisar fechar tudo e reabrir.
  const handleBackToMenu = () => {
    setIsTechTreeOpen(false);
    setIsHelpOpen(false);
    setIsStoryOpen(false);
    setIsBuildingDrawerOpen(false);
    setIsResourceExpanded(false);
    setIsMobileMenuOpen(true);
  };

  // Save edited player name — só pode ser alterado uma vez por save.
  const savePlayerName = () => {
    const trimmed = tempPlayerName.trim();
    if (trimmed) {
      setGameState((prev) => ({ ...prev, playerName: trimmed, playerNameLocked: true }));
    }
    setIsEditingName(false);
  };

  return (
    <div className="h-screen w-screen overflow-hidden relative bg-[#DCE7EB] font-sans selection:bg-[#DEB887] select-none">
      {/* 1. FULLSCREEN 3D GAME VIEWPORT (Takes the whole screen edge-to-edge) */}
      <ThreeVillageScene
        key={sceneKey}
        gameState={gameState}
        selectedVillagerId={selectedVillagerId}
        onSelectVillager={(v) => setSelectedVillagerId(v ? v.id : null)}
        onVillagerGathers={handleVillagerGathers}
        onUpdateVillagerSchedule={handleUpdateVillagerSchedule}
      />

      {/* 2. TOP SINGLE LINE HEADER: "apenas uma linha superior com: Nome do jogador. Barra de recursos expansível ao clicar para recursos que não aparecem." */}
      <header
        className={`fixed top-0 left-0 right-0 z-30 h-14 backdrop-blur-md border-b-3 px-2 sm:px-5 flex items-center justify-between gap-1 transition-colors ${
          isNightHour(gameState.gameHour ?? 15.0)
            ? 'bg-[#F5EAD9] border-[#C9A227] shadow-[0_3px_14px_rgba(0,0,0,0.55)]'
            : 'bg-[#F5EAD9]/95 border-[#33261D] shadow-md'
        }`}
      >
        {/* Left: Player Name & Season */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {/* Player Name (Clickable / Editable) */}
          {isEditingName ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                savePlayerName();
              }}
              className="flex items-center gap-1"
            >
              <input
                type="text"
                value={tempPlayerName}
                onChange={(e) => setTempPlayerName(e.target.value)}
                onBlur={savePlayerName}
                autoFocus
                maxLength={24}
                className="bg-white border-2 border-[#33261D] rounded-lg px-2 py-0.5 text-xs font-display font-black text-[#2C241E] w-32 sm:w-44 focus:outline-none focus:ring-2 focus:ring-[#C9A227]"
              />
              <button
                type="submit"
                className="text-xs bg-[#33261D] text-white px-2 py-0.5 rounded font-bold cursor-pointer"
              >
                ✓
              </button>
            </form>
          ) : gameState.playerNameLocked ? (
            <div
              className="flex items-center gap-1.5 px-1.5 sm:px-2 py-1 rounded-xl bg-[#FFFBF5] border-2 border-[#33261D] shadow-2xs"
              title="O nome da vila só pode ser alterado uma vez"
            >
              <span className="text-sm">👑</span>
              <div className="text-left min-w-0">
                <span className="text-[9px] font-bold text-stone-500 uppercase tracking-wider block leading-none">
                  Jogador
                </span>
                <span className="font-display font-black text-xs sm:text-sm text-[#2C241E] leading-tight flex items-center gap-1">
                  <span className="max-w-[88px] sm:max-w-none truncate">{gameState.playerName || 'Líder Tribal'}</span>
                  <span className="text-[10px] hidden sm:inline" title="Nome travado">🔒</span>
                </span>
              </div>
            </div>
          ) : (
            <button
              onClick={() => {
                setTempPlayerName(gameState.playerName || 'Líder Tribal');
                setIsEditingName(true);
              }}
              className="group flex items-center gap-1.5 px-1.5 sm:px-2 py-1 rounded-xl bg-[#FFFBF5] border-2 border-[#33261D] hover:bg-[#EFE4CE] transition-all cursor-pointer shadow-2xs"
              title="Clique para editar o Nome do Jogador (só pode ser alterado uma vez)"
            >
              <span className="text-sm">👑</span>
              <div className="text-left min-w-0">
                <span className="text-[9px] font-bold text-stone-500 uppercase tracking-wider block leading-none">
                  Jogador
                </span>
                <span className="font-display font-black text-xs sm:text-sm text-[#2C241E] leading-tight flex items-center gap-1">
                  <span className="max-w-[88px] sm:max-w-none truncate">{gameState.playerName || 'Líder Tribal'}</span>
                  <Edit2 size={10} className="text-stone-400 group-hover:text-stone-700 hidden sm:inline" />
                </span>
              </div>
            </button>
          )}

          {/* Compact Season & Year Badge */}
          <div className="hidden md:flex items-center gap-1.5 bg-[#FAF3E7] border-2 border-stone-300 px-2.5 py-1 rounded-xl text-xs font-semibold text-stone-700">
            <span>{['🌱', '☀️', '🍂', '❄️'][gameState.seasonIndex]}</span>
            <span className="font-display font-extrabold text-[#78350F]">
              {['Primavera', 'Verão', 'Outono', 'Inverno'][gameState.seasonIndex]}
            </span>
            <span className="text-stone-400">·</span>
            <span className="text-[11px] font-mono font-bold">Ano {gameState.year}</span>
          </div>
        </div>

        {/* Center: Expandable Resource Bar (Expands on click to show hidden resources like Clay, Knowledge, Defense) */}
        <div className="flex items-center justify-center">
          <ExpandableResourceBar
            gameState={gameState}
            isExpanded={isResourceExpanded}
            onToggleExpand={() => setIsResourceExpanded(!isResourceExpanded)}
            rates={rates}
          />
        </div>

        {/* Right: Action Buttons & Navigation.
            O botão de Tarefas não fica aqui: a única entrada é o botão
            flutuante "Designar Tarefas" na parte inferior da tela. */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Buildings Menu Toggle */}
          <button
            onClick={() => {
              audio.playWood();
              setIsBuildingDrawerOpen(!isBuildingDrawerOpen);
            }}
            className={`px-2.5 sm:px-3 py-1.5 rounded-xl border-2 font-display font-bold text-xs hidden md:flex items-center gap-1.5 transition-all shadow-xs cursor-pointer ${
              isBuildingDrawerOpen
                ? 'bg-[#33261D] text-white border-[#33261D]'
                : 'bg-[#FFFDF9] text-stone-900 border-[#33261D] hover:bg-[#EBDDC8]'
            }`}
            title="Construções da vila"
          >
            <Hammer size={14} />
            <span className="hidden sm:inline">Construir</span>
          </button>

          {/* Tech Tree Modal Button */}
          <button
            onClick={() => {
              audio.playWood();
              setIsTechTreeOpen(true);
            }}
            className="px-2.5 sm:px-3 py-1.5 rounded-xl border-2 border-[#33261D] bg-[#FFFDF9] font-display font-bold text-xs text-stone-900 hover:bg-[#EBDDC8] transition-all hidden md:flex items-center gap-1.5 shadow-xs cursor-pointer"
            title="Pesquisas tecnológicas"
          >
            <BookOpen size={14} />
            <span className="hidden sm:inline">Pesquisas</span>
          </button>

          {/* Story Modal Button */}
          <button
            onClick={() => {
              audio.playWood();
              setIsStoryOpen(true);
            }}
            className="px-2.5 sm:px-3 py-1.5 rounded-xl border-2 border-[#33261D] bg-[#FFFDF9] font-display font-bold text-xs text-stone-900 hover:bg-[#EBDDC8] transition-all hidden md:flex items-center gap-1.5 shadow-xs cursor-pointer"
            title="História, objetivos e crônica da vila"
          >
            <span className="text-sm">📖</span>
            <span className="hidden sm:inline">História</span>
          </button>

          {/* Relógio integrado à barra superior: compacto no celular
              (só ícone + hora) e completo no desktop. Não há mais relógio
              flutuante sobre a cena — ele cobria os outros menus. */}
          <div className="md:hidden">
            <CelestialTimeCycle gameState={gameState} compact />
          </div>
          <div className="hidden md:block">
            <CelestialTimeCycle
              gameState={gameState}
              />
          </div>

          {/* Som / Ajuda — só no desktop, no celular vão para o menu ⋯.
              Não há botão de reiniciar no jogo: ele facilitava demais e o
              reinício antigo nem era completo. Recomeçar só existe depois
              de derrota ou vitória, e agora é um reinício de verdade. */}
          <div className="hidden md:flex items-center gap-1.5">
            <button
              onClick={handleToggleSound}
              className="p-1.5 rounded-lg border-2 border-[#33261D] bg-[#FFFBF5] text-stone-700 hover:bg-[#EFE4CE] transition-colors"
              title={gameState.soundEnabled ? 'Silenciar som' : 'Ativar som'}
            >
              {gameState.soundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
            </button>

            <button
              onClick={() => setIsHelpOpen(true)}
              className="p-1.5 rounded-lg border-2 border-[#33261D] bg-[#FFFBF5] text-stone-700 hover:bg-[#EFE4CE] transition-colors"
              title="Ajuda e Manual"
            >
              <HelpCircle size={14} />
            </button>
          </div>

          {/* Menu ⋯ do celular: Construir, Pesquisas, História, Som, Ajuda */}
          <div className="relative md:hidden">
            <button
              onClick={() => {
                audio.playWood();
                setIsMobileMenuOpen(!isMobileMenuOpen);
              }}
              className={`p-1.5 rounded-lg border-2 border-[#33261D] transition-colors cursor-pointer ${
                isMobileMenuOpen ? 'bg-[#33261D] text-white' : 'bg-[#FFFBF5] text-stone-700'
              }`}
              title="Menu"
              aria-label="Menu"
            >
              <Menu size={14} />
            </button>

            {isMobileMenuOpen && (
              <>
                <button
                  className="fixed inset-0 z-40 cursor-default"
                  onClick={() => setIsMobileMenuOpen(false)}
                  aria-label="Fechar menu"
                />
                <div className="absolute right-0 top-full mt-2 z-50 w-52 bg-[#FDFBF7] border-2 border-[#33261D] rounded-xl shadow-2xl p-1 flex flex-col">
                  <button
                    onClick={() => { audio.playWood(); setIsBuildingDrawerOpen(!isBuildingDrawerOpen); setIsMobileMenuOpen(false); }}
                    className="px-3 py-2 text-xs font-bold rounded-lg hover:bg-[#EFE4CE] text-stone-800 text-left cursor-pointer"
                  >
                    🔨 Construir
                  </button>
                  <button
                    onClick={() => { audio.playWood(); setIsTechTreeOpen(true); setIsMobileMenuOpen(false); }}
                    className="px-3 py-2 text-xs font-bold rounded-lg hover:bg-[#EFE4CE] text-stone-800 text-left cursor-pointer"
                  >
                    📚 Pesquisas
                  </button>
                  <button
                    onClick={() => { audio.playWood(); setIsStoryOpen(true); setIsMobileMenuOpen(false); }}
                    className="px-3 py-2 text-xs font-bold rounded-lg hover:bg-[#EFE4CE] text-stone-800 text-left cursor-pointer"
                  >
                    📖 História
                  </button>
                  <button
                    onClick={() => { handleToggleSound(); setIsMobileMenuOpen(false); }}
                    className="px-3 py-2 text-xs font-bold rounded-lg hover:bg-[#EFE4CE] text-stone-800 text-left cursor-pointer"
                  >
                    {gameState.soundEnabled ? '🔊 Silenciar som' : '🔇 Ativar som'}
                  </button>
                  <button
                    onClick={() => { audio.playWood(); setIsHelpOpen(true); setIsMobileMenuOpen(false); }}
                    className="px-3 py-2 text-xs font-bold rounded-lg hover:bg-[#EFE4CE] text-stone-800 text-left cursor-pointer"
                  >
                    ❓ Ajuda
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Abertura (Fase 4): lembrete da primeira fogueira até ela ser acesa.
          Pode ser dispensado com o X — o objetivo continua na aba Missões. */}
      {!gameState.campfireLit && !gameState.isGameOver && !isCampfireBannerDismissed && (
        <div className="fixed left-1/2 -translate-x-1/2 z-30 top-[7.5rem] md:top-16 w-[calc(100vw-1.5rem)] max-w-md pointer-events-auto">
          <div className="relative bg-[#F2E8C9]/95 border-2 border-[#33261D] rounded-2xl shadow-2xl px-4 py-3 text-center">
            <button
              onClick={() => setIsCampfireBannerDismissed(true)}
              aria-label="Dispensar aviso (o objetivo continua em Missões)"
              title="Dispensar aviso (o objetivo continua em Missões)"
              className="absolute top-1.5 right-1.5 p-1 rounded-md text-stone-500 hover:text-stone-900 hover:bg-[#EFE4CE] cursor-pointer"
            >
              ✕
            </button>
            <p className="text-[#2B1A12] font-display font-black text-sm leading-tight pr-5">
              🔥 A noite cai às 21:30 — acenda a fogueira!
            </p>
            <p className="text-stone-700 text-xs mt-1">
              Madeira recolhida: {gameState.resources.wood}/{CAMPFIRE_WOOD_COST}. Enki
              e Inanna já recolhem as pilhas sozinhos; toque numa pilha para
              priorizar a coleta ou num arbusto para limpar a área. Acenda o
              fogo antes que escureça.
            </p>
            <button
              onClick={handleLightCampfire}
              disabled={!canLightCampfire(gameState.resources.wood)}
              className="mt-2 px-5 py-2 rounded-xl bg-[#B0714F] text-white font-bold text-sm hover:bg-[#9A5F40] transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              Acender Fogueira ({CAMPFIRE_WOOD_COST} madeiras)
            </button>
          </div>
        </div>
      )}

      {/* Acelerar a noite: visível durante a noite (21:30–06:00).
          Custa madeiras conforme o nível da vila e roda o relógio 3x
          até o amanhecer. Some durante a cinemática da escuridão. */}
      {gameState.introSeen &&
        gameState.campfireLit &&
        !gameState.isGameOver &&
        !gameState.darknessCinematic &&
        isNightHour(gameState.gameHour ?? 6.0) && (
          <div className="fixed left-1/2 -translate-x-1/2 z-30 top-[4.25rem] md:top-16 w-[calc(100vw-1.5rem)] max-w-md pointer-events-auto">
            <button
              onClick={handleAccelerateNight}
              disabled={!canAccelerateNight(gameState)}
              className="w-full px-4 py-2.5 rounded-2xl border-2 border-[#33261D] bg-[#F2E8C9]/95 shadow-2xl text-[#2B1A12] font-display font-black text-sm leading-tight hover:bg-[#EBDDC8] transition-colors disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
              title="Manter a fogueira alta faz a noite passar 3x mais rápido, até o amanhecer"
            >
              {gameState.nightAccelerated
                ? '🔥 Fogueira alta: noite acelerada 3× até amanhecer'
                : `🔥 Manter a fogueira alta — acelerar a noite (${getNightAccelerationCost(gameState.villageLevel)} madeiras)`}
            </button>
            {!gameState.nightAccelerated &&
              gameState.resources.wood < getNightAccelerationCost(gameState.villageLevel) && (
                <p className="text-center text-xs font-bold text-[#F2E8C9] mt-1 drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]">
                  Madeira insuficiente: você tem {gameState.resources.wood}/
                  {getNightAccelerationCost(gameState.villageLevel)}
                </p>
              )}
          </div>
        )}

      {/* 3. BOTTOM FLOATING DOCK: Expandable Task Assignment Bar */}
      <div className="fixed bottom-3 left-3 right-3 sm:left-6 sm:right-6 z-20 pointer-events-none">
        <TaskAssignmentBar
          gameState={gameState}
          isOpen={isTaskBarExpanded}
          onToggle={() => setIsTaskBarExpanded(!isTaskBarExpanded)}
          onAddTaskVillager={handleAddTaskVillager}
          onRemoveTaskVillager={handleRemoveTaskVillager}
          onAutoAssignNow={handleAutoAssignNow}
          onToggleAutoAssign={handleToggleAutoAssign}
          onRecruitVillager={handleRecruitVillager}
          onUnlockJob={handleUnlockJob}
          onClaimMissionReward={handleClaimMissionReward}
          onLightCampfire={handleLightCampfire}
          rates={rates}
        />
      </div>

      {/* 4. BUILDINGS SIDE DRAWER (lateral direita, com voltar ao menu) */}
      {isBuildingDrawerOpen && (
        <div className="fixed inset-0 z-40 bg-black/40 backdrop-blur-xs flex justify-end animate-in fade-in">
          <div className="w-[94vw] max-w-md h-full bg-[#FFFDF9] border-l-4 border-[#33261D] shadow-2xl overflow-y-auto relative animate-in slide-in-from-right">
            <div className="sticky top-0 z-10 bg-[#FFFDF9] border-b-2 border-stone-200 px-4 py-2.5 flex items-center justify-between">
              <button
                onClick={handleBackToMenu}
                className="flex items-center gap-0.5 px-2 py-1 rounded-lg border-2 border-[#33261D] bg-[#FFFDF9] hover:bg-[#EFE4CE] text-xs font-bold text-stone-800 transition-colors cursor-pointer"
              >
                ← Menu
              </button>
              <button
                onClick={() => setIsBuildingDrawerOpen(false)}
                className="text-stone-500 hover:text-stone-900 px-2.5 py-1 rounded-lg hover:bg-stone-100 font-bold text-xs border border-stone-300 cursor-pointer"
              >
                ✕ Fechar
              </button>
            </div>
            <div className="p-4">
            <BuildingPanel
              gameState={gameState}
              onStartConstruction={(bId) => {
                handleStartConstruction(bId);
                setIsBuildingDrawerOpen(false);
              }}
            />
            </div>
          </div>
        </div>
      )}

      {/* 5. MODALS */}
      <TechTreeModal
        isOpen={isTechTreeOpen}
        onClose={() => setIsTechTreeOpen(false)}
        onBack={handleBackToMenu}
        gameState={gameState}
        onResearchTech={handleResearchTech}
      />

      <TurnReportModal
        report={gameState.lastTurnReport}
        onClose={() => setGameState((prev) => ({ ...prev, lastTurnReport: null }))}
      />

      <EventModal
        event={gameState.activeEvent}
        gameState={gameState}
        onResolveOption={handleResolveEventOption}
      />

      <HelpModal isOpen={isHelpOpen} onClose={() => setIsHelpOpen(false)} onBack={handleBackToMenu} />

      <StoryModal
        isOpen={isStoryOpen}
        onClose={() => setIsStoryOpen(false)}
        onBack={handleBackToMenu}
        gameState={gameState}
      />

      <IntroModal isOpen={!gameState.introSeen} onClose={handleCloseIntro} />

      <VictoryModal
        isOpen={gameState.gameWon}
        onClose={() => setGameState((prev) => ({ ...prev, gameWon: false }))}
        onRestart={handleResetGame}
        year={gameState.year}
        villagersCount={gameState.villagers.length}
      />

      {gameState.darknessCinematic && !gameState.isGameOver && (
        <DarknessCinematic onComplete={handleDarknessCinematicComplete} />
      )}

      {gameState.isGameOver && (
        <div
          className={`fixed inset-0 z-50 flex items-center justify-center p-4 ${
            gameState.gameOverReason === 'darkness'
              ? 'bg-black'
              : 'bg-black/70 backdrop-blur-sm'
          }`}
        >
          <div className="w-full max-w-md bg-[#FAF3E7] border-4 border-[#33261D] rounded-3xl shadow-2xl px-6 py-8 text-center">
            <div className="text-5xl mb-3">
              {gameState.gameOverReason === 'darkness' ? '🌑' : '💀'}
            </div>
            <h2 className="font-display font-extrabold text-2xl text-[#2B241E]">
              {gameState.gameOverReason === 'darkness'
                ? 'A escuridão os tragou'
                : 'A vila não resistiu'}
            </h2>
            {gameState.gameOverReason === 'darkness' ? (
              <>
                <p className="text-sm text-stone-600 font-medium mt-2">
                  Sem o fogo, as trevas se adensaram e se aproximaram de Enki e
                  Inanna na primeira noite. Não foram lobos — algo desconhecido se
                  moveu dentro do breu e os dois se foram.
                </p>
                <p className="text-xs text-stone-500 mt-2">
                  Dica: recolha madeira durante o dia 1 e acenda a fogueira antes
                  das 21:30. O fogo é o que mantém o breu afastado.
                </p>
              </>
            ) : (
              <>
                <p className="text-sm text-stone-600 font-medium mt-2">
                  Todos os aldeões morreram de fome. A fogueira se apagou no ano{' '}
                  {gameState.year}, dia {gameState.turn}.
                </p>
                <p className="text-xs text-stone-500 mt-2">
                  Dica: mantenha agricultores trabalhando e estoque de trigo antes do inverno.
                </p>
              </>
            )}
            <button
              onClick={handleRestartAfterGameOver}
              className="mt-6 px-6 py-3 rounded-2xl bg-[#33261D] text-white font-bold text-sm hover:bg-[#4A3A2C] transition-colors"
            >
              Recomeçar a vila
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
