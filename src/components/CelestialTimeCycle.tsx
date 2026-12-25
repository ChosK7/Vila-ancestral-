import React from 'react';
import { GameState } from '../types/game';
import { getCelestialTimeInfo } from '../utils/timeCycle';

interface CelestialTimeCycleProps {
  gameState: GameState;
  /** Versão compacta (ícone + hora) para caber na barra superior do celular. */
  compact?: boolean;
}

export const CelestialTimeCycle: React.FC<CelestialTimeCycleProps> = ({
  gameState,
  compact = false,
}) => {
  const { gameHour = 6.0, turn, year, seasonIndex } = gameState;
  const season = [
    { icon: '🌱', name: 'Primavera' },
    { icon: '☀️', name: 'Verão' },
    { icon: '🍂', name: 'Outono' },
    { icon: '❄️', name: 'Inverno' },
  ][seasonIndex] ?? { icon: '🌱', name: 'Primavera' };
  const timeInfo = getCelestialTimeInfo(gameHour);

  if (compact) {
    return (
      <div
        className={`flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border-2 border-[#33261D] px-1 py-1 shadow-sm select-none transition-all ${
          timeInfo.isDay
            ? 'bg-gradient-to-r from-[#FFFBF0] to-[#FEF3C7] text-[#2C241E]'
            : 'bg-gradient-to-r from-[#4A3828] to-[#5C4630] text-[#FFF3D6] border-[#C9A227]'
        }`}
        title={`${season.name} · Ano ${year} · Dia ${turn} — ${timeInfo.celestialName} (${timeInfo.timeFormatted}) · ${timeInfo.routineTitle}`}
      >
        <span className="shrink-0 text-sm leading-none">{timeInfo.icon}</span>
        <span className="flex flex-col leading-none">
          <span
            className={`font-mono font-black text-xs tracking-tight ${
              timeInfo.isDay ? 'text-[#2C241E]' : 'text-[#FFF3D6]'
            }`}
          >
            {timeInfo.timeFormatted}
          </span>
          <span
            className={`mt-0.5 text-[8px] font-black uppercase tracking-wide ${
              timeInfo.isDay ? 'text-amber-800/80' : 'text-[#F0D9A8]'
            }`}
          >
            {season.icon} Dia {turn}
          </span>
        </span>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-1.5 sm:gap-2">
      {/* Celestial Sun/Moon Time Display (Auto-advancing continuous clock) */}
      <div
        className={`px-3 py-1.5 rounded-xl border-2 border-[#33261D] flex items-center gap-2.5 transition-all shadow-sm select-none ${
          timeInfo.isDay
            ? 'bg-gradient-to-r from-[#FFFBF0] to-[#FEF3C7] text-[#2C241E]'
            : 'bg-gradient-to-r from-[#4A3828] to-[#5C4630] text-[#FFF3D6] border-[#C9A227]'
        }`}
        title={`Ciclo de Tempo: ${timeInfo.celestialName} (${timeInfo.timeFormatted}) · ${timeInfo.routineTitle} - ${timeInfo.routineDescription}`}
      >
        {/* Dynamic Celestial Icon (Sun in daytime hours, Moon in nighttime hours) */}
        <div className="relative flex items-center justify-center">
          <span
            className={`text-xl sm:text-2xl transition-transform duration-500 ${
              timeInfo.isDay ? 'hover:scale-110 drop-shadow-xs' : 'hover:scale-110 drop-shadow-md'
            }`}
          >
            {timeInfo.icon}
          </span>
          {/* Subtle pulse ring for meal times */}
          {(timeInfo.routine === 'breakfast' ||
            timeInfo.routine === 'lunch' ||
            timeInfo.routine === 'dinner') && (
            <span className="absolute -top-1 -right-1 flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#D4A843] opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-[#C9A227]"></span>
            </span>
          )}
        </div>

        {/* Time and Celestial Stage */}
        <div className="text-left flex flex-col justify-center">
          <div className="flex items-center gap-1.5 leading-none">
            <span
              className={`font-mono font-black text-xs sm:text-sm tracking-tight ${
                timeInfo.isDay ? 'text-[#2C241E]' : 'text-[#FFF3D6]'
              }`}
            >
              {timeInfo.timeFormatted}
            </span>
            <span
              className={`text-[9px] font-bold uppercase tracking-wider hidden sm:inline ${
                timeInfo.isDay ? 'text-amber-800/80' : 'text-[#F0D9A8]'
              }`}
            >
              · {season.icon} {season.name} · Ano {year}
            </span>
          </div>

          {/* Active Routine Pill: Café da Manhã, Almoço, Jantar, etc. */}
          <div className="flex items-center gap-1 mt-0.5">
            <span className="text-[10px]">{timeInfo.routineIcon}</span>
            <span
              className={`text-[10px] font-bold leading-none ${
                timeInfo.routine === 'breakfast'
                  ? 'text-amber-700 font-extrabold'
                  : timeInfo.routine === 'lunch'
                  ? 'text-orange-700 font-extrabold'
                  : timeInfo.routine === 'dinner'
                  ? 'text-[#B9D2DE] font-extrabold'
                  : timeInfo.isDay
                  ? 'text-stone-600'
                  : 'text-[#F5E6C8]'
              }`}
            >
              {timeInfo.routineTitle}
            </span>
          </div>
        </div>

        {/* Circular / Line Celestial Progress Arc */}
        <div className="hidden lg:flex flex-col items-center justify-center pl-1 border-l border-stone-300/40">
          <div className={`w-12 h-1.5 rounded-full overflow-hidden ${timeInfo.isDay ? 'bg-black/10' : 'bg-white/25'}`}>
            <div
              className={`h-full transition-all duration-300 ${
                timeInfo.isDay
                  ? 'bg-gradient-to-r from-[#D4A843] to-[#B0714F]'
                  : 'bg-gradient-to-r from-[#E5B84B] to-[#FFF3D6]'
              }`}
              style={{ width: `${Math.min(100, Math.max(0, timeInfo.sunPositionProgress * 100))}%` }}
            ></div>
          </div>
          <span
            className={`text-[8px] font-mono font-semibold pt-0.5 ${
              timeInfo.isDay ? 'text-stone-500' : 'text-[#E8D3A8]'
            }`}
          >
            Dia {turn}
          </span>
        </div>

      </div>
    </div>
  );
};
