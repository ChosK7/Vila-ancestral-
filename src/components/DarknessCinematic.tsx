import { useEffect, useRef } from 'react';
import { audio } from '../utils/audio';

/**
 * DarknessCinematic — a primeira noite sem fogo.
 *
 * A derrota não é instantânea: a noite chega pelas bordas, olhos
 * vermelhos brilham dentro do breu, e o breu cobre tudo — só então o
 * jogo mostra a mensagem de game over. Dura 6 segundos.
 *
 * Fica no estado (e no save) para o jogador não escapar da cena
 * recarregando a página no meio dela.
 */
export const DARKNESS_CINEMATIC_MS = 6000;

/** Pares de olhos: posição na tela e quando cada par aparece. */
const EYES = [
  { left: '18%', top: '28%', delay: 1.0 },
  { left: '62%', top: '20%', delay: 1.6 },
  { left: '36%', top: '54%', delay: 2.2 },
  { left: '78%', top: '46%', delay: 2.8 },
  { left: '48%', top: '72%', delay: 3.4 },
];

export const DarknessCinematic: React.FC<{ onComplete: () => void }> = ({
  onComplete,
}) => {
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    audio.playDarkness();
    const timer = setTimeout(() => onCompleteRef.current(), DARKNESS_CINEMATIC_MS);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div
      className="fixed inset-0 z-[60] pointer-events-auto"
      aria-hidden="true"
    >
      <style>{`
        @keyframes darkness-vignette {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes darkness-black {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes darkness-eyes {
          from { opacity: 0; transform: scale(0.85) translateY(8px); }
          to { opacity: 1; transform: scale(1.1) translateY(0); }
        }
        @keyframes darkness-blink {
          0%, 88%, 100% { transform: scaleY(1); }
          92%, 96% { transform: scaleY(0.1); }
        }
        .darkness-eye {
          display: block;
          width: 10px;
          height: 16px;
          border-radius: 50%;
          background: #ef4444;
          box-shadow:
            0 0 14px 5px rgba(239, 68, 68, 0.8),
            0 0 32px 10px rgba(239, 68, 68, 0.35);
          animation: darkness-blink 3.5s ease-in-out infinite;
        }
      `}</style>

      {/* A noite chegando pelas bordas */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse at center, transparent 28%, rgba(0,0,0,0.85) 72%, #000 100%)',
          animation: 'darkness-vignette 1.6s ease-out both',
        }}
      />

      {/* Olhos vermelhos dentro do breu */}
      {EYES.map((eye, i) => (
        <div
          key={i}
          className="absolute flex items-center gap-3"
          style={{
            left: eye.left,
            top: eye.top,
            animation: `darkness-eyes 4s ease-out ${eye.delay}s both`,
          }}
        >
          <span
            className="darkness-eye"
            style={{ animationDelay: `${eye.delay + 0.4}s` }}
          />
          <span
            className="darkness-eye"
            style={{ animationDelay: `${eye.delay + 0.9}s` }}
          />
        </div>
      ))}

      {/* O breu cobre tudo por completo */}
      <div
        className="absolute inset-0 bg-black"
        style={{ animation: 'darkness-black 4s ease-in 2s both' }}
      />
    </div>
  );
};
