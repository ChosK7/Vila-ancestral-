import { useCallback, useEffect, useMemo, useState } from 'react';
import { GameState, JobType, Villager } from '../types/game';
import {
  FIRST_NIGHT_EVENT,
  INITIAL_STATE,
  RANDOM_EVENTS,
} from '../data/initialData';
import { addJournalEntry } from './StorySystem';
import { audio } from '../utils/audio';
import {
  activateNightAcceleration,
  canAccelerateNight,
  useGameClock,
} from './GameClock';
import {
  addKnowledgeReward,
  calculateProductionRates,
  canAffordVillagerRecruitment,
  canResearchTech,
  deductTechResearchCost,
  deductVillagerRecruitmentCost,
  depositGatheredResource,
} from './ResourceSystem';
import {
  applyAutoAssignIdle,
  assignVillagerToJob,
  finalizeRecruitedVillagers,
  toggleAutoAssignIdle,
  unassignVillagerFromJob,
} from './JobSystem';
import {
  calculateHousingCapacity,
  startBuildingConstruction,
} from './BuildingSystem';
import { advanceSimulationDay } from './Simulation';
import { CAMPFIRE_WOOD_COST, canLightCampfire } from './OpeningSystem';
import { checkSectorDiscovery } from './SectorSystem';
import { updateVillagerWorkStatus } from './ScheduleSystem';
import { clearSavedGame, loadGameState, saveGameState } from './SaveSystem';

export interface UseVillageGameOptions {
  isDecisionModalOpen: boolean;
  onResetUi: () => void;
  /** Feedback visual de coleta (número flutuante no HUD). */
  onResourceGathered?: (
    resource: 'food' | 'wood' | 'stone' | 'clay',
    amount: number
  ) => void;
}

/**
 * Estado e ações do jogo, extraídos do App sem mudar comportamento:
 * save, áudio, relógio, descoberta de setores e todos os handlers de
 * regra. A interface (drawers, modais, seleção, nome) continua no App;
 * o reset avisa a interface pelo onResetUi.
 */
export function useVillageGame({
  isDecisionModalOpen,
  onResetUi,
  onResourceGathered,
}: UseVillageGameOptions) {
  const [gameState, setGameState] = useState<GameState>(() => loadGameState());

  // Save state on change
  useEffect(() => {
    saveGameState(gameState);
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
    audio.playUiClick();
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
    clearSavedGame();
    onResetUi();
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
    audio.playCampfireLit();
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
    audio.playConfirm();
    setGameState((prev) => activateNightAcceleration(prev));
  };

  // Real-time small deposit from 3D villager carrying goods to storehouse
  const handleVillagerGathers = (resource: 'food' | 'wood' | 'stone' | 'clay', amount: number) => {
    onResourceGathered?.(resource, amount);
    setGameState((prev) => ({
      ...prev,
      resources: depositGatheredResource(prev.resources, prev.maxStorage, resource, amount),
    }));
  };

  return {
    gameState,
    setGameState,
    rates,
    sceneKey,
    handleAddTaskVillager,
    handleRemoveTaskVillager,
    handleAutoAssignNow,
    handleToggleAutoAssign,
    handleRecruitVillager,
    handleCloseIntro,
    handleUpdateVillagerSchedule,
    handleUnlockJob,
    handleClaimMissionReward,
    handleStartConstruction,
    handleResearchTech,
    handleResolveEventOption,
    handleToggleSound,
    handleResetGame,
    handleRestartAfterGameOver,
    handleDarknessCinematicComplete,
    handleLightCampfire,
    handleAccelerateNight,
    handleVillagerGathers,
  };
}
