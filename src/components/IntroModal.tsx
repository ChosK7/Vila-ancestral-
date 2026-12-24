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
      <div className="relative w-full max-w-lg bg-[#FAF3E7] border-4 border-[#33261D] rounded-3xl shadow-2xl overflow-hidden p-6 space-y-4">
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

        <button
          onClick={onClose}
          className="w-full px-6 py-3 rounded-xl border-2 border-[#33261D] bg-[#E5B84B] font-bold text-sm text-[#2C241E] hover:bg-[#D9A036] shadow-sm flex items-center justify-center gap-1.5"
        >
          <span>Começar a jornada</span>
          <ArrowRight size={16} />
        </button>
      </div>
    </div>
  );
};
