import { describe, expect, test } from 'bun:test';
import {
  campfireFlicker,
  getDarknessFactor,
  getFireflyFactor,
  getFogDensity,
  getNightEyeOpenness,
  getSeasonTint,
  getStarsOpacity,
  SEASON_TINTS,
  SMOKE_COUNT,
  SPARK_COUNT,
  FIREFLY_COUNT,
} from '../atmosphere';

describe('fator de escuridão', () => {
  test('dia pleno é 0 e noite fechada é 1', () => {
    expect(getDarknessFactor(12)).toBe(0);
    expect(getDarknessFactor(15)).toBe(0); // início do dia 1, à tarde
    expect(getDarknessFactor(23)).toBe(1);
    expect(getDarknessFactor(2)).toBe(1);
  });

  test('entardecer e amanhecer são rampas suaves, sem degrau', () => {
    expect(getDarknessFactor(17.5)).toBe(0);
    const dusk = getDarknessFactor(19);
    expect(dusk).toBeGreaterThan(0.2);
    expect(dusk).toBeLessThan(0.8);
    expect(getDarknessFactor(20.5)).toBe(1);
    const dawn = getDarknessFactor(5.75);
    expect(dawn).toBeGreaterThan(0.2);
    expect(dawn).toBeLessThan(0.8);
    expect(getDarknessFactor(7)).toBe(0);
  });

  test('sempre dentro de 0..1 e monotônico no entardecer', () => {
    let prev = 0;
    for (let h = 17.5; h <= 20.5; h += 0.25) {
      const d = getDarknessFactor(h);
      expect(d).toBeGreaterThanOrEqual(prev);
      expect(d).toBeLessThanOrEqual(1);
      prev = d;
    }
    for (let h = 0; h < 24; h += 0.5) {
      const d = getDarknessFactor(h);
      expect(d).toBeGreaterThanOrEqual(0);
      expect(d).toBeLessThanOrEqual(1);
    }
  });
});

describe('névoa e estrelas leem da escuridão', () => {
  test('névoa fecha as bordas à noite e abre de dia', () => {
    expect(getFogDensity(12)).toBeCloseTo(0.021, 5);
    expect(getFogDensity(23)).toBeCloseTo(0.032, 5);
    expect(getFogDensity(19)).toBeGreaterThan(getFogDensity(12));
    expect(getFogDensity(19)).toBeLessThan(getFogDensity(23));
  });

  test('estrelas só com a escuridão fechada', () => {
    expect(getStarsOpacity(12)).toBe(0);
    expect(getStarsOpacity(18.5)).toBe(0);
    expect(getStarsOpacity(23)).toBeCloseTo(0.92, 5);
    const rising = getStarsOpacity(19.5);
    expect(rising).toBeGreaterThan(0);
    expect(rising).toBeLessThan(0.92);
  });
});

describe('vaga-lumes', () => {
  test('só do entardecer ao amanhecer', () => {
    expect(getFireflyFactor(12)).toBe(0);
    expect(getFireflyFactor(15)).toBe(0);
    expect(getFireflyFactor(18)).toBe(0);
    expect(getFireflyFactor(20)).toBe(1);
    expect(getFireflyFactor(3)).toBe(1);
    expect(getFireflyFactor(6.5)).toBe(0);
    const dusk = getFireflyFactor(18.75);
    expect(dusk).toBeGreaterThan(0);
    expect(dusk).toBeLessThan(1);
  });
});

describe('tremulação da fogueira', () => {
  test('limitada a [-1, 1] e respirando, sem estrobo', () => {
    let maxJump = 0;
    let prev = campfireFlicker(0);
    for (let t = 0; t <= 60; t += 1 / 60) {
      const v = campfireFlicker(t);
      expect(Math.abs(v)).toBeLessThanOrEqual(1);
      maxJump = Math.max(maxJump, Math.abs(v - prev));
      prev = v;
    }
    // Entre frames a 60 fps a luz anda pouquíssimo: respira, não pisca.
    expect(maxJump).toBeLessThan(0.05);
  });
});

describe('piscada dos olhos na escuridão', () => {
  test('abertura dentro de 0..1, quase sempre aberta, pisca às vezes', () => {
    for (let index = 0; index < 8; index++) {
      let sawBlink = false;
      let openSamples = 0;
      const samples = 60 * 12;
      for (let s = 0; s < samples; s++) {
        const openness = getNightEyeOpenness(s / 60, index);
        expect(openness).toBeGreaterThanOrEqual(0);
        expect(openness).toBeLessThanOrEqual(1);
        if (openness < 0.3) sawBlink = true;
        if (openness > 0.95) openSamples++;
      }
      expect(sawBlink).toBe(true);
      expect(openSamples / samples).toBeGreaterThan(0.9);
    }
  });

  test('pares não piscam em sincronia', () => {
    let allClosedAtOnce = false;
    for (let s = 0; s < 60 * 12; s++) {
      const t = s / 60;
      const closed = [0, 1, 2, 3].filter(
        (i) => getNightEyeOpenness(t, i) < 0.3
      ).length;
      if (closed === 4) allClosedAtOnce = true;
    }
    expect(allClosedAtOnce).toBe(false);
  });
});

describe('tinta sazonal', () => {
  test('quatro estações definidas, força discreta', () => {
    expect(SEASON_TINTS).toHaveLength(4);
    for (const tint of SEASON_TINTS) {
      expect(tint.strength).toBeGreaterThan(0);
      expect(tint.strength).toBeLessThanOrEqual(0.2);
    }
  });

  test('inverno é mais frio (azul) que o outono (quente)', () => {
    const blueMinusRed = (hex: number) =>
      (hex & 0xff) - ((hex >> 16) & 0xff);
    expect(blueMinusRed(getSeasonTint(3).color)).toBeGreaterThan(
      blueMinusRed(getSeasonTint(2).color)
    );
  });

  test('índice fora do intervalo gira sem quebrar', () => {
    expect(getSeasonTint(4)).toBe(SEASON_TINTS[0]);
    expect(getSeasonTint(-1)).toBe(SEASON_TINTS[3]);
  });
});

describe('tetos de partículas (performance no celular)', () => {
  test('contagens baixas e fixas', () => {
    expect(SPARK_COUNT).toBeLessThanOrEqual(48);
    expect(SMOKE_COUNT).toBeLessThanOrEqual(16);
    expect(FIREFLY_COUNT).toBeLessThanOrEqual(40);
  });
});
