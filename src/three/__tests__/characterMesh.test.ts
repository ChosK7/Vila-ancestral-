import { describe, expect, test } from 'bun:test';
import * as THREE from 'three';
import { createCharacterMesh, setupToolForJob } from '../characterMesh';
import type { Villager } from '../../types/game';

function testVillager(overrides: Partial<Villager> = {}): Villager {
  return {
    id: 'test-enki',
    name: 'Enki',
    gender: 'male',
    tunicColor: '#8C5A32',
    hairStyle: 'spiky',
    job: 'farmer',
    morale: 80,
    health: 100,
    maxHealth: 100,
    isFed: true,
    workStart: 6,
    workEnd: 17,
    trait: { name: 'Mãos Calejadas', description: '+25% fazendeiro' },
    ...overrides,
  };
}

/** True if `child` is a descendant of `ancestor` in the scene graph. */
function isDescendantOf(child: THREE.Object3D, ancestor: THREE.Object3D): boolean {
  let node: THREE.Object3D | null = child;
  while (node) {
    if (node === ancestor) return true;
    node = node.parent;
  }
  return false;
}

describe('modelo do aldeão (design da referência em 3D)', () => {
  test('o rig tem todas as partes que a animação usa', () => {
    const rig = createCharacterMesh(testVillager());
    expect(rig.root).toBeDefined();
    expect(rig.head).toBeDefined();
    expect(rig.body).toBeDefined();
    expect(rig.leftLeg).toBeDefined();
    expect(rig.rightLeg).toBeDefined();
    expect(rig.leftArm).toBeDefined();
    expect(rig.rightArm).toBeDefined();
    expect(rig.leftForearm).toBeDefined();
    expect(rig.rightForearm).toBeDefined();
    expect(rig.toolSlot).toBeDefined();
    expect(rig.branchCarry).toBeDefined();
    expect(rig.branchCarry.visible).toBe(false);
    expect(rig.mealBowl).toBeDefined();
    expect(rig.wheatCarry).toBeDefined();
    expect(rig.villagerId).toBe('test-enki');
  });

  test('pivôs e posições que a animação assume não mudaram', () => {
    const rig = createCharacterMesh(testVillager());
    // A animação posiciona a cabeça em torno de y=1.35 e o corpo em 0.85
    expect(rig.head.position.y).toBeCloseTo(1.35, 2);
    expect(rig.body.position.y).toBeCloseTo(0.85, 2);
    // Ombros e quadris são os pivôs de braços e pernas
    expect(rig.leftArm.position.toArray()).toEqual([-0.25, 1.08, 0]);
    expect(rig.rightArm.position.toArray()).toEqual([0.25, 1.08, 0]);
    expect(rig.leftLeg.position.toArray()).toEqual([-0.12, 0.55, 0]);
    expect(rig.rightLeg.position.toArray()).toEqual([0.12, 0.55, 0]);
  });

  test('a túnica é um perfil de roupa (lathe), não um cilindro cônico', () => {
    const rig = createCharacterMesh(testVillager());
    expect(rig.body.geometry.type).toBe('LatheGeometry');
    // A saia abre embaixo (raio do hem maior que o da cintura) e a
    // cintura é mais estreita que o peito: forma de roupa, não de cone.
    const pos = (rig.body.geometry as THREE.BufferGeometry).getAttribute('position');
    let hemRadius = 0;
    let waistRadius = 0;
    let chestRadius = 0;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const r = Math.hypot(pos.getX(i), pos.getZ(i));
      if (y < -0.28) hemRadius = Math.max(hemRadius, r);
      if (Math.abs(y + 0.02) < 0.05) waistRadius = Math.max(waistRadius, r);
      if (y > 0.12 && y < 0.2) chestRadius = Math.max(chestRadius, r);
    }
    expect(hemRadius).toBeGreaterThan(waistRadius);
    expect(chestRadius).toBeGreaterThan(waistRadius);
  });

  test('a cabeça é limpa como a referência: só os dois olhos, sem sobrancelha', () => {
    const rig = createCharacterMesh(testVillager());
    const eyeSpheres: THREE.Mesh[] = [];
    let hasBox = false;
    rig.head.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        if (child.geometry.type === 'SphereGeometry') eyeSpheres.push(child);
        if (child.geometry.type === 'BoxGeometry') hasBox = true;
      }
    });
    // Cabeça (esfera) + 2 olhos (esferas) + contorno (esfera): as
    // esferas pequenas são os olhos; não há caixa (sobrancelha).
    const smallSpheres = eyeSpheres.filter((m) => {
      const s = (m.geometry as THREE.SphereGeometry).parameters.radius;
      return s < 0.1;
    });
    expect(smallSpheres.length).toBe(2);
    expect(hasBox).toBe(false);
  });

  test('braços têm manga e antebraço com dobra no cotovelo', () => {
    const rig = createCharacterMesh(testVillager());
    for (const arm of [rig.leftArm, rig.rightArm]) {
      // Subgrupo do antebraço, com dobra fixa para frente
      const forearm = arm.children.find((c) => c.type === 'Group');
      expect(forearm).toBeDefined();
      expect(forearm!.rotation.x).toBeCloseTo(-0.28, 2);
      // Manga na cor da túnica no braço superior
      const sleeve = arm.children.find(
        (c) => c instanceof THREE.Mesh && c.geometry.type === 'CylinderGeometry'
      );
      expect(sleeve).toBeDefined();
    }
  });

  test('ferramenta e tigela ficam no antebraço direito, na altura da mão', () => {
    const rig = createCharacterMesh(testVillager());
    expect(isDescendantOf(rig.toolSlot, rig.rightArm)).toBe(true);
    expect(isDescendantOf(rig.mealBowl, rig.rightArm)).toBe(true);
    // A ferramenta do fazendeiro (foice) é montada no toolSlot
    expect(rig.toolSlot.children.length).toBeGreaterThan(0);
  });

  test('o cabelo é mínimo e discreto em todos os estilos', () => {
    for (const hairStyle of ['spiky', 'side', 'wavy', 'elder', 'bun', 'bald'] as const) {
      const rig = createCharacterMesh(testVillager({ hairStyle }));
      // Nenhum pedaço de cabelo pode ser maior que a cabeça (raio 0.32)
      let maxHairSize = 0;
      rig.head.traverse((child) => {
        if (child instanceof THREE.Mesh && child.geometry.type === 'ConeGeometry') {
          const p = (child.geometry as THREE.ConeGeometry).parameters;
          maxHairSize = Math.max(maxHairSize, p.height, p.radius * 2);
        }
      });
      expect(maxHairSize).toBeLessThan(0.32);
    }
  });
});


