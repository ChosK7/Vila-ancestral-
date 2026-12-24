/**
 * workGestures.ts — poses dos gestos reais de trabalho.
 *
 * O Carlos pediu execução de verdade, não só andar até o local:
 * machado cortando a árvore, gesto de pegar o galho, foice no trigo,
 * picareta na pedra, mãos moldando a argila, martelo na obra e guarda
 * em postura de patrulha. Este módulo é matemática pura (sem Three.js)
 * para a pose de cada gesto poder ser testada sem montar a cena.
 *
 * Convenções do rig (personagem de frente para +Z):
 * - pitch de braço negativo levanta a mão para a frente/cima;
 *   pitch positivo leva a mão para trás.
 * - pitch do corpo/cabeça positivo inclina para a frente/baixo.
 * - rootDip é o deslocamento vertical do corpo (negativo = agachar).
 *
 * Os gestos cabem nos ciclos existentes: trabalho de ofício dura
 * ~4 s (várias batidas/varreduras dentro do ciclo) e a coleta de
 * pilha/arbusto dura 2 s designada ou 4 s autônoma (um gesto de
 * pegar a cada 2 s). O recurso só aparece no fim do ciclo, como antes.
 */

export type WorkGestureKind =
  | 'chop' // lenhador: machado ritmado na árvore
  | 'pickUp' // pegar galho/pilha/arbusto: agachar, alcançar, pegar
  | 'reap' // agricultor: foice varrendo o trigo
  | 'pickStone' // pedreiro: picareta na pedra
  | 'moldClay' // oleiro: amassar/moldar a argila com as mãos
  | 'hammer' // construtor: martelar na obra
  | 'patrol' // guarda: postura de patrulha com lança, sem golpe
  | 'study'; // ancião: ler/escrever na tabuleta

export interface WorkGesturePose {
  /** Inclinação do tronco para a frente (rad). */
  bodyPitch: number;
  /** Giro do tronco (rad) — varredura da foice, olhar da patrulha. */
  bodyYaw: number;
  /** Cabeça para baixo (rad). */
  headPitch: number;
  /** Cabeça para os lados (rad). */
  headYaw: number;
  /** Deslocamento vertical do corpo; negativo = agachar. */
  rootDip: number;
  leftArmPitch: number;
  rightArmPitch: number;
  leftArmRoll: number;
  rightArmRoll: number;
  leftForearmPitch: number;
  rightForearmPitch: number;
  leftLegPitch: number;
  rightLegPitch: number;
}

const NEUTRAL: WorkGesturePose = {
  bodyPitch: 0,
  bodyYaw: 0,
  headPitch: 0,
  headYaw: 0,
  rootDip: 0,
  leftArmPitch: 0,
  rightArmPitch: 0,
  leftArmRoll: 0,
  rightArmRoll: 0,
  leftForearmPitch: -0.28,
  rightForearmPitch: -0.28,
  leftLegPitch: 0,
  rightLegPitch: 0,
};

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

/** Suaviza 0→1 com ease in-out. */
const smooth = (v: number): number => {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
};

/** Interpola entre dois valores com suavização. */
const mix = (from: number, to: number, t: number): number =>
  from + (to - from) * smooth(t);

/**
 * Golpe ritmado (machado, picareta, martelo): levanta a ferramenta
 * acima da cabeça, desce rápido no impacto e recupera. `t` é a fase
 * 0..1 de UMA batida; `power` escala a amplitude.
 */
function strikePose(t: number, power: number): WorkGesturePose {
  // Fases da batida: levantar (0–0,45), impacto (0,45–0,62),
  // segurar/recuperar (0,62–1).
  let raise: number; // 0 = ferramenta embaixo, 1 = acima da cabeça
  if (t < 0.45) raise = smooth(t / 0.45);
  else if (t < 0.62) raise = 1 - smooth((t - 0.45) / 0.17);
  else raise = 0;

  const impact = t >= 0.55 && t < 0.75 ? 1 : 0;

  return {
    ...NEUTRAL,
    // Tronco arqueia para trás ao levantar e mergulha no impacto.
    bodyPitch: mix(0.42 * power, -0.08, raise),
    headPitch: mix(0.3, -0.05, raise),
    rootDip: -0.07 * power * impact - 0.02 * (1 - raise),
    // As duas mãos seguram o cabo: braços sobem juntos até acima da
    // cabeça e descem juntos até a frente do corpo.
    rightArmPitch: mix(-0.8, -2.3 * power, raise),
    leftArmPitch: mix(-0.7, -2.0 * power, raise),
    rightForearmPitch: mix(-0.55, -0.15, raise),
    leftForearmPitch: mix(-0.5, -0.2, raise),
    // Pernas em base escalonada, firmes para o golpe.
    leftLegPitch: -0.18,
    rightLegPitch: 0.22,
  };
}

/**
 * Pose do gesto no instante `elapsed` (segundos desde o início do
 * ciclo). `duration` é a duração total do ciclo (4 s no trabalho de
 * ofício; 2 s/4 s na coleta) e só importa para o gesto de pegar,
 * que se ajusta para caber inteiro no ciclo.
 */
