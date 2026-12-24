import React, { useEffect, useRef, useState } from 'react';
import { GameState } from '../types/game';
import { ChevronDown, ChevronUp, Shield, Users, AlertTriangle, Heart } from 'lucide-react';
import { audio } from '../utils/audio';
import { calculateDefense } from '../game/ResourceSystem';

/** Contador que pulsa quando o valor muda — retorno imediato da coleta. */
const ResourceCount: React.FC<{ value: number }> = ({ value }) => {
  const [pulsing, setPulsing] = useState(false);
  const previous = useRef(value);
  useEffect(() => {
    if (previous.current === value) return;
    previous.current = value;
    setPulsing(true);
    const t = window.setTimeout(() => setPulsing(false), 450);
    return () => window.clearTimeout(t);
  }, [value]);
  return (
    <strong className={`font-mono inline-block ${pulsing ? 'va-resource-pulse text-[#8F4F32]' : ''}`}>
      {value}
    </strong>
  );
};

interface ExpandableResourceBarProps {
  gameState: GameState;
  isExpanded: boolean;
  onToggleExpand: () => void;
  rates: {
    foodNet: number;
    foodProduced: number;
    foodConsumed: number;
    wood: number;
    stone: number;
    clay: number;
    knowledge: number;
  };
}

export const ExpandableResourceBar: React.FC<ExpandableResourceBarProps> = ({
  gameState,
  isExpanded,
  onToggleExpand,
  rates,
}) => {
  const { resources, maxStorage, villagers, buildings } = gameState;

  // Calculate housing capacity
  const housingCap = Object.values(buildings).reduce(
    (acc, b) => acc + (b.housingCap || 0) * b.count,
    0
  );

  // Village Defense score (regra única em calculateDefense)
  const guardsCount = villagers.filter((v) => v.job === 'guard').length;
  const wallBonus = (buildings.stone_wall?.count || 0) * 50;
  const totalDefense = calculateDefense(villagers, buildings);

  // Average Morale
  const avgMorale = villagers.length > 0
    ? Math.round(villagers.reduce((acc, v) => acc + v.morale, 0) / villagers.length)
    : 80;

  // O painel expandido se ancora no cabeçalho (fixed, largura da tela) e
  // não no botão: antes ele se centralizava no botão e ficava cortado
  // na direita do celular.
  return (
    <div>
      {/* Compact Trigger Button (Shown in the top header) */}
      <button
        onClick={() => {
          audio.playUiClick();
          onToggleExpand();
        }}
        className={`flex min-h-11 items-center gap-1 sm:gap-2 px-1.5 sm:px-3 py-1.5 rounded-xl border-2 border-[#33261D] text-xs font-bold transition-all shadow-[0_3px_0_rgba(51,38,29,0.9)] active:translate-y-0.5 active:shadow-[0_1px_0_rgba(51,38,29,0.9)] cursor-pointer ${
          isExpanded
            ? 'bg-[#33261D] text-[#FFFBF5]'
            : 'bg-[#FFFDF9]/95 text-stone-900 hover:bg-[#F5EAD9]'
        }`}
        title="Clique para ver todos os recursos (Argila, Conhecimento, Defesa, Armazenamento)"
      >
        <span className="flex items-center gap-0.5 sm:gap-1">
          <span>🌾</span>
          <ResourceCount value={Math.floor(resources.food)} />
        </span>
        <span className={isExpanded ? 'text-[#C9A227]' : 'text-stone-300'}>·</span>
        <span className="flex items-center gap-0.5 sm:gap-1">
          <span>🪵</span>
          <ResourceCount value={Math.floor(resources.wood)} />
        </span>
        {/* No celular a barra mostra só comida e madeira — pedra e
            aldeões/capacidade ficam no painel expandido. Sem isso o
            cabeçalho não cabe em 360 px e o relógio e o menu ⋯ cortam. */}
        <span className="hidden sm:flex items-center gap-1.5">
          <span className={isExpanded ? 'text-[#C9A227]' : 'text-stone-300'}>·</span>
          <span className="flex items-center gap-1">
            <span>🪨</span>
            <ResourceCount value={Math.floor(resources.stone)} />
          </span>
        </span>
        <span className="hidden sm:flex items-center gap-1.5">
          <span className={isExpanded ? 'text-[#C9A227]' : 'text-stone-300'}>·</span>
          <span className="flex items-center gap-1">
            <Users size={12} className={isExpanded ? 'text-[#E5B84B]' : 'text-amber-800'} />
            <ResourceCount value={villagers.length} /><span className="font-mono">/{housingCap}</span>
          </span>
        </span>

        <span className="ml-1 text-[11px] font-hand font-extrabold text-[#78350F] hidden sm:flex items-center gap-0.5 bg-[#FAF3E7] px-1.5 py-0.5 rounded-md border border-stone-300">
          <span>Recursos</span>
          {isExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
        </span>
        <span className={`sm:hidden ${isExpanded ? 'text-[#F5E6C8]' : 'text-[#78350F]'}`}>
          {isExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
        </span>
      </button>

      {/* Expanded Floating Drawer (Drops right below the top line header) */}
      {isExpanded && (
        <div className="va-panel absolute top-full left-1/2 -translate-x-1/2 mt-2 z-50 w-[94vw] max-w-4xl max-h-[calc(100dvh-5.5rem)] overflow-y-auto p-3 sm:p-4 animate-in fade-in slide-in-from-top-2 pointer-events-auto">
          <div className="flex items-center justify-between gap-2 pb-2 mb-3 border-b-2 border-stone-200">
            <div className="flex items-center gap-2">
              <span className="text-lg">🏺</span>
              <div>
                <h4 className="font-display font-black text-sm text-[#2C241E] leading-tight">
                  Painel Completo de Recursos da Vila
                </h4>
                <p className="text-[11px] font-hand font-bold text-stone-600">
                  Valores atuais, capacidade de celeiro e rendimento sazonal
                </p>
              </div>
            </div>

            <button
              onClick={onToggleExpand}
              className="va-btn !min-h-9 px-2.5 py-1 text-xs"
            >
              <span>Recolher</span>
              <ChevronUp size={14} />
            </button>
          </div>

          {/* Detailed Cards for All Resources */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-4 gap-2.5">
            {/* 1. Trigo / Alimento */}
            <div className={`p-2.5 rounded-xl border-2 border-[#33261D] bg-[#FFFBF5] flex flex-col justify-between ${
              resources.food <= 5 ? 'ring-2 ring-[#B0563A] bg-[#F6E3D8]/70' : ''
            }`}>
              <div className="flex items-center justify-between text-xs font-bold text-stone-700">
                <span className="flex items-center gap-1">🌾 Trigo / Alimento</span>
                <span className={`text-[11px] font-bold ${rates.foodNet >= 0 ? 'text-[#55684A]' : 'text-[#A84A32]'}`}>
                  {rates.foodNet >= 0 ? `+${rates.foodNet}` : rates.foodNet}/turno
                </span>
              </div>
              <div className="flex items-baseline justify-between my-1">
                <span className="font-display font-black text-lg text-stone-900">
                  {Math.floor(resources.food)}
                </span>
                <span className="text-xs text-stone-400 font-medium">/{maxStorage.food} máx</span>
              </div>
              <div className="text-[10px] text-stone-500 leading-tight">
                Colheita: <strong className="text-[#55684A]">+{rates.foodProduced}</strong> · Consumo: <strong className="text-[#A84A32]">-{rates.foodConsumed} 🌾</strong> pelos aldeões
              </div>
              {resources.food <= 5 && (
                <span className="text-[9px] font-bold text-[#A84A32] animate-pulse mt-0.5 flex items-center gap-1">
                  <AlertTriangle size={10} /> Risco de Fome! Aldeões perdem vida.
                </span>
              )}
            </div>

            {/* 2. Madeira */}
            <div className="p-2.5 rounded-xl border-2 border-[#33261D] bg-[#FFFBF5] flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs font-bold text-stone-700">
                <span className="flex items-center gap-1">🪵 Madeira</span>
                <span className="text-[11px] font-bold text-[#55684A]">
                  +{rates.wood - (gameState.woodConsumedPerTurn || 1)}/turno
                </span>
              </div>
              <div className="flex items-baseline justify-between my-1">
                <span className="font-display font-black text-lg text-stone-900">
                  {Math.floor(resources.wood)}
                </span>
                <span className="text-xs text-stone-400 font-medium">/{maxStorage.wood} máx</span>
              </div>
              <div className="text-[10px] text-stone-500 leading-tight">
                Produz: +{rates.wood} · Fogueira: -{gameState.woodConsumedPerTurn || 1} 🪵/estação
              </div>
            </div>

            {/* 3. Pedra */}
            <div className="p-2.5 rounded-xl border-2 border-[#33261D] bg-[#FFFBF5] flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs font-bold text-stone-700">
                <span className="flex items-center gap-1">🪨 Pedra</span>
                <span className="text-[11px] font-bold text-[#55684A]">+{rates.stone}/turno</span>
              </div>
              <div className="flex items-baseline justify-between my-1">
                <span className="font-display font-black text-lg text-stone-900">
                  {Math.floor(resources.stone)}
                </span>
                <span className="text-xs text-stone-400 font-medium">/{maxStorage.stone} máx</span>
              </div>
              <div className="text-[10px] text-stone-500">
                Para alvenaria, fornos e muralhas
              </div>
            </div>

            {/* 4. Argila (Recurso que não aparece no resumo compacto!) */}
            <div className="p-2.5 rounded-xl border-2 border-[#33261D] bg-[#FFFBF5] flex flex-col justify-between ring-1 ring-[#D4A843]">
              <div className="flex items-center justify-between text-xs font-bold text-stone-700">
                <span className="flex items-center gap-1">🧱 Argila</span>
                <span className="text-[11px] font-bold text-[#55684A]">+{rates.clay}/turno</span>
              </div>
              <div className="flex items-baseline justify-between my-1">
                <span className="font-display font-black text-lg text-stone-900">
                  {Math.floor(resources.clay)}
                </span>
                <span className="text-xs text-stone-400 font-medium">/{maxStorage.clay} máx</span>
              </div>
              <div className="text-[10px] text-stone-500">
                Para cerâmica, fornos e tábuas
              </div>
            </div>

            {/* 5. Conhecimento / Saber (Recurso oculto no resumo!) */}
            <div className="p-2.5 rounded-xl border-2 border-[#33261D] bg-[#EDF2F4] flex flex-col justify-between ring-1 ring-[#B9C9D2]">
              <div className="flex items-center justify-between text-xs font-bold text-[#3D4A52]">
                <span className="flex items-center gap-1">📜 Saber Ancestral</span>
                <span className="text-[11px] font-bold text-[#5A6B78]">+{rates.knowledge}/turno</span>
              </div>
              <div className="flex items-baseline justify-between my-1">
                <span className="font-display font-black text-lg text-[#3D4A52]">
                  {Math.floor(resources.knowledge)}
                </span>
                <span className="text-xs text-[#9AB0BC] font-medium">pontos</span>
              </div>
              <div className="text-[10px] text-[#7A9BA8]">
                Gerado por Anciãos para pesquisas
              </div>
            </div>

            {/* 6. Defesa Militar (Recurso oculto no resumo!) */}
            <div className="p-2.5 rounded-xl border-2 border-[#33261D] bg-[#FFFBF5] flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs font-bold text-stone-700">
                <span className="flex items-center gap-1">
                  <Shield size={12} className="text-amber-800" /> Defesa da Aldeia
                </span>
                <span className="text-[11px] font-bold text-amber-800">{guardsCount} guardas</span>
              </div>
              <div className="flex items-baseline justify-between my-1">
                <span className="font-display font-black text-lg text-stone-900">
                  {totalDefense}
                </span>
                <span className="text-xs text-stone-400 font-medium">pts defesa</span>
              </div>
              <div className="text-[10px] text-stone-500">
                Muralhas: +{wallBonus} · Guardas: +{guardsCount * 15}
              </div>
            </div>

            {/* 7. População e Vagas */}
            <div className="p-2.5 rounded-xl border-2 border-[#33261D] bg-[#FFFBF5] flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs font-bold text-stone-700">
                <span className="flex items-center gap-1">
                  <Users size={12} className="text-amber-800" /> População
                </span>
                <span className="text-[11px] font-bold text-stone-600">
                  {housingCap - villagers.length > 0 ? `${housingCap - villagers.length} vagas` : 'Lotado'}
                </span>
              </div>
              <div className="flex items-baseline justify-between my-1">
                <span className="font-display font-black text-lg text-stone-900">
                  {villagers.length}
                </span>
                <span className="text-xs text-stone-400 font-medium">/{housingCap} habitação</span>
              </div>
              <div className="text-[10px] text-stone-500">
                Construa cabanas para acolher mais
              </div>
            </div>

            {/* 8. Moral Média da Vila */}
            <div className="p-2.5 rounded-xl border-2 border-[#33261D] bg-[#FFFBF5] flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs font-bold text-stone-700">
                <span className="flex items-center gap-1">
                  <Heart size={12} className="text-rose-600" /> Moral Geral
                </span>
                <span className="text-[11px] font-bold text-[#55684A]">
                  {avgMorale >= 75 ? '+15% bônus' : avgMorale <= 40 ? '-20% rendimento' : 'Normal'}
                </span>
              </div>
              <div className="flex items-baseline justify-between my-1">
                <span className="font-display font-black text-lg text-stone-900">
                  {avgMorale}%
                </span>
                <span className="text-xs text-stone-400 font-medium">bem-estar</span>
              </div>
              <div className="text-[10px] text-stone-500">
                Mantida com comida farta e poços
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
