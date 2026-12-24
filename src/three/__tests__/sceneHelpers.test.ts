import { describe, expect, test } from 'bun:test';
import {
  getCollectYield,
  selectAutonomousWoodPile,
} from '../collectables';
import { isFixedSector } from '../facilities';
import { getNightEyeCount, NIGHT_EYE_MAX } from '../sceneLighting';
import {
  getFacingRotation,
  lerpFacingRotation,
} from '../villagerAgents';

describe('setores naturais fixos', () => {
  test('bosque, pedreira e argila não podem ser movidos', () => {
    expect(isFixedSector('wood')).toBe(true);
    expect(isFixedSector('stone')).toBe(true);
    expect(isFixedSector('clay')).toBe(true);
  });

  test('construções do jogador podem ser movidas', () => {
    expect(isFixedSector('wheat')).toBe(false);
    expect(isFixedSector('campfire')).toBe(false);
    expect(isFixedSector('buildersite')).toBe(false);
    expect(isFixedSector('shelter_1')).toBe(false);
  });
});

describe('olhos na escuridão', () => {
  test('de dia não há olhos', () => {
    expect(getNightEyeCount(6)).toBe(0);
    expect(getNightEyeCount(12)).toBe(0);
    expect(getNightEyeCount(18.99)).toBe(0);
  });

  test('a partir das 19:00, um par novo a cada 30 minutos de jogo', () => {
    expect(getNightEyeCount(19)).toBe(1);
    expect(getNightEyeCount(19.5)).toBe(2);
    expect(getNightEyeCount(20)).toBe(3);
    expect(getNightEyeCount(20.5)).toBe(4);
    expect(getNightEyeCount(21)).toBe(5);
    expect(getNightEyeCount(21.5)).toBe(6);
    expect(getNightEyeCount(22)).toBe(7);
    expect(getNightEyeCount(22.5)).toBe(8);
  });

  test('no auge da noite, o máximo de pares', () => {
    expect(getNightEyeCount(23)).toBe(NIGHT_EYE_MAX);
    expect(getNightEyeCount(2)).toBe(NIGHT_EYE_MAX);
    expect(getNightEyeCount(5.99)).toBe(NIGHT_EYE_MAX);
  });

  test('ao amanhecer, os olhos somem', () => {
    expect(getNightEyeCount(6)).toBe(0);
  });
});

describe('rendimento da coleta', () => {
  test('a designada rende o total (pilha +2, arbusto +1)', () => {
    expect(getCollectYield('woodPile', false)).toBe(2);
    expect(getCollectYield('shrub', false)).toBe(1);
  });

  test('a autônoma rende sempre +1, menos que a designada', () => {
    expect(getCollectYield('woodPile', true)).toBe(1);
    expect(getCollectYield('shrub', true)).toBe(1);
  });
});

describe('alvo da coleta autônoma', () => {
  const collectables = [
    { id: 'shrub-1', kind: 'shrub' as const, x: 0.5, z: 0 },
    { id: 'wood-1', kind: 'woodPile' as const, x: 5, z: 0 },
    { id: 'wood-2', kind: 'woodPile' as const, x: -3, z: 0 },
  ];

  test('arbusto nunca é alvo autônomo, mesmo sendo o mais perto', () => {
    expect(selectAutonomousWoodPile(collectables, { x: 0, z: 0 })?.id).toBe(
      'wood-2'
    );
  });

  test('pilha já designada ou na fila fica fora da seleção', () => {
    expect(
      selectAutonomousWoodPile(collectables, { x: 0, z: 0 }, new Set(['wood-2']))
        ?.id
    ).toBe('wood-1');
  });

  test('sem pilha livre, não há alvo autônomo', () => {
    expect(
      selectAutonomousWoodPile(
        collectables,
        { x: 0, z: 0 },
        new Set(['wood-1', 'wood-2'])
      )
    ).toBe(null);
    expect(
      selectAutonomousWoodPile(
        [{ id: 'shrub-1', kind: 'shrub' as const, x: 0, z: 0 }],
        { x: 0, z: 0 }
      )
    ).toBe(null);
  });
});

describe('orientação do aldeão (frente = +Z)', () => {
  const origin = { x: 0, z: 0 };

  test('encarar +Z é yaw 0; +X é +90°; -Z é 180°; -X é -90°', () => {
    expect(getFacingRotation(origin, { x: 0, z: 1 })).toBeCloseTo(0, 10);
    expect(getFacingRotation(origin, { x: 1, z: 0 })).toBeCloseTo(Math.PI / 2, 10);
    expect(Math.abs(getFacingRotation(origin, { x: 0, z: -1 }))).toBeCloseTo(Math.PI, 10);
    expect(getFacingRotation(origin, { x: -1, z: 0 })).toBeCloseTo(-Math.PI / 2, 10);
  });

  test('sentado no anel da fogueira, o yaw aponta para o fogo', () => {
    const campfire = { x: 0, z: -0.8 };
    // Lado leste do anel: fogo a oeste -> yaw -90° (frente -X).
    expect(getFacingRotation({ x: 2.1, z: -0.8 }, campfire)).toBeCloseTo(-Math.PI / 2, 10);
    // Lado oeste do anel: fogo a leste -> yaw +90° (frente +X).
    expect(getFacingRotation({ x: -2.1, z: -0.8 }, campfire)).toBeCloseTo(Math.PI / 2, 10);
    // Lado sul do anel: fogo ao norte (-Z) -> yaw 180°.
    expect(Math.abs(getFacingRotation({ x: 0, z: 1.3 }, campfire))).toBeCloseTo(Math.PI, 10);
  });

  test('interpola pelo menor arco, sem girar quase uma volta inteira', () => {
    // De 171° para -171° o caminho curto passa por 180°, não por 0°.
    const mid = lerpFacingRotation(3.0, -3.0, 0.5);
    expect(Math.abs(mid)).toBeCloseTo(Math.PI, 10);
    // Longe da virada, é a interpolação comum.
    expect(lerpFacingRotation(0, Math.PI / 2, 0.5)).toBeCloseTo(Math.PI / 4, 10);
  });
});
