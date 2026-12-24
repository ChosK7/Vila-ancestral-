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
import { audio } from './utils/audio';
import {
  canAccelerateNight,
  getNightAccelerationCost,
  isNightHour,
} from './game/GameClock';
import { CAMPFIRE_WOOD_COST, canLightCampfire } from './game/OpeningSystem';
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

export default function App() {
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
      setIsCampfireBannerDismissed(false);
      setSelectedVillagerId(null);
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
