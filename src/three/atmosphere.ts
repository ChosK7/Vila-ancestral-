import * as THREE from 'three';
import { EARTH } from './style';

/**
 * Pacote "visual e atmosfera" (pilar 1 da referência Age of Spirits,
 * decisão de Carlos em 2026-12-19): a escuridão viva contra a luz da
 * fogueira. Só clima visual/sonoro — nenhuma regra de jogo muda aqui.
 *
 * Performance no celular é requisito: tetos baixos de partículas
 * (fagulhas, fumaça, vaga-lumes, poeira), arrays pré-alocados e nenhuma
 * alocação por frame nos updates. Os helpers puros (escuridão, névoa,
 * poeira, sombra, tremulação, tinta sazonal) são testáveis sem WebGL.
 */

// ---------------------------------------------------------------------------
// Helpers puros de clima
// ---------------------------------------------------------------------------

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

/** Smoothstep clássico: 0 antes de `a`, 1 depois de `b`, curva suave no meio. */
export function smoothstep(a: number, b: number, x: number): number {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

const normalizeHour = (hour: number): number => ((hour % 24) + 24) % 24;

/**
 * Fator de escuridão 0..1 a partir da hora do jogo: 0 no dia pleno,
 * sobe no entardecer (17:30→20:30, acompanhando os olhos vermelhos
 * que surgem às 19:00), 1 na noite fechada e desce no amanhecer
 * (04:30→07:00). É o relógio único do clima: névoa, poeira do dia,
 * fagulhas e vaga-lumes leem daqui, então tudo escurece junto.
 */
export function getDarknessFactor(hour: number): number {
  const h = normalizeHour(hour);
  if (h >= 7 && h < 17.5) return 0;
  if (h >= 17.5) return smoothstep(17.5, 20.5, h);
  if (h < 4.5) return 1;
  return 1 - smoothstep(4.5, 7, h);
}

/**
 * Vaga-lumes: aparecem um pouco antes da escuridão fechar (desde as
 * 18:00), ficam a noite toda e somem com a primeira luz (05:00→06:30).
 */
export function getFireflyFactor(hour: number): number {
  const h = normalizeHour(hour);
  if (h >= 6.5 && h < 18) return 0;
  if (h >= 18) return smoothstep(18, 19.5, h);
  if (h < 5) return 1;
  return 1 - smoothstep(5, 6.5, h);
}

/**
 * Densidade da névoa exponencial: de dia a clareira respira (0,021);
 * à noite a névoa fecha as bordas da mata (0,032) e o raio seguro
 * passa a ser o da fogueira. Contínua com a escuridão, sem degrau
 * quando o preset de luz troca.
 */
export function getFogDensity(hour: number): number {
  return 0.021 + 0.011 * getDarknessFactor(hour);
}

/**
 * Poeira/pólen na luz do dia: o contraponto diurno dos vaga-lumes.
 * A câmera isométrica olha de cima (phi máximo de ~69° a partir da
 * vertical, FOV de 45°: o raio superior da tela mal passa de +1,7°
 * acima do horizonte, e a mata da borda tapa esse filete), então o
 * céu — e qualquer cúpula de estrelas — fica fora do enquadramento
 * em posição normal. O esforço vai para partículas dentro da
 * clareira, visíveis de dia e sumindo com a escuridão.
 */
export function getDustMoteFactor(hour: number): number {
  return 1 - getDarknessFactor(hour);
}

/**
 * Força da sombra da luz direcional (sol/lua). De dia ela é plena e
 * legível; à noite cai para 0,2 — quem manda na luz é a fogueira,
 * e as sombras longas e retas da lua (árvores da borda projetando
 * faixas pela clareira) viram só um véu. A fogueira não projeta
 * sombra de verdade: PointLight com sombra é cubemap de 6 passes,
 * caro demais para o celular; o halo e a luz pontual fazem o papel
 * difuso. A transição acompanha a escuridão, sem degrau.
 */
export function getDirectionalShadowIntensity(hour: number): number {
  return 1 - 0.8 * getDarknessFactor(hour);
}

/**
 * Tremulação da fogueira em [-1, 1]: soma de senos lentos e
 * dessincronizados — a luz respira como fogo de verdade, sem o
 * estrobo das frequências altas. A amplitude quem aplica é a cena
 * (proporcional à intensidade base de cada horário).
 */
export function campfireFlicker(time: number): number {
  return (
    0.6 * Math.sin(time * 2.0) +
    0.28 * Math.sin(time * 3.4 + 1.3) +
    0.12 * Math.sin(time * 6.5 + 4.1)
  );
}

/**
 * Piscada dos olhos na escuridão: abertura 0..1 do par `index`.
 * Cada par pisca no seu ritmo (período ~4–6 s, fase própria) e a
 * pálpebra desce e sobe numa janela curta e suave — o breu pisca
 * fora de sincronia, como bicho de verdade. O comportamento dos
 * olhos (quantos, desde que hora) não muda; isto é só o refinamento.
 */
export function getNightEyeOpenness(time: number, index: number): number {
  const period = 4.2 + (index % 4) * 0.7;
  const phase = ((time / period + index * 0.37) % 1 + 1) % 1;
  const blinkWidth = 0.035;
  if (phase >= blinkWidth) return 1;
  return 0.12 + 0.88 * Math.abs(Math.cos((Math.PI * phase) / blinkWidth));
}

export interface SeasonTint {
  /** Cor para onde céu/névoa/ambiente puxam de leve. */
  color: number;
  /** Força da puxada (0..1); discreta, sem virar filtro. */
  strength: number;
}

/**
 * Tinta sazonal discreta, indexada por `seasonIndex`
 * (0 Primavera, 1 Verão, 2 Outono, 3 Inverno): primavera mais viva,
 * verão quente e quase neutro, outono terroso, inverno pálido e
 * frio. A cena enfraquece a tinta à noite — a escuridão manda.
 */
export const SEASON_TINTS: SeasonTint[] = [
  { color: 0x9db38a, strength: 0.1 }, // Primavera: sálvia vivo
  { color: EARTH.sand, strength: 0.06 }, // Verão: areia quente, quase neutro
  { color: 0xc98a4b, strength: 0.14 }, // Outono: ocre/terracota
  { color: 0xa8bcc4, strength: 0.16 }, // Inverno: azul empoeirado pálido
];

export function getSeasonTint(seasonIndex: number): SeasonTint {
  const i = ((Math.floor(seasonIndex) % 4) + 4) % 4;
  return SEASON_TINTS[i];
}

// ---------------------------------------------------------------------------
// Texturas suaves compartilhadas (brilho, partículas e fumaça)
// ---------------------------------------------------------------------------

let softTexture: THREE.Texture | null = null;
function getSoftGlowTexture(): THREE.Texture | null {
  if (softTexture) return softTexture;
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Falloff longo: o alfa já é quase zero bem antes da borda do
    // sprite, para nenhum corte (chão, oclusão) desenhar linha dura.
    const gradient = ctx.createRadialGradient(32, 32, 1, 32, 32, 31);
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(0.35, 'rgba(255,255,255,0.42)');
    gradient.addColorStop(0.65, 'rgba(255,255,255,0.14)');
    gradient.addColorStop(0.85, 'rgba(255,255,255,0.03)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 64, 64);
  }
  softTexture = new THREE.CanvasTexture(canvas);
  return softTexture;
}

let smokeTexture: THREE.Texture | null = null;
/**
 * Puff de fumaça irregular: vários gradientes deslocados somados,
 * para a silhueta não ser um círculo perfeito de brilho. As bordas
 * continuam suaves (alfa zero antes da borda do canvas).
 */
function getSmokeTexture(): THREE.Texture | null {
  if (smokeTexture) return smokeTexture;
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const blobs: [number, number, number, number][] = [
      // x, y, raio, alfa
      [64, 68, 42, 0.55],
      [44, 58, 30, 0.45],
      [86, 56, 32, 0.45],
      [58, 42, 28, 0.4],
      [78, 84, 30, 0.38],
      [40, 82, 24, 0.35],
    ];
    for (const [x, y, r, a] of blobs) {
      const gradient = ctx.createRadialGradient(x, y, 1, x, y, r);
      gradient.addColorStop(0, `rgba(255,255,255,${a})`);
      gradient.addColorStop(0.6, `rgba(255,255,255,${a * 0.45})`);
      gradient.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 128, 128);
    }
  }
  smokeTexture = new THREE.CanvasTexture(canvas);
  return smokeTexture;
}

