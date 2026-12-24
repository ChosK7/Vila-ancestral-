import React from 'react';
import { Check, RotateCcw, X } from 'lucide-react';
import { GameState, Villager } from '../types/game';
import {
  decimalToTimeString,
  timeStringToDecimal,
} from '../game/ScheduleSystem';
import { audio } from '../utils/audio';
import { markHintsSeen } from '../utils/hints';
import { getCelestialTimeInfo } from '../utils/timeCycle';
import {
  AvailableFacility,
  DEFAULT_FACILITY_CONFIGS,
} from './facilities';

export interface SceneOverlayProps {
  mountRef: React.RefObject<HTMLDivElement | null>;
  gameState: GameState;
  selectedVillagerId: string | null;
  onSelectVillager: (villager: Villager | null) => void;
  onUpdateVillagerSchedule?: (
    villagerId: string,
    workStart: number,
    workEnd: number
  ) => void;
  cameraMode: 'rotate' | 'pan';
  setCameraMode: React.Dispatch<React.SetStateAction<'rotate' | 'pan'>>;
  isMoveMode: boolean;
  setIsMoveMode: React.Dispatch<React.SetStateAction<boolean>>;
  selectedFacilityId: string | null;
  setSelectedFacilityId: React.Dispatch<
    React.SetStateAction<string | null>
  >;
  availableFacilities: AvailableFacility[];
  facilityPositions: Record<string, { x: number; z: number }>;
  handleResetFacilityPositions: () => void;
  moveToast: string | null;
  setMoveToast: React.Dispatch<React.SetStateAction<string | null>>;
  hintsVisible: boolean;
  setHintsVisible: React.Dispatch<React.SetStateAction<boolean>>;
  handleMouseDown: (e: React.MouseEvent) => void;
  handleMouseMove: (e: React.MouseEvent) => void;
  handleMouseUp: (e: React.MouseEvent) => void;
  handleWheel: (e: React.WheelEvent) => void;
  handleTouchStart: (e: React.TouchEvent) => void;
  handleTouchMove: (e: React.TouchEvent) => void;
  handleTouchEnd: () => void;
  handleClick: (e: React.MouseEvent) => void;
}

