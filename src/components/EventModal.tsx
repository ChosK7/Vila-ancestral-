import React from 'react';
import { GameEvent, GameState } from '../types/game';
import { ArrowRight } from 'lucide-react';
import { audio } from '../utils/audio';

interface EventModalProps {
  event: GameEvent | null;
  gameState: GameState;
  onResolveOption: (optionIndex: number) => void;
}

export const EventModal: React.FC<EventModalProps> = ({
  event,
  gameState,
  onResolveOption,
}) => {
  if (!event) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
      <div className="va-panel va-modal-card relative flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden">
        {/* Banner Header */}
        <div className="flex shrink-0 items-center justify-between border-b-3 border-[#33261D] bg-[#EFE4CE] px-6 py-4">
          <div className="flex items-center gap-3">
            <span className="text-3xl">
              {event.imageTheme === 'rain' && '🌧️'}
              {event.imageTheme === 'wanderers' && '🚶‍♂️'}
              {event.imageTheme === 'harvest' && '🌾'}
              {event.imageTheme === 'scout' && '🐺'}
              {event.imageTheme === 'darkness' && '👁️'}
            </span>
            <div>
              <span className="text-[10px] font-bold tracking-wider uppercase text-amber-800">
                Acontecimento Histórico
              </span>
              <h3 className="font-display font-extrabold text-lg text-[#2B241E] leading-tight">
                {event.title}
              </h3>
            </div>
          </div>
        </div>

        {/* Narrative Description */}
        <div className="min-h-0 flex-1 overflow-y-auto p-6 pb-4">
          <p className="text-sm text-stone-700 leading-relaxed font-normal bg-[#FFFDF9] p-3.5 rounded-2xl border-2 border-[#33261D]/20">
            {event.description}
          </p>
        </div>

        {/* Options choices */}
        <div className="shrink-0 px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          <div className="space-y-2.5">
            <h4 className="text-xs font-bold text-stone-600 uppercase tracking-wider">
              Escolha a conduta da sua aldeia:
            </h4>

            {event.options.map((option, idx) => (
              <button
                key={idx}
                onClick={() => {
                  audio.playConfirm();
                  onResolveOption(idx);
                }}
                className="group flex min-h-14 w-full cursor-pointer flex-col gap-1 rounded-xl border-2 border-[#33261D]/40 bg-[#FFFDF9] p-3.5 text-left shadow-[0_3px_0_rgba(51,38,29,0.55)] transition-all hover:-translate-y-0.5 hover:border-[#33261D] hover:bg-[#FDF6E8] active:translate-y-0.5 active:shadow-[0_1px_0_rgba(51,38,29,0.55)]"
              >
                <div className="flex items-center justify-between font-bold text-xs text-stone-900 group-hover:text-amber-900">
                  <span className="font-hand text-base">{option.text}</span>
                  <ArrowRight size={14} className="text-stone-400 group-hover:text-amber-800 transition-transform group-hover:translate-x-1" />
                </div>
                <div className="text-[11px] font-semibold text-[#46543C] bg-[#EEF0E8]/80 px-2 py-0.5 rounded border border-[#C3CDB6] inline-block self-start">
                  Efeito: {option.effectText}
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