const noRaycast = () => {};

// ---------------------------------------------------------------------------
// Fogueira: fagulhas, fumaça e brilho (filhos do grupo da fogueira,
// então acompanham a fogueira se ela for movida e somem com ela
// enquanto não está acesa)
// ---------------------------------------------------------------------------

export const SPARK_COUNT = 40;
export const SMOKE_COUNT = 12;

/**
 * Geometria do halo da fogueira: elipse larga e baixa, com a base
 * acima do chão mesmo no pico da respiração (scale +7%). O sprite
 * antigo era um círculo de 3,2 centrado a 0,45 de altura: a metade
 * de baixo atravessava o terreno e a interseção do billboard com o
 * chão desenhava uma linha reta dura cortando o brilho. Tangente
 * ao chão + falloff longo da textura = borda invisível em qualquer
 * ângulo.
 */
export const CAMPFIRE_GLOW = { centerY: 0.85, width: 3.3, height: 1.5 };

/**
 * Opacidade da fumaça ao longo da vida. De dia o pico é 0,24;
 * à noite 0,20 — presença de verdade contra o escuro (antes o pico
 * noturno era 0,067 com cor escura, ou seja, invisível), sem virar
 * nuvem cinza de desenho animado. Quem separa a fumaça do breu à
 * noite é a cor quente de baixo, iluminada pelo fogo.
 */
