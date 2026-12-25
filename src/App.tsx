import React, { useState } from 'react';
import { ThreeVillageScene } from './three/ThreeVillageScene';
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
import { TitleScreen } from './components/TitleScreen';
import { ObjectiveCard } from './components/ObjectiveCard';
import { clearSavedGame, inspectSavedGame } from './game/SaveSystem';
import { audio } from './utils/audio';
import {
  canAccelerateNight,
  getNightAccelerationCost,
  isNightHour,
} from './game/GameClock';
import { useVillageGame } from './game/useVillageGame';
import {
  BookOpen,
  Edit2,
  Hammer,
  HelpCircle,
  Menu,
  Volume2,
  VolumeX,
} from 'lucide-react';

function VillageGame() {
  // UI Drawer / Modal states
  const [isResourceExpanded, setIsResourceExpanded] = useState(false);
  const [isTaskBarExpanded, setIsTaskBarExpanded] = useState(false);
  const [isBuildingDrawerOpen, setIsBuildingDrawerOpen] = useState(false);
  const [isTechTreeOpen, setIsTechTreeOpen] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [isStoryOpen, setIsStoryOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [selectedVillagerId, setSelectedVillagerId] = useState<string | null>(null);
  // Números flutuantes de coleta (+1 madeira subindo e apagando).
  const [gatherFloats, setGatherFloats] = useState<
    { id: number; resource: string; amount: number; offset: number }[]
  >([]);

  // Player name editing state
  const [isEditingName, setIsEditingName] = useState(false);
  const [tempPlayerName, setTempPlayerName] = useState('');

  const isDecisionModalOpen =
    isBuildingDrawerOpen || isTechTreeOpen || isHelpOpen || isStoryOpen;
  const {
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
  } = useVillageGame({
    isDecisionModalOpen,
    onResetUi: () => {
      setSelectedVillagerId(null);
      setGatherFloats([]);
    },
    onResourceGathered: (resource, amount) => {
      const id = Date.now() + Math.random();
      setGatherFloats((prev) => [
        ...prev.slice(-5),
        { id, resource, amount, offset: Math.round(Math.random() * 72 - 36) },
      ]);
      window.setTimeout(() => {
        setGatherFloats((prev) => prev.filter((f) => f.id !== id));
      }, 1400);
    },
  });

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
        className={`fixed top-0 left-0 right-0 z-30 min-h-14 backdrop-blur-md border-b-[3px] px-1.5 py-1.5 sm:px-5 flex items-center justify-between gap-1 sm:gap-2 transition-colors ${
          isNightHour(gameState.gameHour ?? 15.0)
            ? 'bg-[#F5EAD9] border-[#C9A227] shadow-[0_3px_14px_rgba(0,0,0,0.55)]'
            : 'bg-[#F5EAD9]/95 border-[#33261D] shadow-md'
        }`}
      >
        {/* Left: Player Name & Season. No celular estreito (<380 px) o
            chip vira só a coroa tocável: nome + recursos + relógio + menu
            não cabem em 360 px e o relógio/menu cortavam fora da tela. */}
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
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
                className="bg-white border-2 border-[#33261D] rounded-lg px-2 py-0.5 text-xs font-display font-black text-[#2C241E] w-28 min-[480px]:w-36 sm:w-44 focus:outline-none focus:ring-2 focus:ring-[#C9A227]"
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
              className="flex min-h-11 min-w-11 items-center justify-center gap-1.5 px-1.5 sm:px-2 py-1 rounded-xl bg-[#FFFBF5] border-2 border-[#33261D] shadow-2xs"
              title={`${gameState.playerName || 'Líder Tribal'} — o nome da vila só pode ser alterado uma vez`}
            >
              <span className="shrink-0 text-sm">👑</span>
              <div className="hidden min-w-0 text-left min-[380px]:block">
                <span className="hidden text-[9px] font-bold uppercase leading-none tracking-wider text-stone-500 sm:block">
                  Jogador
                </span>
                <span className="font-display font-black text-xs sm:text-sm text-[#2C241E] leading-tight flex items-center gap-1">
                  <span className="max-w-[52px] min-[480px]:max-w-[88px] sm:max-w-[120px] lg:max-w-none truncate">{gameState.playerName || 'Líder Tribal'}</span>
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
              className="group flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-xl border-2 border-[#33261D] bg-[#FFFBF5] px-1.5 py-1 shadow-[0_3px_0_rgba(51,38,29,0.9)] transition-all hover:bg-[#EFE4CE] active:translate-y-0.5 active:shadow-[0_1px_0_rgba(51,38,29,0.9)] cursor-pointer sm:px-2"
              title="Clique para editar o Nome do Jogador (só pode ser alterado uma vez)"
              aria-label={`Editar nome do jogador: ${gameState.playerName || 'Líder Tribal'} (só pode ser alterado uma vez)`}
            >
              <span className="shrink-0 text-sm">👑</span>
              <div className="hidden min-w-0 text-left min-[380px]:block">
                <span className="hidden text-[9px] font-bold uppercase leading-none tracking-wider text-stone-500 sm:block">
                  Jogador
                </span>
                <span className="font-display font-black text-xs sm:text-sm text-[#2C241E] leading-tight flex items-center gap-1">
                  <span className="max-w-[52px] min-[480px]:max-w-[88px] sm:max-w-[120px] lg:max-w-none truncate">{gameState.playerName || 'Líder Tribal'}</span>
                  <Edit2 size={10} className="text-stone-400 group-hover:text-stone-700 hidden sm:inline" />
                </span>
              </div>
            </button>
          )}

        </div>

        {/* Center: Expandable Resource Bar (Expands on click to show hidden resources like Clay, Knowledge, Defense).
            Editando o nome em tela estreita, ela sai da frente para o
            campo caber sem empurrar relógio e menu para fora. */}
        <div
          className={`min-w-0 items-center justify-center ${
            isEditingName ? 'hidden min-[560px]:flex' : 'flex'
          }`}
        >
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
        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          {/* Buildings Menu Toggle */}
          <button
            onClick={() => {
              audio.playUiClick();
              setIsBuildingDrawerOpen(!isBuildingDrawerOpen);
            }}
            className={`va-btn !min-h-10 hidden px-3 text-xs xl:inline-flex ${isBuildingDrawerOpen ? 'va-btn-dark' : ''}`}
            title="Construções da vila"
          >
            <Hammer size={14} />
            <span className="hidden sm:inline">Construir</span>
          </button>

          {/* Tech Tree Modal Button */}
          <button
            onClick={() => {
              audio.playUiClick();
              setIsTechTreeOpen(true);
            }}
            className="va-btn !min-h-10 hidden px-3 text-xs xl:inline-flex"
            title="Pesquisas tecnológicas"
          >
            <BookOpen size={14} />
            <span className="hidden sm:inline">Pesquisas</span>
          </button>

          {/* Story Modal Button */}
          <button
            onClick={() => {
              audio.playUiClick();
              setIsStoryOpen(true);
            }}
            className="va-btn !min-h-10 hidden px-3 text-xs xl:inline-flex"
            title="História, objetivos e crônica da vila"
          >
            <span className="text-sm">📖</span>
            <span className="hidden sm:inline">História</span>
          </button>

          {/* Relógio integrado à barra superior: compacto até telas
              largas (hora + estação/dia) e completo no desktop largo.
              Não há mais relógio flutuante sobre a cena — ele cobria os
              outros menus. */}
          <div className="xl:hidden">
            <CelestialTimeCycle gameState={gameState} compact />
          </div>
          <div className="hidden xl:block">
            <CelestialTimeCycle
              gameState={gameState}
              />
          </div>

          {/* Som / Ajuda — só em tela larga; no resto vão para o menu ⋯.
              Não há botão de reiniciar no jogo: ele facilitava demais e o
              reinício antigo nem era completo. Recomeçar só existe depois
              de derrota ou vitória, e agora é um reinício de verdade. */}
          <div className="hidden xl:flex items-center gap-1.5">
            <button
              onClick={handleToggleSound}
              className="va-btn !min-h-10 !px-2.5 !py-1.5"
              title={gameState.soundEnabled ? 'Silenciar som' : 'Ativar som'}
            >
              {gameState.soundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
            </button>

            <button
              onClick={() => setIsHelpOpen(true)}
              className="va-btn !min-h-10 !px-2.5 !py-1.5"
              title="Ajuda e Manual"
            >
              <HelpCircle size={14} />
            </button>
          </div>

          {/* Menu ⋯ (celular e telas médias): Construir, Pesquisas, História, Som, Ajuda */}
          <div className="relative xl:hidden">
            <button
              onClick={() => {
                audio.playUiClick();
                setIsMobileMenuOpen(!isMobileMenuOpen);
              }}
              className={`va-btn !min-h-11 !min-w-11 !px-2 !py-1.5 ${isMobileMenuOpen ? 'va-btn-dark' : ''}`}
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
                <div className="va-panel va-toast absolute right-0 top-full mt-2 z-50 w-56 p-1.5 flex flex-col">
                  <button
                    onClick={() => { audio.playUiClick(); setIsBuildingDrawerOpen(!isBuildingDrawerOpen); setIsMobileMenuOpen(false); }}
                    className="min-h-11 px-3 py-2 text-xs font-bold rounded-lg hover:bg-[#EFE4CE] active:bg-[#EFE4CE] text-stone-800 text-left cursor-pointer"
                  >
                    🔨 Construir
                  </button>
                  <button
                    onClick={() => { audio.playUiClick(); setIsTechTreeOpen(true); setIsMobileMenuOpen(false); }}
                    className="min-h-11 px-3 py-2 text-xs font-bold rounded-lg hover:bg-[#EFE4CE] active:bg-[#EFE4CE] text-stone-800 text-left cursor-pointer"
                  >
                    📚 Pesquisas
                  </button>
                  <button
                    onClick={() => { audio.playUiClick(); setIsStoryOpen(true); setIsMobileMenuOpen(false); }}
                    className="min-h-11 px-3 py-2 text-xs font-bold rounded-lg hover:bg-[#EFE4CE] active:bg-[#EFE4CE] text-stone-800 text-left cursor-pointer"
                  >
                    📖 História
                  </button>
                  <button
                    onClick={() => { handleToggleSound(); setIsMobileMenuOpen(false); }}
                    className="min-h-11 px-3 py-2 text-xs font-bold rounded-lg hover:bg-[#EFE4CE] active:bg-[#EFE4CE] text-stone-800 text-left cursor-pointer"
                  >
                    {gameState.soundEnabled ? '🔊 Silenciar som' : '🔇 Ativar som'}
                  </button>
                  <button
                    onClick={() => { audio.playUiClick(); setIsHelpOpen(true); setIsMobileMenuOpen(false); }}
                    className="min-h-11 px-3 py-2 text-xs font-bold rounded-lg hover:bg-[#EFE4CE] active:bg-[#EFE4CE] text-stone-800 text-left cursor-pointer"
                  >
                    ❓ Ajuda
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Objetivo atual como missão do jogo (primeira fogueira, depois
          o objetivo da era) — sempre à vista, sem cobrir o centro. */}
      <ObjectiveCard
        gameState={gameState}
        onLightCampfire={handleLightCampfire}
        onOpenStory={() => setIsStoryOpen(true)}
      />

      {/* Números flutuantes de coleta */}
      <div className="pointer-events-none fixed left-1/2 top-[4.6rem] z-40" aria-hidden>
        {gatherFloats.map((f) => (
          <span
            key={f.id}
            className="va-float-number absolute whitespace-nowrap rounded-full border-2 border-[#33261D] bg-[#F2E8C9]/95 px-2 py-0.5 font-display text-xs font-black text-[#2B1A12] shadow-lg"
            style={{ left: f.offset }}
          >
            +{f.amount}{' '}
            {{ food: '🌾', wood: '🪵', stone: '🪨', clay: '🧱' }[f.resource] ?? ''}
          </span>
        ))}
      </div>

      {/* Acelerar a noite: visível durante a noite (21:30–06:00).
          Custa madeiras conforme o nível da vila e roda o relógio 3x
          até o amanhecer. Some durante a cinemática da escuridão.
          No celular fica acima das dicas e à esquerda do botão Girar,
          para não cobrir nenhum dos dois. */}
      {gameState.introSeen &&
        gameState.campfireLit &&
        !gameState.isGameOver &&
        !gameState.darknessCinematic &&
        isNightHour(gameState.gameHour ?? 6.0) && (
          <div className="fixed bottom-[10rem] left-3 right-[6.75rem] z-30 sm:bottom-[5.25rem] sm:left-1/2 sm:right-auto sm:w-[min(92vw,28rem)] sm:-translate-x-1/2 pointer-events-auto">
            <button
              onClick={handleAccelerateNight}
              disabled={!canAccelerateNight(gameState)}
              className="va-btn va-btn-primary min-h-12 w-full px-4 text-[13px] leading-tight"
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
      <div className="fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-3 right-3 sm:left-6 sm:right-6 z-20 pointer-events-none">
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
          <div className="w-[94vw] max-w-md h-dvh bg-[#FFFDF9] border-l-4 border-[#33261D] shadow-2xl overflow-y-auto relative animate-in slide-in-from-right">
            <div className="sticky top-0 z-10 bg-[#FFFDF9] border-b-2 border-stone-200 px-4 py-2.5 flex items-center justify-between">
              <button
                onClick={handleBackToMenu}
                className="va-btn !min-h-9 px-2.5 py-1 text-xs"
              >
                ← Menu
              </button>
              <button
                onClick={() => setIsBuildingDrawerOpen(false)}
                className="va-btn !min-h-9 px-2.5 py-1 text-xs"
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
          <div className="va-panel va-modal-card flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden text-center">
            <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-2 pt-8">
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
            </div>
            <div className="shrink-0 px-6 pb-[max(2rem,env(safe-area-inset-bottom))] pt-4">
              <button
                onClick={handleRestartAfterGameOver}
                className="va-btn va-btn-dark min-h-12 px-6 text-sm"
              >
                Recomeçar a vila
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Porta de entrada: a tela de título vem antes da vila. O jogo (cena,
 * relógio e save) só monta depois da escolha — atrás do menu nada anda
 * e nada é sobrescrito. "Continuar" carrega o save como sempre;
 * "Novo Jogo" limpa o save e monta do zero, com a intro de abertura.
 */
export default function App() {
  const [screen, setScreen] = useState<'title' | 'playing'>('title');
  const [isTitleHelpOpen, setIsTitleHelpOpen] = useState(false);
  // Lido uma vez ao abrir: é o que decide se existe "Continuar".
  const [savedGame] = useState(() => inspectSavedGame());
  // Remonta o jogo a cada entrada, para o hook reler o save do disco.
  const [sessionKey, setSessionKey] = useState(0);

  if (screen === 'playing') {
    return <VillageGame key={sessionKey} />;
  }

  return (
    <>
      <TitleScreen
        savedGame={savedGame}
        onContinue={() => {
          audio.startAmbience();
          setSessionKey((k) => k + 1);
          setScreen('playing');
        }}
        onNewGame={() => {
          clearSavedGame();
          setSessionKey((k) => k + 1);
          setScreen('playing');
        }}
        onHowToPlay={() => setIsTitleHelpOpen(true)}
      />
      <HelpModal
        isOpen={isTitleHelpOpen}
        onClose={() => setIsTitleHelpOpen(false)}
      />
    </>
  );
}
