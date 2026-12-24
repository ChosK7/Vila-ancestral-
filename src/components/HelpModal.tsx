import React from 'react';
import { X, Flame, Users, Shield, Sparkles, ChevronLeft, MousePointerClick } from 'lucide-react';

interface HelpModalProps {
  isOpen: boolean;
  onClose: () => void;
  onBack?: () => void;
}

/**
 * Como Jogar na voz do mundo: sussurros ao redor da fogueira, não
 * manual de software. Serve tanto à tela de título quanto ao menu
 * dentro do jogo.
 */
export const HelpModal: React.FC<HelpModalProps> = ({ isOpen, onClose, onBack }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-xs animate-in fade-in">
      <div className="relative w-[94vw] max-w-md h-full bg-[#FAF3E7] border-l-4 border-[#33261D] shadow-2xl overflow-hidden flex flex-col animate-in slide-in-from-right">
        {/* Header */}
        <div className="bg-[#EFE4CE] border-b-3 border-[#33261D] px-4 py-3 flex flex-wrap items-center gap-2">
          {onBack && (
            <button
              onClick={onBack}
              className="va-btn !min-h-9 px-2.5 py-1 text-xs"
            >
              <ChevronLeft size={14} /> Menu
            </button>
          )}
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border-2 border-[#33261D] bg-[#E5B84B]">
              <Flame className="text-[#8F4F32]" size={19} />
            </span>
            <div className="min-w-0">
              <h3 className="font-display font-extrabold text-lg leading-tight text-[#2B241E]">
                Como Jogar
              </h3>
              <p className="text-[11px] font-bold leading-tight text-stone-600">
                Sussurros ao redor da fogueira
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="va-btn !min-h-9 !px-2 py-1"
            aria-label="Fechar ajuda"
          >
            <X size={18} />
          </button>
        </div>

        {/* Content */}
        <div className="p-4 overflow-y-auto space-y-4 text-xs text-stone-700 leading-relaxed font-normal flex-1">
          <div className="va-panel p-3.5 space-y-2">
            <h4 className="font-display font-bold text-sm text-stone-900 flex items-center gap-1.5">
              🔥 1. A primeira noite
            </h4>
            <p>
              Enki e Inanna acordam às <strong>15:00</strong> numa clareira que não
              reconhecem. Eles recolhem sozinhos as pilhas de madeira ao redor —
              toque numa pilha para <strong>priorizar</strong> aquela coleta, ou num
              arbusto para mandar <strong>limpar a área</strong>.
            </p>
            <p>
              Com <strong>6 madeiras</strong>, acenda a fogueira antes das{' '}
              <strong>21:30</strong>. Sem o fogo, as trevas da primeira noite os
              tragam — e não são lobos.
            </p>
          </div>

          <div className="va-panel p-3.5 space-y-2">
            <h4 className="font-display font-bold text-sm text-stone-900 flex items-center gap-1.5">
              🌾 2. O dia, as refeições e as estações
            </h4>
            <ul className="list-disc list-inside space-y-1 pl-1">
              <li>Um dia de jogo dura <strong>3 minutos reais</strong>; as estações têm 20 dias.</li>
              <li>Os aldeões comem de manhã, ao meio-dia e ao entardecer. Sem trigo, a fome cobra em vida e moral.</li>
              <li>À noite, <em>“Manter a fogueira alta”</em> acelera o relógio 3x até amanhecer, custando madeiras conforme o nível da vila.</li>
              <li>No inverno a colheita cai: estoque de trigo antes do frio é sobrevivência, não luxo.</li>
            </ul>
          </div>

          <div className="va-panel p-3.5 space-y-2">
            <h4 className="font-display font-bold text-sm text-stone-900 flex items-center gap-1.5">
              <Users size={16} className="text-amber-800" /> 3. Ofícios e novos aldeões
            </h4>
            <p>
              Em <strong>Designar Tarefas</strong>, ponha cada par de mãos onde a vila
              mais precisa: trigo, madeira, pedra e, com o tempo, argila, saber,
              obras e guarda. Aldeões livres podem ser alocados sozinhos na maior
              necessidade.
            </p>
            <p>
              Construa <strong>cabanas</strong> para haver onde dormir e acolha um
              viajante por <strong>15 de trigo</strong>. Sem teto, ninguém fica.
            </p>
          </div>

          <div className="va-panel p-3.5 space-y-2">
            <h4 className="font-display font-bold text-sm text-stone-900 flex items-center gap-1.5">
              <Sparkles size={16} className="text-[#5A6B78]" /> 4. Saber, eras e o Zigurate
            </h4>
            <p>
              Anciãos guardam o <strong>Saber Ancestral</strong> que desbloqueia
              pesquisas: foices, moenda, alvenaria, poços, tábuas de argila, polias…
              Cada era tem um objetivo na <strong>História</strong> da vila, e o
              destino de todas é o mesmo: erguer o <strong>Grande Zigurate</strong>.
            </p>
          </div>

          <div className="va-panel p-3.5 space-y-2">
            <h4 className="font-display font-bold text-sm text-stone-900 flex items-center gap-1.5">
              <Shield size={16} className="text-[#8F4F32]" /> 5. O que ronda no escuro
            </h4>
            <p>
              Depois que escurece, pares de olhos observam da mata. A fogueira
              acesa mantém o breu afastado; guardas e muralhas protegem o que a
              vila juntou. Nunca deixe o fogo morrer.
            </p>
          </div>

          <div className="va-panel p-3.5 space-y-2">
            <h4 className="font-display font-bold text-sm text-stone-900 flex items-center gap-1.5">
              <MousePointerClick size={16} className="text-amber-800" /> 6. Suas mãos na clareira
            </h4>
            <ul className="list-disc list-inside space-y-1 pl-1">
              <li><strong>Arraste</strong> para girar a vista; o botão <em>Girar / Mover mapa</em> troca o gesto de um dedo.</li>
              <li><strong>Dois dedos</strong> dão zoom e deslocam o mapa.</li>
              <li><strong>Toque num aldeão</strong> para ver vida, ofício e horário de trabalho.</li>
              <li><strong>Segure uma instalação</strong> (campo, bosque, pedreira…) para reorganizar a vila; toque no solo para pousá-la.</li>
            </ul>
          </div>
        </div>

        {/* Footer */}
        <div className="bg-[#EFE4CE] border-t-2 border-[#33261D] px-4 py-3 flex justify-end">
          <button onClick={onClose} className="va-btn va-btn-primary px-5 text-xs">
            Entendido — à fogueira!
          </button>
        </div>
      </div>
    </div>
  );
};
