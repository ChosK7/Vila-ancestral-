import React, { useState } from 'react';
import { Flame, Target, X } from 'lucide-react';
import { GameState } from '../types/game';
import { CAMPFIRE_WOOD_COST, canLightCampfire } from '../game/OpeningSystem';
import { getEraObjectiveStatus } from '../game/StorySystem';
import { audio } from '../utils/audio';

interface ObjectiveCardProps {
  gameState: GameState;
  onLightCampfire: () => void;
  onOpenStory: () => void;
}

/**
 * O objetivo atual como missão do jogo, sempre à vista no canto da
 * tela: primeiro a fogueira da primeira noite, depois o objetivo da
 * era. Tocar no cartão abre a História, onde ele vive por extenso.
 */
export const ObjectiveCard: React.FC<ObjectiveCardProps> = ({
  gameState,
  onLightCampfire,
  onOpenStory,
}) => {
  const [campfireDismissed, setCampfireDismissed] = useState(false);

  if (!gameState.introSeen || gameState.isGameOver || gameState.gameWon) {
    return null;
  }

  if (!gameState.campfireLit) {
    if (campfireDismissed) return null;
    const wood = Math.floor(gameState.resources.wood);
    const progress = Math.min(100, (wood / CAMPFIRE_WOOD_COST) * 100);
    return (
      <section
        className="va-panel va-toast fixed left-3 top-[4.35rem] z-30 w-[min(82vw,21rem)] p-3 text-[#2c241e]"
        aria-label="Missão atual: acender a primeira fogueira"
      >
        <button
          onClick={() => {
            audio.playUiClick();
            setCampfireDismissed(true);
          }}
          aria-label="Dispensar aviso (a missão continua em Designar Tarefas)"
          title="Dispensar aviso (a missão continua em Designar Tarefas)"
          className="absolute right-1.5 top-1.5 flex h-8 w-8 items-center justify-center rounded-lg text-stone-500 transition-colors hover:bg-[#efe4ce] hover:text-stone-900"
        >
          <X size={15} />
        </button>
        <p className="flex items-center gap-1.5 pr-8 font-display text-[13px] font-black leading-tight">
          <Flame size={16} className="shrink-0 text-[#b0563a]" />
          Primeira Noite — acenda a fogueira
        </p>
        <p className="mt-1 pr-2 text-[11px] font-medium leading-snug text-stone-700">
          A noite cai às 21:30. Enki e Inanna já recolhem madeira sozinhos;
          toque numa pilha para priorizar ou num arbusto para limpar a área.
        </p>
        <div className="mt-2 flex items-center gap-2">
          <div className="h-2.5 flex-1 overflow-hidden rounded-full border border-[#33261d]/40 bg-stone-200">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#b0714f] to-[#e5b84b] transition-all duration-500"
              style={{ width: `${progress}%` }}
            />
          </div>
          <span className="font-mono text-[11px] font-black">
            🪵 {Math.min(wood, CAMPFIRE_WOOD_COST)}/{CAMPFIRE_WOOD_COST}
          </span>
        </div>
        <button
          onClick={onLightCampfire}
          disabled={!canLightCampfire(gameState.resources.wood)}
          className="va-btn va-btn-ember mt-2.5 min-h-11 w-full text-sm"
        >
          <Flame size={16} /> Acender Fogueira ({CAMPFIRE_WOOD_COST} madeiras)
        </button>
      </section>
    );
  }

  const objective = getEraObjectiveStatus(gameState).find((o) => !o.completed);
  if (!objective) return null;

  return (
    <button
      onClick={() => {
        audio.playUiClick();
        onOpenStory();
      }}
      className="va-panel va-toast fixed left-3 top-[4.35rem] z-30 w-[min(72vw,19rem)] p-3 text-left text-[#2c241e] transition-transform hover:-translate-y-0.5"
      aria-label={`Missão atual: ${objective.title}. Abrir História`}
      title="Abrir a História da vila"
    >
      <p className="flex items-center gap-1.5 font-display text-[13px] font-black leading-tight">
        <Target size={15} className="shrink-0 text-[#8f4f32]" />
        <span className="min-w-0 truncate">{objective.title}</span>
        <span className="ml-auto shrink-0 rounded-full border border-[#c9a227] bg-[#f2e8c9] px-1.5 py-0.5 font-mono text-[10px] font-black">
          {objective.progressText}
        </span>
      </p>
      <p className="mt-1 hidden text-[11px] font-medium leading-snug text-stone-700 sm:block">
        {objective.description}
      </p>
    </button>
  );
};
