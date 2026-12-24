import * as THREE from 'three';
import { getTerrainHeight } from './environmentMeshes';
import { getNightEyeOpenness } from './atmosphere';

export type TimeOfDay = 'day' | 'sunset' | 'night' | 'dawn';

export interface LightingPreset {
  skyColor: THREE.Color;
  fogColor: THREE.Color;
  ambientColor: THREE.Color;
  ambientIntensity: number;
  sunColor: THREE.Color;
  sunIntensity: number;
  sunPos: THREE.Vector3;
  groundColor: THREE.Color;
  campfireLightIntensity: number;
  moonOpacity: number;
}

export const LIGHTING_PRESETS: Record<TimeOfDay, LightingPreset> = {
  // A densidade da névoa e a força da sombra direcional não moram
  // nos presets: são contínuas com o fator de escuridão
  // (atmosphere.ts), para o entardecer fechar sem degrau. A tinta
  // sazonal também entra por cima destes alvos, discreta.
  day: {
    // Céu azul empoeirado das referências (não azul claro frio)
    skyColor: new THREE.Color(0x9fb4bd),
    fogColor: new THREE.Color(0x9fb4bd),
    ambientColor: new THREE.Color(0xfef3c7),
    ambientIntensity: 0.95,
    sunColor: new THREE.Color(0xffedd5),
    sunIntensity: 1.65,
    sunPos: new THREE.Vector3(15, 25, 15),
    groundColor: new THREE.Color(0xd9c49a),
    campfireLightIntensity: 1.2,
    moonOpacity: 0.0,
  },
  sunset: {
    // Pôr do sol suave: o terracota saturado lavava a cena inteira de
    // laranja (névoa + céu + sol todos laranja) e apagava as cores
    // distintas da paleta — no vídeo do Carlos, às 17:48, tudo virou
    // um banho laranja monocromático, nada parecido com as referências,
    // que mantêm céu claro e cores distintas mesmo na luz quente.
    // Agora o céu é pêssego pálido, a névoa é creme claro e menos
    // densa, e o sol é dourado suave: o calor do entardecer fica, mas
    // o trigo, a sálvia, as túnicas e o céu continuam distinguíveis.
    skyColor: new THREE.Color(0xe9c9a0),
    fogColor: new THREE.Color(0xe8d3b8),
    ambientColor: new THREE.Color(0xf5e0b8),
    ambientIntensity: 0.7,
    sunColor: new THREE.Color(0xe8b878),
    sunIntensity: 1.15,
    sunPos: new THREE.Vector3(26, 11, -12),
    groundColor: new THREE.Color(0xd9c49a),
    campfireLightIntensity: 2.2,
    moonOpacity: 0.35,
  },
  night: {
    // Noite em breu marrom (umbra), não azulada: mantém o terror e a
    // vila legível, com luar quente pálido. Os olhos vermelhos e a
    // fogueira continuam sendo o foco no escuro.
    skyColor: new THREE.Color(0x26211b),
    fogColor: new THREE.Color(0x2e2822),
    ambientColor: new THREE.Color(0x3a332a),
    ambientIntensity: 0.7,
    sunColor: new THREE.Color(0xd8c9a3), // luar quente pálido
    sunIntensity: 0.85,
    sunPos: new THREE.Vector3(-18, 26, -18),
    groundColor: new THREE.Color(0x6b5d4c),
    campfireLightIntensity: 3.8, // fogueira brilhando intensamente no escuro!
    moonOpacity: 1.0,
  },
  dawn: {
    // Amanhecer rosa empoeirado (o roxo vivo virou rosa de terra)
    skyColor: new THREE.Color(0xd9a08a),
    fogColor: new THREE.Color(0xe8d3c0),
    ambientColor: new THREE.Color(0xfef3c7),
    ambientIntensity: 0.72,
    sunColor: new THREE.Color(0xf2c078),
    sunIntensity: 1.25,
    sunPos: new THREE.Vector3(-22, 12, 16),
    groundColor: new THREE.Color(0xcbb88b),
    campfireLightIntensity: 1.6,
    moonOpacity: 0.15,
  },
};


