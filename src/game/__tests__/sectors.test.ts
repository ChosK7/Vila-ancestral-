import { describe, expect, test } from 'bun:test';
import { INITIAL_STATE } from '../../data/initialData';
import { checkSectorDiscovery, CLAY_DISCOVERY_ERA, QUARRY_DISCOVERY_LEVEL } from '../SectorSystem';
import { WOOD_PILE_POSITIONS } from '../../three/collectables';
import { DEFAULT_FACILITY_CONFIGS } from '../../three/facilities';
import { getTerrainHeight } from '../../three/environmentMeshes';

describe('descoberta de setores', () => {
  test('a pedreira aparece no nível 2 e desbloqueia o pedreiro', () => {
    expect(QUARRY_DISCOVERY_LEVEL).toBe(2);
    const before = checkSectorDiscovery({
      villageLevel: 1,
      currentEra: 1,
      unlockedJobs: ['farmer', 'lumberjack'],
    });
    expect(before.quarryDiscovered).toBe(false);
    expect(before.newlyDiscovered).toEqual([]);

    const atLevel2 = checkSectorDiscovery({
      villageLevel: 2,
      currentEra: 1,
      unlockedJobs: ['farmer', 'lumberjack'],
    });
    expect(atLevel2.quarryDiscovered).toBe(true);
    expect(atLevel2.newlyDiscovered).toEqual(['quarry']);
    expect(atLevel2.unlockJobs).toEqual(['quarryman']);
  });

  test('a argila aparece na era 3 e não desbloqueia nada sozinha', () => {
    expect(CLAY_DISCOVERY_ERA).toBe(3);
    const before = checkSectorDiscovery({
      villageLevel: 3,
      currentEra: 2,
      quarryDiscovered: true,
      unlockedJobs: ['farmer', 'lumberjack', 'quarryman'],
    });
    expect(before.clayDiscovered).toBe(false);
    const atEra3 = checkSectorDiscovery({
      villageLevel: 3,
      currentEra: 3,
      quarryDiscovered: true,
      unlockedJobs: ['farmer', 'lumberjack', 'quarryman'],
    });
    expect(atEra3.clayDiscovered).toBe(true);
    expect(atEra3.newlyDiscovered).toEqual(['clay']);
    expect(atEra3.unlockJobs).toEqual([]);
  });

  test('nada é redescoberto depois de descoberto', () => {
    const again = checkSectorDiscovery({
      villageLevel: 4,
      currentEra: 4,
      quarryDiscovered: true,
      clayDiscovered: true,
      unlockedJobs: ['farmer', 'lumberjack', 'quarryman'],
    });
    expect(again.newlyDiscovered).toEqual([]);
    expect(again.unlockJobs).toEqual([]);
  });

  test('o estado inicial começa sem pedreira e sem argila, e sem pedreiro', () => {
    expect(INITIAL_STATE.quarryDiscovered).toBe(false);
    expect(INITIAL_STATE.clayDiscovered).toBe(false);
    expect(INITIAL_STATE.unlockedJobs).not.toContain('quarryman');
    expect(INITIAL_STATE.unlockedJobs).toEqual(['farmer', 'lumberjack']);
  });

  test('o estado inicial não tem nenhum posto de trabalho construído', () => {
    // Canteiro, mesa do ancião e postos de guarda só aparecem quando o
    // ofício desbloqueia — no início não há nenhuma construção.
    expect(INITIAL_STATE.unlockedJobs).not.toContain('builder');
    expect(INITIAL_STATE.unlockedJobs).not.toContain('elder');
    expect(INITIAL_STATE.unlockedJobs).not.toContain('guard');
  });
});

describe('pilhas de madeira caída', () => {
  test('existem 6 pilhas, o bastante para a fogueira (6 madeiras)', () => {
    expect(WOOD_PILE_POSITIONS).toHaveLength(6);
  });

  test('todas as pilhas ficam em terreno baixo e alcançável', () => {
    // As posições antigas em relevo alto (0,55–0,61) ficavam acima do
    // limiar de chegada e expiravam como inalcançáveis.
    for (const pile of WOOD_PILE_POSITIONS) {
      expect(Math.abs(getTerrainHeight(pile.x, pile.z))).toBeLessThanOrEqual(0.25);
    }
  });

  test('nenhuma pilha fica sobre uma instalação', () => {
    for (const pile of WOOD_PILE_POSITIONS) {
      for (const [id, cfg] of Object.entries(DEFAULT_FACILITY_CONFIGS)) {
        const dist = Math.hypot(pile.x - cfg.defaultX, pile.z - cfg.defaultZ);
        expect(dist).toBeGreaterThan(cfg.radius + 0.8);
      }
    }
  });
});