export function getWorkGesturePose(
  kind: WorkGestureKind,
  elapsed: number,
  duration = 4
): WorkGesturePose {
  switch (kind) {
    case 'chop': {
      // Uma machadada por segundo: 4 golpes no ciclo de 4 s.
      return strikePose(elapsed % 1, 1);
    }
    case 'pickStone': {
      // Picareta: golpe mais fundo e pesado que o do machado.
      const pose = strikePose(elapsed % 1, 1.08);
      return { ...pose, bodyPitch: pose.bodyPitch + 0.1, rootDip: pose.rootDip - 0.03 };
    }
    case 'hammer': {
      // Marteladas mais curtas e rápidas (5 no ciclo), mão esquerda
      // segurando a peça na obra.
      const pose = strikePose((elapsed / 0.8) % 1, 0.72);
      return {
        ...pose,
        leftArmPitch: -0.78,
        leftForearmPitch: -0.35,
        bodyPitch: pose.bodyPitch * 0.7 + 0.12,
      };
    }
    case 'reap': {
      // Foice: tronco curvado sobre o trigo, varredura lateral de
      // 2 s (ida e volta), mão esquerda juntando o feixe.
      const sweep = Math.sin((elapsed / 2) * Math.PI * 2);
      return {
        ...NEUTRAL,
        bodyPitch: 0.46,
        bodyYaw: sweep * 0.28,
        headPitch: 0.38,
        rootDip: -0.1,
        rightArmPitch: -0.85 + Math.abs(sweep) * 0.15,
        rightArmRoll: sweep * 0.6,
        rightForearmPitch: -0.45,
        leftArmPitch: -0.95,
        leftArmRoll: -0.2,
        leftForearmPitch: -0.6,
        leftLegPitch: -0.25,
        rightLegPitch: 0.15,
      };
    }
    case 'moldClay': {
      // Amassar/moldar: as duas mãos pressionam a argila em turnos,
      // tronco curvado sobre a peça, ritmo de 2 s.
      const press = Math.sin((elapsed / 2) * Math.PI * 2);
      return {
        ...NEUTRAL,
        bodyPitch: 0.34,
        headPitch: 0.42,
        rootDip: -0.06 - Math.abs(press) * 0.03,
        rightArmPitch: -1.0 + press * 0.22,
        leftArmPitch: -1.0 - press * 0.22,
        rightArmRoll: 0.18,
        leftArmRoll: -0.18,
        rightForearmPitch: -0.7,
        leftForearmPitch: -0.7,
        leftLegPitch: -0.12,
        rightLegPitch: 0.12,
      };
    }
    case 'patrol': {
      // Postura de guarda: lança erguida na mão direita, cabeça
      // varrendo o horizonte devagar. Sem golpe, sem pressa.
      const scan = Math.sin(elapsed * 0.9);
      return {
        ...NEUTRAL,
        bodyPitch: 0.04,
        bodyYaw: scan * 0.14,
        headPitch: 0.02,
        headYaw: scan * 0.55,
        rootDip: Math.sin(elapsed * 1.8) * 0.012,
        rightArmPitch: -0.22,
        rightForearmPitch: -0.35,
        leftArmPitch: -0.1,
        leftForearmPitch: -0.3,
        leftLegPitch: -0.08,
        rightLegPitch: 0.08,
      };
    }
    case 'study': {
      // Ancião: tabuleta na frente, mão escrevendo em gestos curtos.
      return {
        ...NEUTRAL,
        bodyPitch: 0.2,
        headPitch: 0.4,
        rightArmPitch: -0.85 + Math.sin(elapsed * 5) * 0.07,
        rightForearmPitch: -0.8,
        leftArmPitch: -0.8,
        leftForearmPitch: -0.75,
      };
    }
    case 'pickUp': {
      // Pegar o galho: agachar alcançando o chão, fechar a mão no
      // galho e levantar segurando. Um gesto a cada 2 s — na coleta
      // designada (2 s) é um gesto inteiro; na autônoma (4 s), dois.
      const cycles = Math.max(1, Math.round(duration / 2));
      const cycleDuration = duration / cycles;
      const t = clamp01((elapsed % cycleDuration) / cycleDuration);

      // Fases: agachar/alcançar (0–0,35), segurar (0,35–0,5),
      // levantar com o galho (0,5–0,82), ajeitar (0,82–1).
      let crouch: number;
      if (t < 0.35) crouch = smooth(t / 0.35);
      else if (t < 0.5) crouch = 1;
      else if (t < 0.82) crouch = 1 - smooth((t - 0.5) / 0.32);
      else crouch = 0;

      // Depois de pegar, a mão direita segura o galho junto ao corpo.
      const holding = t >= 0.45 ? smooth((t - 0.45) / 0.2) : 0;

      return {
        ...NEUTRAL,
        bodyPitch: crouch * 0.68,
        headPitch: crouch * 0.45,
        rootDip: -0.36 * crouch,
        // Mão direita desce até o galho no chão e volta segurando.
        rightArmPitch: mix(-0.55, -1.2, crouch) + holding * (1 - crouch) * -0.25,
        rightForearmPitch: mix(-0.35, -0.15, crouch),
        // Mão esquerda apoia no joelho enquanto agacha.
        leftArmPitch: mix(-0.25, -0.75, crouch),
        leftForearmPitch: -0.4,
        // Pernas dobradas em base escalonada para agachar.
        leftLegPitch: -0.55 * crouch,
        rightLegPitch: 0.4 * crouch,
      };
    }
  }
}

/**
 * O galho já está na mão? (segunda metade do gesto de pegar). A cena
 * usa isto para mostrar o galho na mão do aldeão ao levantar.
 */
export function isBranchHeld(elapsed: number, duration = 2): boolean {
  const cycles = Math.max(1, Math.round(duration / 2));
  const cycleDuration = duration / cycles;
  const t = clamp01((elapsed % cycleDuration) / cycleDuration);
  return t >= 0.45;
}

/** Gesto de cada ofício no ciclo de trabalho. */
export const JOB_WORK_GESTURE: Record<string, WorkGestureKind | null> = {
  farmer: 'reap',
  lumberjack: 'chop',
  quarryman: 'pickStone',
  potter: 'moldClay',
  builder: 'hammer',
  guard: 'patrol',
  elder: 'study',
  idle: null,
};
