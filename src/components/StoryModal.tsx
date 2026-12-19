import React from 'react';
import { BookOpen, CheckCircle2, Circle, ScrollText, Trophy, X, ChevronLeft } from 'lucide-react';
import { GameState } from '../types/game';
import { INTRO_STORY } from '../data/story';
import { getEraObjectiveStatus } from '../game/StorySystem';

interface StoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onBack?: () => void;
  gameState: GameState;
}

export const StoryModal: React.FC<StoryModalProps> = ({ isOpen, onClose, onBack, gameState }) => {
  if (!isOpen) return null;

  const objectives = getEraObjectiveStatus(gameState);
  const journal = [...(gameState.journal || [])].reverse();

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-xs animate-in fade-in">
      <div className="relative w-[94vw] max-w-md h-full bg-[#FAF3E7] border-l-4 border-[#33261D] shadow-2xl overflow-hidden flex flex-col animate-in slide-in-from-right">
        <div className="bg-[#EFE4CE] border-b-3 border-[#33261D] px-4 py-3 flex flex-wrap items-center gap-2">
          {onBack && (
            <button
              onClick={onBack}
              className="flex items-center gap-0.5 px-2 py-1 rounded-lg border-2 border-[#33261D] bg-[#FFFDF9] hover:bg-[#EFE4CE] text-xs font-bold text-stone-800 transition-colors cursor-pointer"
            >
              <ChevronLeft size={14} /> Menu
            </button>
          )}
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <div className="w-9 h-9 rounded-2xl bg-[#E5B84B] border-2 border-[#33261D] flex items-center justify-center shadow-xs shrink-0">
              <BookOpen className="text-[#33261D]" size={20} />
            </div>
            <div className="min-w-0">
              <h2 className="font-display font-extrabold text-base text-[#2B241E] leading-tight">
                História da Vila
              </h2>
              <p className="text-[11px] text-stone-600 font-medium leading-tight">
                De Enki e Inanna, da primeira fogueira ao zigurate.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl border-2 border-[#33261D] bg-[#FFFDF9] text-stone-700 hover:bg-stone-100 shrink-0"
            aria-label="Fechar história"
          >
            <X size={18} />
          </button>
        </div>

        <div className="overflow-y-auto px-4 py-4 space-y-6 flex-1">
          <section>
            <h3 className="font-display font-extrabold text-sm text-[#2B241E] uppercase tracking-wide flex items-center gap-1.5">
              <ScrollText size={15} /> O começo
            </h3>
            <p className="text-sm text-stone-700 font-medium leading-relaxed mt-2">
              {INTRO_STORY.paragraphs[0]}
            </p>
          </section>

          <section>
            <h3 className="font-display font-extrabold text-sm text-[#2B241E] uppercase tracking-wide flex items-center gap-1.5">
              <Trophy size={15} /> Objetivos por era
            </h3>
            <p className="text-xs text-stone-500 font-medium mt-1">
              Cada objetivo cumprido rende +15 Conhecimento e entra para a crônica.
            </p>
            <div className="space-y-2 mt-3">
              {objectives.map((o) => (
                <div
                  key={o.id}
                  className={`p-3 rounded-2xl border-2 ${
                    o.completed
                      ? 'bg-[#EDF7ED] border-green-700/40'
                      : 'bg-[#FFFDF9] border-[#33261D]/20'
                  }`}
                >
                  <div className="flex items-start gap-2">
                    {o.completed ? (
                      <CheckCircle2 size={18} className="text-green-700 shrink-0 mt-0.5" />
                    ) : (
                      <Circle size={18} className="text-stone-400 shrink-0 mt-0.5" />
                    )}
                    <div>
                      <p className="font-display font-bold text-sm text-stone-900">
                        Era {o.era} — {o.title}
                      </p>
                      <p className="text-xs text-stone-600 font-medium leading-relaxed mt-0.5">
                        {o.description}
                      </p>
                      <p className="text-[11px] text-stone-500 font-bold mt-1">
                        {o.completed ? 'Cumprido ✓' : o.progressText}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section>
            <h3 className="font-display font-extrabold text-sm text-[#2B241E] uppercase tracking-wide flex items-center gap-1.5">
              <ScrollText size={15} /> Crônica da vila
            </h3>
            {journal.length === 0 ? (
              <p className="text-sm text-stone-500 font-medium mt-2">
                Nada registrado ainda. A história começa agora.
              </p>
            ) : (
              <ul className="space-y-2 mt-3">
                {journal.map((entry) => (
                  <li
                    key={entry.id}
                    className="p-3 rounded-2xl border-2 border-[#33261D]/15 bg-[#FFFDF9]"
                  >
                    <p className="text-[11px] text-stone-500 font-bold">
                      Dia {entry.turn} · Ano {entry.year} · {entry.season}
                    </p>
                    <p className="text-sm text-stone-700 font-medium leading-relaxed mt-0.5">
                      {entry.text}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