export const SceneOverlay: React.FC<SceneOverlayProps> = ({
  mountRef,
  gameState,
  selectedVillagerId,
  onSelectVillager,
  onUpdateVillagerSchedule,
  cameraMode,
  setCameraMode,
  isMoveMode,
  setIsMoveMode,
  selectedFacilityId,
  setSelectedFacilityId,
  availableFacilities,
  facilityPositions,
  handleResetFacilityPositions,
  moveToast,
  setMoveToast,
  hintsVisible,
  setHintsVisible,
  handleMouseDown,
  handleMouseMove,
  handleMouseUp,
  handleWheel,
  handleTouchStart,
  handleTouchMove,
  handleTouchEnd,
  handleClick,
}) => {
  const selectedVillager = gameState.villagers.find((v) => v.id === selectedVillagerId);

  return (
    <div
      ref={mountRef}
      className="absolute inset-0 w-full h-full overflow-hidden bg-[#9FB4BD] cursor-grab active:cursor-grabbing select-none touch-none"
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onWheel={handleWheel}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onClick={handleClick}
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Modo da câmera (Fase 4): alterna arrastar com um dedo entre
          girar e deslizar o mapa. Dois dedos sempre dão zoom e pan. */}
      <button
        onClick={(e) => {
          e.stopPropagation();
          audio.playUiClick();
          setCameraMode((m) => (m === 'rotate' ? 'pan' : 'rotate'));
        }}
        onMouseDown={(e) => e.stopPropagation()}
        onTouchStart={(e) => e.stopPropagation()}
        className="va-btn absolute bottom-[8.5rem] right-3 z-20 min-h-11 rounded-full px-3.5 text-[11px]"
        title={
          cameraMode === 'rotate'
            ? 'Arrastar com um dedo gira a câmera. Toque para deslizar o mapa.'
            : 'Arrastar com um dedo desliza o mapa. Toque para girar a câmera.'
        }
      >
        {cameraMode === 'rotate' ? '🔄 Girar' : '✋ Mover mapa'}
      </button>

      {/* Move Facility Floating Toolbar (entra com segurar numa instalação) */}
      {isMoveMode && (
        <div onMouseDown={(e) => e.stopPropagation()} onTouchStart={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()} className="va-panel absolute top-[11rem] left-1/2 -translate-x-1/2 z-20 w-[94%] max-w-xl p-3 animate-in fade-in slide-in-from-top-3 pointer-events-auto md:top-16">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-stone-200 pb-2 mb-2">
            <div className="flex items-center gap-2">
              <span className="text-lg">🏗️</span>
              <div>
                <h3 className="font-hand font-extrabold text-sm sm:text-base text-stone-900 leading-tight">
                  Reorganizar Instalações da Vila
                </h3>
                <p className="text-[11px] text-amber-900 font-bold">
                  {selectedFacilityId
                    ? `Selecionado: ${DEFAULT_FACILITY_CONFIGS[selectedFacilityId]?.name || selectedFacilityId}. Toque no solo 3D para reposicionar.`
                    : 'Segure numa instalação na cena para selecioná-la, ou escolha uma abaixo.'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 ml-auto">
              <button
                onClick={handleResetFacilityPositions}
                className="px-2 py-1 text-[11px] font-bold rounded-lg border border-stone-300 text-stone-700 hover:bg-stone-200 transition-colors flex items-center gap-1 cursor-pointer"
                title="Restaurar posições originais da aldeia"
              >
                <RotateCcw size={12} />
                <span>Padrão</span>
              </button>
              <button
                onClick={() => setIsMoveMode(false)}
                className="px-3 py-1 text-xs font-extrabold rounded-lg bg-[#6B7D57] text-white hover:bg-[#5A6B4A] shadow-xs transition-colors flex items-center gap-1 cursor-pointer"
              >
                <Check size={13} />
                <span>Concluir</span>
              </button>
            </div>
          </div>

          {/* Facility Chips Selection List */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 pt-0.5 scrollbar-thin">
            {availableFacilities.map((fac) => {
              const isSelected = selectedFacilityId === fac.id;
              const currentPos = facilityPositions[fac.id];
              return (
                <button
                  key={fac.id}
                  onClick={() => {
                    setSelectedFacilityId(fac.id);
                    audio.playWood();
                  }}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 whitespace-nowrap transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-[#D4A843] text-stone-950 ring-2 ring-stone-900 shadow-xs font-extrabold scale-105'
                      : 'bg-stone-100 hover:bg-[#EFE4CE] text-stone-800 border border-stone-300/80'
                  }`}
                  title={`${fac.description}${currentPos ? ` (X: ${currentPos.x}, Z: ${currentPos.z})` : ''}`}
                >
                  <span>{fac.icon}</span>
                  <span>{fac.name}</span>
                </button>
              );
            })}
          </div>

          <div className="mt-2 text-[11px] text-stone-600 flex items-center justify-between border-t border-stone-200/80 pt-1.5">
            <span className="italic">
              💡 Os aldeões atualizarão automaticamente suas rotas para o novo local!
            </span>
            {selectedFacilityId && facilityPositions[selectedFacilityId] && (
              <span className="font-mono text-[10px] text-stone-500 font-bold">
                X: {facilityPositions[selectedFacilityId].x} | Z: {facilityPositions[selectedFacilityId].z}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Floating Toast Notification */}
      {moveToast && (
        <div className="va-panel-dark va-toast absolute top-[11.5rem] left-1/2 -translate-x-1/2 z-30 flex max-w-[92vw] items-center gap-2 px-4 py-2.5 text-center text-xs font-bold pointer-events-none md:top-40">
          <span>✨</span>
          <span>{moveToast}</span>
        </div>
      )}

      {/* Selected Character 3D Inspector Card */}
      {selectedVillager && (
        <div onMouseDown={(e) => e.stopPropagation()} onTouchStart={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()} className="va-panel absolute top-[11rem] left-3 sm:left-4 z-10 p-3 w-[min(86vw,20rem)] max-h-[calc(100dvh-16rem)] overflow-y-auto animate-in fade-in slide-in-from-top-2 pointer-events-auto">
          <div className="flex items-center justify-between gap-3 border-b-2 border-stone-200 pb-2 mb-2">
            <div className="flex items-center gap-2">
              <div
                className="w-8 h-8 rounded-full border-2 border-[#33261D] flex items-center justify-center relative shadow-xs"
                style={{ backgroundColor: selectedVillager.tunicColor }}
              >
                <div className="w-3.5 h-3.5 rounded-full bg-white border border-[#33261D]"></div>
              </div>
              <div>
                <h4 className="font-hand font-extrabold text-base text-stone-900 leading-tight">
                  {selectedVillager.name}
                </h4>
                <p className="text-[11px] text-amber-900 font-bold">
                  Ofício: {selectedVillager.job.toUpperCase()}
                </p>
              </div>
            </div>

            <button
              onClick={() => onSelectVillager(null)}
              className="text-stone-400 hover:text-stone-700 font-bold text-xs p-1 cursor-pointer"
            >
              ✕
            </button>
          </div>

          {/* Health & Alimentation Status */}
          <div className="space-y-1 mb-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-stone-700 flex items-center gap-1">
                ❤️ Vida:
              </span>
              <span className="font-mono font-bold text-stone-900">
                {selectedVillager.health ?? 100}/100
              </span>
            </div>
            <div className="w-full h-1.5 bg-stone-200 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all ${
                  (selectedVillager.health ?? 100) > 50
                    ? 'bg-[#7A8B6F]'
                    : (selectedVillager.health ?? 100) > 25
                    ? 'bg-[#C9A227]'
                    : 'bg-[#B0563A]'
                }`}
                style={{ width: `${selectedVillager.health ?? 100}%` }}
              ></div>
            </div>

            <div className="flex items-center justify-between text-[11px] pt-1">
              <span className="text-stone-600">Alimentação:</span>
              <span
                className={`font-bold ${
                  selectedVillager.isFed !== false ? 'text-[#55684A]' : 'text-[#A84A32]'
                }`}
              >
                {selectedVillager.isFed !== false ? '🍞 Saciado' : '⚠️ Com Fome (-20 HP/turno)'}
              </span>
            </div>

            {/* Current Daily Routine / Meal Status */}
            <div className="flex items-center justify-between text-[11px] pt-1 border-t border-stone-200/80">
              <span className="text-stone-600">Rotina Atual:</span>
              <span className="font-extrabold text-amber-900 flex items-center gap-1">
                <span>{getCelestialTimeInfo(gameState.gameHour ?? 6.0).routineIcon}</span>
                <span>{getCelestialTimeInfo(gameState.gameHour ?? 6.0).routineTitle}</span>
              </span>
            </div>
          </div>

          {/* Horário Individual de Trabalho */}
          <div className="border-t border-stone-200/90 pt-2 mb-2">
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="font-bold text-stone-800 flex items-center gap-1">
                ⏱️ Horário de trabalho
              </span>
              <span
                className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                  selectedVillager.job === 'idle'
                    ? 'bg-stone-100 text-stone-500 border border-stone-200'
                    : selectedVillager.isWorking
                    ? 'bg-[#E7EADF] text-[#46543C] border border-[#A9B89A]'
                    : 'bg-amber-50 text-amber-800 border border-amber-200'
                }`}
              >
                {selectedVillager.job === 'idle'
                  ? '💤 Ocioso'
                  : selectedVillager.isWorking
                  ? '🔨 Em Expediente'
                  : '☕ Fora do Expediente'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 bg-[#F8F5EE] p-2 rounded-xl border border-stone-300/80">
              <div>
                <label className="block text-[11px] font-bold text-stone-700 mb-0.5">
                  Início:
                </label>
                <input
                  type="time"
                  value={decimalToTimeString(selectedVillager.workStart ?? 7.0)}
                  onChange={(e) => {
                    const newStart = timeStringToDecimal(e.target.value);
                    onUpdateVillagerSchedule?.(
                      selectedVillager.id,
                      newStart,
                      selectedVillager.workEnd ?? 17.0
                    );
                  }}
                  className="w-full bg-white border-2 border-stone-300 hover:border-[#C9A227] focus:border-[#A87B1F] rounded-lg px-2 py-1 text-xs font-mono font-bold text-stone-900 focus:outline-none cursor-pointer"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-stone-700 mb-0.5">
                  Fim:
                </label>
                <input
                  type="time"
                  value={decimalToTimeString(selectedVillager.workEnd ?? 17.0)}
                  onChange={(e) => {
                    const newEnd = timeStringToDecimal(e.target.value);
                    onUpdateVillagerSchedule?.(
                      selectedVillager.id,
                      selectedVillager.workStart ?? 7.0,
                      newEnd
                    );
                  }}
                  className="w-full bg-white border-2 border-stone-300 hover:border-[#C9A227] focus:border-[#A87B1F] rounded-lg px-2 py-1 text-xs font-mono font-bold text-stone-900 focus:outline-none cursor-pointer"
                />
              </div>
            </div>

            <p className="text-[10px] text-stone-500 mt-1 leading-tight">
              {selectedVillager.workStart === selectedVillager.workEnd
                ? '⚠️ Início igual ao fim: sem expediente de trabalho.'
                : selectedVillager.workStart > selectedVillager.workEnd
                ? '🌙 Turno noturno ativo (passa pela madrugada).'
                : '☀️ Turno diurno ativo.'}
            </p>
          </div>

          <p className="text-xs text-stone-600 mb-2">
            Perk: <strong className="text-stone-800">{selectedVillager.trait.name}</strong> ({selectedVillager.trait.description})
          </p>

          <p className="text-[11px] text-stone-500 italic">
            💡 Dica: Clique no chão 3D para ordenar este aldeão a se mover para aquele ponto!
          </p>
        </div>
      )}

      {/* Controls helper hint in corner — só até ser dispensada uma vez */}
      {hintsVisible && (
        <div className="va-panel absolute bottom-[4.75rem] left-3 z-10 flex max-w-[calc(100vw-7.5rem)] flex-wrap items-center gap-x-2 gap-y-1 px-3 py-2 text-[11px] font-medium text-stone-700">
          <span>🖱️ Arraste para girar</span>
          <span>·</span>
          <span>📜 Zoom</span>
          <span>·</span>
          <span>🗺️ Dois dedos deslocam o mapa</span>
          <span>·</span>
          <span>🎯 Clique nos aldeões</span>
          <button
            onClick={(e) => {
              e.stopPropagation();
              audio.playUiClick();
              markHintsSeen(typeof localStorage !== 'undefined' ? localStorage : null);
              setHintsVisible(false);
            }}
            onMouseDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            className="ml-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-stone-300 bg-[#FFFBF5] text-stone-600 transition-colors hover:bg-[#EFE4CE] hover:text-stone-900 cursor-pointer pointer-events-auto"
            title="Dispensar dicas"
            aria-label="Dispensar dicas"
          >
            <X size={14} />
          </button>
        </div>
      )}
    </div>
  );
};