/**
 * Olhos na escuridão (Fase 4): a partir das 19:00, quando escurece de
 * fato, pares de olhos vermelhos aparecem na mata ao redor da vila e
 * vão se intensificando — um par novo a cada 30 minutos de jogo — até
 * 8 pares no auge da noite. De dia, somem. É o breu observando.
 */
export const NIGHT_EYE_MAX = 8;
export function getNightEyeCount(gameHour: number): number {
  const h = ((gameHour % 24) + 24) % 24;
  if (h >= 6 && h < 19) return 0;
  if (h >= 19) return Math.min(NIGHT_EYE_MAX, 1 + Math.floor((h - 19) * 2));
  return NIGHT_EYE_MAX; // 00:00–06:00, auge da noite
}

/** Posições fixas dos pares de olhos, na borda da mata ao redor da vila. */
export const NIGHT_EYE_POSITIONS: { x: number; z: number }[] = [
  { x: 11.5, z: -6.5 },
  { x: -11, z: -7 },
  { x: -12, z: 3 },
  { x: 10, z: 8 },
  { x: -7, z: 11 },
  { x: 4, z: -12.5 },
  { x: 12.5, z: 0.5 },
  { x: -3, z: -12.8 },
];


export interface NightEyePair {
  group: THREE.Group;
  material: THREE.SpriteMaterial;
  sprite: THREE.Sprite;
}

/**
 * Textura do PAR de olhos vermelhos (dois núcleos quentes com vão
 * escuro entre eles) para os olhos da noite. Um sprite só por par:
 * com dois sprites deslocados no eixo X do mundo, a separação
 * projetada colapsava conforme o ângulo da câmera e o par virava
 * um borrão vermelho único. Na textura, o par lê como par de
 * qualquer ângulo, com espaçamento e tamanho sempre iguais.
 */
let nightEyePairTexture: THREE.Texture | null = null;
const getNightEyePairTexture = (): THREE.Texture => {
  if (nightEyePairTexture) return nightEyePairTexture;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    for (const cx of [34, 94]) {
      const gradient = ctx.createRadialGradient(cx, 32, 1, cx, 32, 17);
      gradient.addColorStop(0, 'rgba(255,235,220,1)');
      gradient.addColorStop(0.3, 'rgba(255,90,70,0.95)');
      gradient.addColorStop(0.65, 'rgba(220,40,30,0.45)');
      gradient.addColorStop(1, 'rgba(200,20,20,0)');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 128, 64);
    }
  }
  nightEyePairTexture = new THREE.CanvasTexture(canvas);
  return nightEyePairTexture;
};

export function createNightEyes(scene: THREE.Scene): NightEyePair[] {
  const eyeTexture = getNightEyePairTexture();
  return NIGHT_EYE_POSITIONS.map((p, i) => {
    const pair = new THREE.Group();
    const y = getTerrainHeight(p.x, p.z) + 1.5;
    pair.position.set(p.x, y, p.z);
    pair.visible = false;
    const material = new THREE.SpriteMaterial({
      map: eyeTexture,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      // Sem névoa: a névoa noturna lavava o par até virar borrão.
      // A oclusão por árvores continua (depthTest ligado).
      fog: false,
    });
    const sprite = new THREE.Sprite(material);
    sprite.scale.set(1.15, 0.55, 1);
    sprite.raycast = () => {};
    pair.add(sprite);
    pair.name = `night-eyes-${i}`;
    scene.add(pair);
    return { group: pair, material, sprite };
  });
}

export function updateNightEyes(
  nightEyes: NightEyePair[],
  time: number,
  gameHour: number
): void {
  const eyeCount = getNightEyeCount(gameHour);
  nightEyes.forEach((pair, i) => {
    const visible = i < eyeCount;
    pair.group.visible = visible;
    if (visible) {
      pair.material.opacity = 0.72 + 0.28 * Math.sin(time * 1.4 + i * 1.7);
      const openness = getNightEyeOpenness(time, i);
      pair.sprite.scale.y = 0.55 * openness;
    }
  });
}
