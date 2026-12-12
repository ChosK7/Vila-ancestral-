import { describe, expect, test } from 'bun:test';
import {
  getWorkGesturePose,
  isBranchHeld,
  JOB_WORK_GESTURE,
} from '../workGestures';

describe('gestos reais de trabalho', () => {
  test('cada ofício tem o seu gesto', () => {
    expect(JOB_WORK_GESTURE).toEqual({
      farmer: 'reap',
      lumberjack: 'chop',
      quarryman: 'pickStone',
      potter: 'moldClay',
      builder: 'hammer',
      guard: 'patrol',
      elder: 'study',
      idle: null,
    });
  });

  test('machado: levanta acima da cabeça e desce no impacto', () => {
    // Fase de levantar (0,45 s da batida de 1 s): braços bem altos.
    const raised = getWorkGesturePose('chop', 0.45, 4);
    expect(raised.rightArmPitch).toBeLessThan(-2);
    expect(raised.leftArmPitch).toBeLessThan(-1.8);

    // Impacto (~0,62 s): braços descem à frente e o tronco mergulha.
    const impact = getWorkGesturePose('chop', 0.62, 4);
    expect(impact.rightArmPitch).toBeGreaterThan(-1);
    expect(impact.bodyPitch).toBeGreaterThan(0.3);
    expect(impact.rootDip).toBeLessThan(0);

    // Ritmo: uma machadada por segundo, 4 no ciclo de 4 s.
    expect(getWorkGesturePose('chop', 1.45, 4).rightArmPitch).toBeCloseTo(
      raised.rightArmPitch,
      5
    );
  });

  test('picareta golpeia mais fundo que o machado', () => {
    const axe = getWorkGesturePose('chop', 0.62, 4);
    const pick = getWorkGesturePose('pickStone', 0.62, 4);
    expect(pick.bodyPitch).toBeGreaterThan(axe.bodyPitch);
    expect(pick.rootDip).toBeLessThan(axe.rootDip);
  });

  test('martelo: batidas curtas com a outra mão segurando a peça', () => {
    const raised = getWorkGesturePose('hammer', 0.36, 4); // 0,45 da batida de 0,8 s
    const impact = getWorkGesturePose('hammer', 0.5, 4);
    expect(raised.rightArmPitch).toBeLessThan(impact.rightArmPitch);
    // Mão esquerda fica na peça o tempo todo.
    expect(raised.leftArmPitch).toBeCloseTo(-0.78, 5);
    expect(impact.leftArmPitch).toBeCloseTo(-0.78, 5);
  });

  test('foice: tronco curvado e varredura lateral', () => {
    const left = getWorkGesturePose('reap', 0.5, 4);
    const right = getWorkGesturePose('reap', 1.5, 4);
    expect(left.bodyPitch).toBeGreaterThan(0.4);
    expect(left.headPitch).toBeGreaterThan(0.3);
    // A varredura troca de lado entre meio e um ciclo e meio.
    expect(Math.sign(left.rightArmRoll)).not.toBe(Math.sign(right.rightArmRoll));
    expect(Math.sign(left.bodyYaw)).not.toBe(Math.sign(right.bodyYaw));
  });

  test('argila: as duas mãos pressionam em turnos sobre a peça', () => {
    const a = getWorkGesturePose('moldClay', 0.5, 4);
    const b = getWorkGesturePose('moldClay', 1.5, 4);
    expect(a.bodyPitch).toBeGreaterThan(0.3);
    expect(a.headPitch).toBeGreaterThan(0.35);
    // Quando a direita pressiona, a esquerda alivia — e vice-versa.
    expect(a.rightArmPitch).toBeGreaterThan(a.leftArmPitch);
    expect(b.rightArmPitch).toBeLessThan(b.leftArmPitch);
  });

  test('guarda: postura de patrulha, lança erguida e sem golpe', () => {
    for (const t of [0, 1, 2, 3]) {
      const pose = getWorkGesturePose('patrol', t, 4);
      // Braço da lança nunca sobe para golpear nem mergulha.
      expect(pose.rightArmPitch).toBeGreaterThan(-0.4);
      expect(pose.bodyPitch).toBeLessThan(0.1);
    }
    // A cabeça varre o horizonte.
    const scanA = getWorkGesturePose('patrol', 0.8, 4);
    const scanB = getWorkGesturePose('patrol', 4.5, 4);
    expect(Math.sign(scanA.headYaw)).not.toBe(Math.sign(scanB.headYaw));
  });

  test('pegar galho: agacha alcançando o chão e levanta segurando', () => {
    // Coleta designada de 2 s: um gesto inteiro.
    const crouched = getWorkGesturePose('pickUp', 0.8, 2); // 40% — agachado
    expect(crouched.rootDip).toBeLessThan(-0.3);
    expect(crouched.bodyPitch).toBeGreaterThan(0.6);
    expect(crouched.rightArmPitch).toBeLessThan(-1.1); // mão no chão
    expect(isBranchHeld(0.8, 2)).toBe(false);

    const lifted = getWorkGesturePose('pickUp', 1.8, 2); // 90% — em pé
    expect(lifted.rootDip).toBeCloseTo(0, 5);
    expect(lifted.bodyPitch).toBeCloseTo(0, 5);
    expect(isBranchHeld(1.8, 2)).toBe(true);

    // Coleta autônoma de 4 s: dois gestos, galho na mão no fim de cada um.
    expect(isBranchHeld(1.8, 4)).toBe(true);
    expect(isBranchHeld(2.8, 4)).toBe(false); // agachando de novo
    expect(isBranchHeld(3.8, 4)).toBe(true);
  });
});