export function getSmokeOpacity(life01: number, darkness: number): number {
  const peak = 0.24 - 0.04 * clamp01(darkness);
  return Math.sin(Math.PI * clamp01(life01)) * peak;
}

export interface CampfireFx {
  group: THREE.Group;
  update: (delta: number, time: number, darkness: number) => void;
}

export function createCampfireFx(): CampfireFx {
  const group = new THREE.Group();
  group.name = 'campfire-fx';

  // --- Fagulhas: pontos aditivos que nascem na chama, sobem
  // flutuando e apagam (a cor escurece rumo ao vermelho-terroso;
  // em blending aditivo, escurecer é sumir).
  const sparkPositions = new Float32Array(SPARK_COUNT * 3);
  const sparkColors = new Float32Array(SPARK_COUNT * 3);
  const sparkLife = new Float32Array(SPARK_COUNT);
  const sparkMaxLife = new Float32Array(SPARK_COUNT);
  const sparkVel = new Float32Array(SPARK_COUNT * 3);

  const respawnSpark = (i: number, randomAge: boolean) => {
    const angle = Math.random() * Math.PI * 2;
    const radius = Math.random() * 0.14;
    sparkPositions[i * 3] = Math.cos(angle) * radius;
    sparkPositions[i * 3 + 1] = 0.35 + Math.random() * 0.15;
    sparkPositions[i * 3 + 2] = Math.sin(angle) * radius;
    sparkVel[i * 3] = (Math.random() - 0.5) * 0.22 + 0.05; // brisa leve
    sparkVel[i * 3 + 1] = 0.55 + Math.random() * 0.5;
    sparkVel[i * 3 + 2] = (Math.random() - 0.5) * 0.22;
    sparkMaxLife[i] = 0.9 + Math.random() * 1.0;
    sparkLife[i] = randomAge ? Math.random() * sparkMaxLife[i] : 0;
  };
  for (let i = 0; i < SPARK_COUNT; i++) respawnSpark(i, true);

  const sparkGeometry = new THREE.BufferGeometry();
  sparkGeometry.setAttribute(
    'position',
    new THREE.BufferAttribute(sparkPositions, 3)
  );
  sparkGeometry.setAttribute(
    'color',
    new THREE.BufferAttribute(sparkColors, 3)
  );
  const sparkMaterial = new THREE.PointsMaterial({
    size: 0.085,
    map: getSoftGlowTexture() ?? undefined,
    vertexColors: true,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
    fog: false,
  });
  const sparks = new THREE.Points(sparkGeometry, sparkMaterial);
  sparks.name = 'campfire-sparks';
  sparks.raycast = noRaycast;
  sparks.frustumCulled = false;
  group.add(sparks);

  // Cor da fagulha ao longo da vida: dourado claro -> laranja -> brasa.
  const sparkYoung = new THREE.Color(0xf7d774);
  const sparkOld = new THREE.Color(0xb34a28);
  const sparkScratch = new THREE.Color();

  // --- Fumaça: poucos sprites irregulares subindo, expandindo e se
  // desfazendo, com deriva de vento e rotação lenta. A cor muda ao
  // longo da vida: nasce quente, pegando a luz do fogo por baixo, e
  // esfria conforme sobe — é isso que a desenha contra o escuro à
  // noite, sem precisar de opacidade de nuvem.
  const smokeMap = getSmokeTexture();
  const smokeSprites: THREE.Sprite[] = [];
  const smokeLife = new Float32Array(SMOKE_COUNT);
  const smokeMaxLife = new Float32Array(SMOKE_COUNT);
  const smokePhase = new Float32Array(SMOKE_COUNT);
  const smokeYoungDay = new THREE.Color(0xe2d6c2);
  const smokeOldDay = new THREE.Color(0xc9bda6);
  const smokeYoungNight = new THREE.Color(0xa37c55); // âmbar de brasa
  const smokeOldNight = new THREE.Color(0x6b5f52);
  const smokeYoungScratch = new THREE.Color();
  const smokeOldScratch = new THREE.Color();

  const respawnSmoke = (i: number, randomAge: boolean) => {
    smokeMaxLife[i] = 3.5 + Math.random() * 2.5;
    smokeLife[i] = randomAge ? Math.random() * smokeMaxLife[i] : 0;
    smokePhase[i] = Math.random() * Math.PI * 2;
  };
  for (let i = 0; i < SMOKE_COUNT; i++) {
    respawnSmoke(i, true);
    const material = new THREE.SpriteMaterial({
      map: smokeMap ?? undefined,
      color: smokeYoungDay,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: false,
    });
    const sprite = new THREE.Sprite(material);
    sprite.name = `campfire-smoke-${i}`;
    sprite.raycast = noRaycast;
    smokeSprites.push(sprite);
    group.add(sprite);
  }

  // --- Brilho: halo quente aditivo ao redor da chama, elipse larga
  // e baixa tangente ao chão (ver CAMPFIRE_GLOW). À noite ele
  // desenha o raio do seguro; de dia é só um calor discreto.
  const glowMaterial = new THREE.SpriteMaterial({
    map: getSoftGlowTexture() ?? undefined,
    color: 0xf0a848,
    transparent: true,
    opacity: 0.15,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  const glow = new THREE.Sprite(glowMaterial);
  glow.name = 'campfire-glow';
  glow.position.y = CAMPFIRE_GLOW.centerY;
  glow.scale.set(CAMPFIRE_GLOW.width, CAMPFIRE_GLOW.height, 1);
  glow.raycast = noRaycast;
  group.add(glow);

  const update = (delta: number, time: number, darkness: number) => {
    const dt = Math.min(delta, 0.05);

    // Fagulhas
    sparkMaterial.opacity = 0.4 + 0.6 * darkness;
    for (let i = 0; i < SPARK_COUNT; i++) {
      sparkLife[i] += dt;
      if (sparkLife[i] >= sparkMaxLife[i]) respawnSpark(i, false);
      const life01 = sparkLife[i] / sparkMaxLife[i];
      // Sobe desacelerando e balança de leve no ar quente.
      sparkVel[i * 3 + 1] -= 0.18 * dt;
      sparkPositions[i * 3] +=
        (sparkVel[i * 3] + Math.sin(time * 3 + i * 1.7) * 0.06) * dt;
      sparkPositions[i * 3 + 1] += sparkVel[i * 3 + 1] * dt;
      sparkPositions[i * 3 + 2] +=
        (sparkVel[i * 3 + 2] + Math.cos(time * 2.6 + i * 2.3) * 0.06) * dt;
      // Nasce acesa, apaga no fim da vida.
      const fade = Math.sin(Math.PI * Math.min(1, life01 * 1.15));
      sparkScratch.copy(sparkYoung).lerp(sparkOld, life01);
      sparkColors[i * 3] = sparkScratch.r * fade;
      sparkColors[i * 3 + 1] = sparkScratch.g * fade;
      sparkColors[i * 3 + 2] = sparkScratch.b * fade;
    }
    sparkGeometry.attributes.position.needsUpdate = true;
    sparkGeometry.attributes.color.needsUpdate = true;

    // Fumaça: sobe mais alto e maior que antes, com a cor esfriando
    // ao longo da vida (quente embaixo, fria em cima).
    smokeYoungScratch.copy(smokeYoungDay).lerp(smokeYoungNight, darkness);
    smokeOldScratch.copy(smokeOldDay).lerp(smokeOldNight, darkness);
    for (let i = 0; i < SMOKE_COUNT; i++) {
      smokeLife[i] += dt;
      if (smokeLife[i] >= smokeMaxLife[i]) respawnSmoke(i, false);
      const life01 = smokeLife[i] / smokeMaxLife[i];
      const sprite = smokeSprites[i];
      const rise = 0.6 + life01 * 2.6;
      sprite.position.set(
        Math.sin(time * 0.5 + smokePhase[i]) * 0.12 + life01 * 0.7,
        rise,
        Math.cos(time * 0.4 + smokePhase[i]) * 0.12
      );
      const scale = 0.55 + life01 * 1.6;
      sprite.scale.set(scale, scale, 1);
      const material = sprite.material as THREE.SpriteMaterial;
      material.opacity = getSmokeOpacity(life01, darkness);
      material.color
        .copy(smokeYoungScratch)
        .lerp(smokeOldScratch, life01);
      // Rotação lenta e alternada: a silhueta irregular gira sem
      // parecer um carimbo girando.
      material.rotation =
        smokePhase[i] + time * 0.06 * (i % 2 === 0 ? 1 : -1);
    }

    // Brilho respirando junto com a tremulação da luz.
    const breathe = 1 + 0.07 * campfireFlicker(time);
    glow.scale.set(
      CAMPFIRE_GLOW.width * breathe,
      CAMPFIRE_GLOW.height * breathe,
      1
    );
    glowMaterial.opacity = 0.09 + 0.24 * darkness;
  };

  return { group, update };
}

// ---------------------------------------------------------------------------
// Vaga-lumes perto da vegetação (entardecer e noite)
// ---------------------------------------------------------------------------

export const FIREFLY_COUNT = 34;

export interface Fireflies {
  points: THREE.Points;
  update: (time: number, hour: number) => void;
}

export function createFireflies(
  heightAt: (x: number, z: number) => number
): Fireflies {
  const positions = new Float32Array(FIREFLY_COUNT * 3);
  const colors = new Float32Array(FIREFLY_COUNT * 3);
  const base = new Float32Array(FIREFLY_COUNT * 3);
  const phase = new Float32Array(FIREFLY_COUNT);

  for (let i = 0; i < FIREFLY_COUNT; i++) {
    // Anel de vegetação ao redor da clareira, fora do centro da vila.
    const angle = Math.random() * Math.PI * 2;
    const radius = 4.5 + Math.random() * 10.5;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    base[i * 3] = x;
    base[i * 3 + 1] = heightAt(x, z) + 0.5 + Math.random() * 0.9;
    base[i * 3 + 2] = z;
    phase[i] = Math.random() * Math.PI * 2;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const material = new THREE.PointsMaterial({
    size: 0.14,
    map: getSoftGlowTexture() ?? undefined,
    vertexColors: true,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
    fog: false,
  });
  const points = new THREE.Points(geometry, material);
  points.name = 'fireflies';
  points.raycast = noRaycast;
  points.frustumCulled = false;
  points.visible = false;

  // Dourado-esverdeado pálido: trigo com sálvia, dentro da paleta.
  const fireflyColor = new THREE.Color(0xcdd98a);

  const update = (time: number, hour: number) => {
    const factor = getFireflyFactor(hour);
    points.visible = factor > 0.01;
    if (!points.visible) return;
    for (let i = 0; i < FIREFLY_COUNT; i++) {
      const p = phase[i];
      // Deriva lenta e preguiçosa ao redor do ponto-base.
      positions[i * 3] = base[i * 3] + Math.sin(time * 0.23 + p) * 0.9;
      positions[i * 3 + 1] =
        base[i * 3 + 1] + Math.sin(time * 0.41 + p * 1.7) * 0.3;
      positions[i * 3 + 2] = base[i * 3 + 2] + Math.cos(time * 0.19 + p) * 0.9;
      // Pisca devagar, cada um no seu ritmo (aditivo: cor = brilho).
      const twinkle = Math.max(0, Math.sin(time * 0.9 + p * 3));
      const brightness = factor * (0.15 + 0.85 * twinkle * twinkle);
      colors[i * 3] = fireflyColor.r * brightness;
      colors[i * 3 + 1] = fireflyColor.g * brightness;
      colors[i * 3 + 2] = fireflyColor.b * brightness;
    }
    geometry.attributes.position.needsUpdate = true;
    geometry.attributes.color.needsUpdate = true;
  };

  return { points, update };
}

// ---------------------------------------------------------------------------
// Poeira/pólen na luz do dia (o céu não entra no enquadramento
// isométrico; o clima diurno mora dentro da clareira)
// ---------------------------------------------------------------------------

export const DUST_MOTE_COUNT = 42;

export interface DustMotes {
  points: THREE.Points;
  update: (time: number, hour: number) => void;
}

export function createDustMotes(
  heightAt: (x: number, z: number) => number
): DustMotes {
  const positions = new Float32Array(DUST_MOTE_COUNT * 3);
  const colors = new Float32Array(DUST_MOTE_COUNT * 3);
  const base = new Float32Array(DUST_MOTE_COUNT * 3);
  const phase = new Float32Array(DUST_MOTE_COUNT);

  for (let i = 0; i < DUST_MOTE_COUNT; i++) {
    // Dentro da clareira e da zona de trabalho, onde a câmera olha.
    const angle = Math.random() * Math.PI * 2;
    const radius = 1.2 + Math.random() * 8.3;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    base[i * 3] = x;
    base[i * 3 + 1] = heightAt(x, z) + 0.35 + Math.random() * 2.0;
    base[i * 3 + 2] = z;
    phase[i] = Math.random() * Math.PI * 2;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const material = new THREE.PointsMaterial({
    size: 0.09,
    map: getSoftGlowTexture() ?? undefined,
    vertexColors: true,
    transparent: true,
    opacity: 0.5,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
    fog: false,
  });
  const points = new THREE.Points(geometry, material);
  points.name = 'dust-motes';
  points.raycast = noRaycast;
  points.frustumCulled = false;
  points.visible = false;

  // Dourado pálido de pergaminho/areia, dentro da paleta.
  const moteColor = new THREE.Color(0xe8d9ae);

  const update = (time: number, hour: number) => {
    const factor = getDustMoteFactor(hour);
    points.visible = factor > 0.02;
    if (!points.visible) return;
    for (let i = 0; i < DUST_MOTE_COUNT; i++) {
      const p = phase[i];
      // Deriva lenta levada pela brisa, subindo e descendo de leve.
      positions[i * 3] =
        base[i * 3] + Math.sin(time * 0.11 + p) * 1.1 + Math.sin(time * 0.03 + p) * 0.6;
      positions[i * 3 + 1] =
        base[i * 3 + 1] + Math.sin(time * 0.17 + p * 1.9) * 0.35;
      positions[i * 3 + 2] =
        base[i * 3 + 2] + Math.cos(time * 0.09 + p * 1.3) * 1.1;
      // Brilho faint que respira: poeira só aparece quando pega a luz.
      const twinkle = 0.5 + 0.5 * Math.sin(time * 0.7 + p * 4);
      const brightness = factor * (0.12 + 0.5 * twinkle * twinkle);
      colors[i * 3] = moteColor.r * brightness;
      colors[i * 3 + 1] = moteColor.g * brightness;
      colors[i * 3 + 2] = moteColor.b * brightness;
    }
    geometry.attributes.position.needsUpdate = true;
    geometry.attributes.color.needsUpdate = true;
  };

  return { points, update };
}

// ---------------------------------------------------------------------------
// Balanço leve das copas (só rotação senoidal dessincronizada no
// grupo da árvore, pivotado na base — sem física, custo ~zero)
// ---------------------------------------------------------------------------

export interface SwayTree {
  object: THREE.Object3D;
  phase: number;
  amplitude: number;
}

export function collectSwayTrees(groups: THREE.Object3D[]): SwayTree[] {
  return groups.map((object, i) => ({
    object,
    phase: i * 1.37,
    amplitude: 0.006 + ((i * 7) % 5) * 0.0012,
  }));
}

export function updateSwayTrees(trees: SwayTree[], time: number): void {
  for (const tree of trees) {
    tree.object.rotation.z =
      Math.sin(time * 0.55 + tree.phase) * tree.amplitude;
    tree.object.rotation.x =
      Math.cos(time * 0.43 + tree.phase * 1.3) * tree.amplitude * 0.7;
  }
}
