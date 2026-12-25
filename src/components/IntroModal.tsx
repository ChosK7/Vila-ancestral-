import React from 'react';
import { BookOpen, ArrowRight } from 'lucide-react';
import { INTRO_STORY } from '../data/story';

interface IntroModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const IntroModal: React.FC<IntroModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs animate-in fade-in">
      {/* Cartão em coluna: só o texto rola; o botão fica fixo no rodapé, inteiro e visível sem rolar. */}
      <div className="va-panel va-modal-card relative flex w-full max-w-lg max-h-[92dvh] flex-col overflow-hidden">
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-6 pb-4">
          <div className="w-14 h-14 rounded-3xl bg-[#E5B84B] border-3 border-[#33261D] mx-auto flex items-center justify-center shadow-md">
            <BookOpen size={28} className="text-[#33261D]" />
          </div>

          <div className="text-center">
            <span className="text-xs font-bold font-hand text-amber-800 uppercase tracking-widest">
              {INTRO_STORY.subtitle}
            </span>
            <h2 className="font-display font-black text-2xl text-[#2B241E] mt-1">
              {INTRO_STORY.title}
            </h2>
          </div>

          <div className="space-y-3">
            {INTRO_STORY.paragraphs.map((p, i) => (
              <p key={i} className="text-sm text-stone-700 font-medium leading-relaxed">
                {p}
              </p>
            ))}
          </div>
        </div>

        <div className="shrink-0 px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          <button
            onClick={onClose}
            className="va-btn va-btn-primary min-h-12 w-full px-6 text-sm"
          >
            <span>Começar a jornada</span>
            <ArrowRight size={16} />
          </button>
        </div>
      </div>
    </div>
  );
};
