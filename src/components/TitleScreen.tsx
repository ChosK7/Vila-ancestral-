import React, { useState } from 'react';
import { BookOpen, Flame, Play, RotateCcw, Users, X } from 'lucide-react';
import { SavedGameSummary } from '../game/SaveSystem';
import { audio } from '../utils/audio';

interface TitleScreenProps {
  /** Resumo do save existente; null quando não há vila para continuar. */
  savedGame: SavedGameSummary | null;
  onContinue: () => void;
  onNewGame: () => void;
  onHowToPlay: () => void;
}

const SEASONS = [
  { icon: '🌱', name: 'Primavera' },
  { icon: '☀️', name: 'Verão' },
  { icon: '🍂', name: 'Outono' },
  { icon: '❄️', name: 'Inverno' },
];

/**
 * Tela de título: a porta de entrada do jogo. A cena 3D ainda não
 * montou — relógio parado e save intacto até o jogador escolher.
 * O visual é procedural (gradiente noturno, silhueta da mata, olhos
 * nas trevas e a fogueira respirando) para não pesar no celular.
 */
export const TitleScreen: React.FC<TitleScreenProps> = ({
  savedGame,
  onContinue,
  onNewGame,
  onHowToPlay,
}) => {
  const [confirmingNewGame, setConfirmingNewGame] = useState(false);
  const season = savedGame ? SEASONS[savedGame.seasonIndex] ?? SEASONS[0] : null;

  const handleNewGame = () => {
    audio.playUiClick();
    if (savedGame) {
      setConfirmingNewGame(true);
    } else {
      onNewGame();
    }
  };

  return (
    <div className="fixed inset-0 overflow-hidden bg-[#17110d] text-[#f5ead9] select-none">
      {/* Céu noturno com estrelas procedurais */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 90% 55% at 50% 108%, rgba(229,150,60,0.34), rgba(143,79,50,0.12) 42%, transparent 68%),' +
            'radial-gradient(1.5px 1.5px at 12% 18%, rgba(255,243,214,0.9) 50%, transparent 51%),' +
            'radial-gradient(1px 1px at 28% 9%, rgba(255,243,214,0.7) 50%, transparent 51%),' +
            'radial-gradient(1.5px 1.5px at 46% 22%, rgba(255,243,214,0.55) 50%, transparent 51%),' +
            'radial-gradient(1px 1px at 63% 12%, rgba(255,243,214,0.8) 50%, transparent 51%),' +
            'radial-gradient(1.5px 1.5px at 79% 26%, rgba(255,243,214,0.6) 50%, transparent 51%),' +
            'radial-gradient(1px 1px at 90% 8%, rgba(255,243,214,0.75) 50%, transparent 51%),' +
            'radial-gradient(1px 1px at 36% 34%, rgba(255,243,214,0.4) 50%, transparent 51%),' +
            'radial-gradient(1px 1px at 71% 40%, rgba(255,243,214,0.35) 50%, transparent 51%),' +
            'linear-gradient(180deg, #120d0a 0%, #1d130c 42%, #2b1a12 72%, #17110d 100%)',
        }}
      />

      {/* Olhos rondando nas trevas, nas bordas da mata */}
      <span className="va-eyes absolute left-[7%] top-[46%] flex gap-2" aria-hidden>
        <span className="block h-1.5 w-1.5 rounded-full bg-red-500 shadow-[0_0_8px_2px_rgba(239,68,68,0.75)]" />
        <span className="block h-1.5 w-1.5 rounded-full bg-red-500 shadow-[0_0_8px_2px_rgba(239,68,68,0.75)]" />
      </span>
      <span
        className="va-eyes absolute right-[9%] top-[38%] flex gap-2"
        style={{ animationDelay: '2.4s' }}
        aria-hidden
      >
        <span className="block h-1.5 w-1.5 rounded-full bg-red-500 shadow-[0_0_8px_2px_rgba(239,68,68,0.7)]" />
        <span className="block h-1.5 w-1.5 rounded-full bg-red-500 shadow-[0_0_8px_2px_rgba(239,68,68,0.7)]" />
      </span>
      <span
        className="va-eyes absolute right-[22%] top-[58%] hidden gap-1.5 sm:flex"
        style={{ animationDelay: '4.1s' }}
        aria-hidden
      >
        <span className="block h-1 w-1 rounded-full bg-red-500/90 shadow-[0_0_7px_2px_rgba(239,68,68,0.65)]" />
        <span className="block h-1 w-1 rounded-full bg-red-500/90 shadow-[0_0_7px_2px_rgba(239,68,68,0.65)]" />
      </span>

      {/* Silhueta da mata e das colinas */}
      <svg
        className="absolute bottom-0 left-0 h-[42vh] w-full"
        viewBox="0 0 1440 420"
        preserveAspectRatio="none"
        aria-hidden
      >
        <path
          d="M0,300 L90,238 L150,292 L240,210 L320,286 L410,228 L500,300 L590,244 L680,306 L770,252 L860,312 L950,238 L1040,300 L1130,246 L1220,306 L1310,252 L1440,300 L1440,420 L0,420 Z"
          fill="#0d0906"
          opacity="0.72"
        />
        <path
          d="M0,356 C220,318 420,352 720,340 C1020,328 1220,356 1440,338 L1440,420 L0,420 Z"
          fill="#080504"
        />
      </svg>

      {/* Fogueira: brilho que respira, chama e fagulhas */}
      <div className="pointer-events-none absolute bottom-[7vh] left-1/2 -translate-x-1/2" aria-hidden>
        <div className="va-glow-breathe absolute bottom-0 left-1/2 h-44 w-80 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(255,176,84,0.5),rgba(176,113,79,0.18)_55%,transparent_72%)] blur-md" />
        <div className="relative flex flex-col items-center">
          <svg className="va-flame h-24 w-20 drop-shadow-[0_0_18px_rgba(255,150,60,0.65)]" viewBox="0 0 80 96">
            <path d="M40 2 C52 26 68 38 68 62 a28 28 0 1 1 -56 0 C12 40 30 26 40 2 Z" fill="#c95f2e" />
            <path d="M40 22 C49 40 58 48 58 64 a18 18 0 1 1 -36 0 C22 50 33 40 40 22 Z" fill="#e8963c" />
            <path d="M40 46 C46 56 50 60 50 68 a10 10 0 1 1 -20 0 C30 61 35 55 40 46 Z" fill="#ffd98a" />
          </svg>
          <svg className="-mt-3 h-6 w-32" viewBox="0 0 128 24">
            <rect x="14" y="10" width="100" height="9" rx="4.5" fill="#3a2417" transform="rotate(7 64 14)" />
            <rect x="14" y="10" width="100" height="9" rx="4.5" fill="#4a2e1c" transform="rotate(-7 64 14)" />
          </svg>
          {[
            { left: '38%', delay: '0s', drift: '-16px' },
            { left: '50%', delay: '0.9s', drift: '10px' },
            { left: '60%', delay: '1.7s', drift: '20px' },
            { left: '45%', delay: '2.5s', drift: '-8px' },
            { left: '55%', delay: '3.1s', drift: '14px' },
          ].map((ember, i) => (
            <span
              key={i}
              className="va-ember absolute bottom-16 h-1.5 w-1.5 rounded-full bg-amber-300 shadow-[0_0_8px_2px_rgba(255,176,84,0.8)]"
              style={
                {
                  left: ember.left,
                  animationDelay: ember.delay,
                  '--ember-drift': ember.drift,
                } as React.CSSProperties
              }
            />
          ))}
        </div>
      </div>

      {/* Título e menu */}
      <main className="relative z-10 flex h-full flex-col items-center justify-center px-5 pb-[24vh] pt-8">
        <p className="va-modal-card font-hand text-sm font-bold uppercase tracking-[0.32em] text-amber-200/85">
          Enki &amp; Inanna · Ano 1
        </p>
        <h1 className="va-modal-card va-title-text mt-2 text-center font-display text-[13.5vw] font-black leading-[0.95] tracking-wide sm:text-7xl md:text-8xl">
          VILA
          <br />
          ANCESTRAL
        </h1>
        <p className="va-modal-card mt-3 max-w-md text-center text-sm font-semibold text-[#f0d9a8] sm:text-base">
          Erga a primeira fogueira contra as trevas — e um dia, o Grande
          Zigurate tocará o céu.
        </p>

        <nav className="mt-7 flex w-full max-w-xs flex-col gap-3" aria-label="Menu principal">
          {savedGame && (
            <button
              onClick={() => {
                audio.playConfirm();
                onContinue();
              }}
              className="va-btn va-btn-primary min-h-14 flex-col !gap-0.5 px-5 py-2.5 text-base"
            >
              <span className="flex items-center gap-2">
                <Play size={18} /> Continuar
              </span>
              <span className="flex items-center gap-1.5 font-sans text-[11px] font-bold normal-case tracking-normal text-[#5c3a1e]">
                <span>
                  {season?.icon} {season?.name} · Ano {savedGame.year} · Dia{' '}
                  {savedGame.turn}
                </span>
                <span aria-hidden>·</span>
                <span className="flex items-center gap-0.5">
                  <Users size={11} /> {savedGame.villagersCount}
                </span>
              </span>
            </button>
          )}

          <button
            onClick={handleNewGame}
            className={`va-btn min-h-14 px-5 text-base ${savedGame ? 'va-btn-dark' : 'va-btn-primary'}`}
          >
            <Flame size={18} /> Novo Jogo
          </button>

          <button
            onClick={() => {
              audio.playUiClick();
              onHowToPlay();
            }}
            className="va-btn va-btn-dark min-h-12 px-5 text-sm"
          >
            <BookOpen size={16} /> Como Jogar
          </button>
        </nav>

        <p className="mt-5 text-center text-[11px] font-semibold text-[#c9b18c]/80">
          Toque para entrar · o som da vila começa no primeiro toque
        </p>
      </main>

      {/* Confirmação do Novo Jogo: apaga a vila salva */}
      {confirmingNewGame && savedGame && (
        <div className="fixed inset-0 z-20 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px] animate-in fade-in">
          <div className="va-panel va-modal-card flex max-h-[92dvh] w-full max-w-sm flex-col overflow-hidden text-center text-[#2c241e]">
            <div className="min-h-0 flex-1 overflow-y-auto p-5 pb-0">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border-2 border-[#33261d] bg-[#e5b84b]">
                <RotateCcw size={22} className="text-[#33261d]" />
              </div>
              <h2 className="font-display text-lg font-black">Abandonar esta vila?</h2>
              <p className="mt-2 text-sm font-medium leading-relaxed text-stone-700">
                A vila de {savedGame.playerName} — {season?.name} do Ano{' '}
                {savedGame.year}, dia {savedGame.turn}, {savedGame.villagersCount}{' '}
                aldeões — será apagada para Enki e Inanna acordarem de novo na
                clareira. Não há volta.
              </p>
            </div>
            <div className="flex shrink-0 flex-col gap-2.5 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
              <button
                onClick={() => {
                  audio.playConfirm();
                  setConfirmingNewGame(false);
                  onNewGame();
                }}
                className="va-btn va-btn-ember min-h-12 w-full text-sm"
              >
                <Flame size={16} /> Sim, recomeçar do zero
              </button>
              <button
                onClick={() => {
                  audio.playUiClick();
                  setConfirmingNewGame(false);
                }}
                className="va-btn min-h-12 w-full text-sm"
              >
                <X size={16} /> Ficar com a minha vila
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