describe('ferramentas dos gestos de trabalho', () => {
  test('cada ofício tem ferramenta própria na mão', () => {
    for (const job of [
      'farmer',
      'lumberjack',
      'quarryman',
      'builder',
      'potter',
      'guard',
      'elder',
    ] as const) {
      const rig = createCharacterMesh(testVillager({ job }));
      expect(rig.toolSlot.children.length).toBeGreaterThan(0);
    }
  });

  test('oleiro molda um pedaço de argila; construtor e pedreiro têm ferramentas distintas', () => {
    const potter = createCharacterMesh(testVillager({ job: 'potter' }));
    let hasClayLump = false;
    potter.toolSlot.traverse((child) => {
      if (child instanceof THREE.Mesh && child.geometry.type === 'SphereGeometry') {
        hasClayLump = true;
      }
    });
    expect(hasClayLump).toBe(true);

    const builder = createCharacterMesh(testVillager({ job: 'builder' }));
    const quarryman = createCharacterMesh(testVillager({ job: 'quarryman' }));
    const countGeometry = (rig: ReturnType<typeof createCharacterMesh>, type: string) => {
      let count = 0;
      rig.toolSlot.traverse((child) => {
        if (child instanceof THREE.Mesh && child.geometry.type === type) count++;
      });
      return count;
    };
    // Martelo: cabeça retangular. Picareta: duas pontas cônicas.
    expect(countGeometry(builder, 'BoxGeometry')).toBeGreaterThan(0);
    expect(countGeometry(quarryman, 'ConeGeometry')).toBeGreaterThanOrEqual(2);
  });

  test('trocar de ofício troca a ferramenta', () => {
    const rig = createCharacterMesh(testVillager({ job: 'farmer' }));
    const before = rig.toolSlot.children[0];
    setupToolForJob(rig.toolSlot, 'lumberjack');
    expect(rig.toolSlot.children.length).toBe(1);
    expect(rig.toolSlot.children[0]).not.toBe(before);
  });

  test('o galho fica na mão direita, junto do toolSlot', () => {
    const rig = createCharacterMesh(testVillager());
    expect(isDescendantOf(rig.branchCarry, rig.rightForearm)).toBe(true);
    expect(isDescendantOf(rig.toolSlot, rig.rightForearm)).toBe(true);
  });
});
