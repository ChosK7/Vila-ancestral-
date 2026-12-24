import * as THREE from 'three';
import { GameState } from '../types/game';
import {
  campfireFlicker,
  collectSwayTrees,
  createCampfireFx,
  createDustMotes,
  createFireflies,
  getDarknessFactor,
  getDirectionalShadowIntensity,
  getFogDensity,
  getSeasonTint,
  updateSwayTrees,
} from './atmosphere';
import {
  createBuilderSiteMesh,
  createCampfireMesh,
  createClayPitMesh,
  createElderDeskMesh,
  createGuardPostMesh,
  createRockQuarryMesh,
  createTreeMesh,
  createWheatPatchMesh,
} from './buildingMeshes';
import {
  Collectable,
  SHRUB_CLEAR_AMOUNT,
  WOOD_PILE_AMOUNT,
  WOOD_PILE_POSITIONS,
} from './collectables';
import {
  createBorderForestGroup,
  createUndergrowthVegetationGroup,
  createWoodPileMesh,
  getTerrainHeight,
} from './environmentMeshes';
import {
  createNightEyes,
  LIGHTING_PRESETS,
  NightEyePair,
  TimeOfDay,
  updateNightEyes,
} from './sceneLighting';
import { EARTH, getToonGradientMap } from './style';

/**
 * Contexto da primeira renderização do componente: o efeito inicial
 * captura estas versões (inclusive a animação dos aldeões), como no
 * código original. Os refs são os mesmos objetos compartilhados.
 */
export interface VillageSceneSetupContext {
  mountRef: { current: HTMLDivElement | null };
  sceneRef: { current: THREE.Scene | null };
  cameraRef: { current: THREE.PerspectiveCamera | null };
  rendererRef: { current: THREE.WebGLRenderer | null };
  facilityGroupsRef: { current: Map<string, THREE.Group> };
  facilityPositionsRef: {
    current: Record<string, { x: number; z: number }>;
  };
  moveRingRef: { current: THREE.Mesh | null };
  undergrowthGroupRef: { current: THREE.Group | null };
  wheatGroupRef: { current: THREE.Group | null };
  stoneGroupRef: { current: THREE.Group | null };
  campfireGroupRef: { current: THREE.Group | null };
  clayGroupRef: { current: THREE.Group | null };
  collectablesRef: { current: Map<string, Collectable> };
  builderGroupRef: { current: THREE.Group | null };
  elderGroupRef: { current: THREE.Group | null };
  guardPost1Ref: { current: THREE.Group | null };
  guardPost2Ref: { current: THREE.Group | null };
  buildingsGroupRef: { current: THREE.Group | null };
  nightEyesRef: { current: NightEyePair[] };
  ambientLightRef: { current: THREE.AmbientLight | null };
  dirLightRef: { current: THREE.DirectionalLight | null };
  groundMatRef: { current: THREE.MeshToonMaterial | null };
  moonMeshRef: { current: THREE.Mesh | null };
  currentSkyColorRef: { current: THREE.Color };
  currentFogColorRef: { current: THREE.Color };
  effectiveTimeOfDayRef: { current: TimeOfDay };
  gameStateRef: { current: GameState };
  updateCameraPosition: () => void;
  updateVillagersAnimation: (delta: number, time: number) => void;
}

export function setupVillageScene(
  context: VillageSceneSetupContext
): (() => void) | undefined {
    if (!context.mountRef.current) return;
    const container = context.mountRef.current;
    const width = container.clientWidth;
    const height = container.clientHeight;

    // Scene
    const scene = new THREE.Scene();
    context.sceneRef.current = scene;
    scene.background = new THREE.Color(0x9fb4bd);
    scene.fog = new THREE.FogExp2(0x9fb4bd, 0.022);

    // Camera
    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
    context.cameraRef.current = camera;
    context.updateCameraPosition();

    // Renderer
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    context.rendererRef.current = renderer;
    container.appendChild(renderer.domElement);

    // Lights
    const ambientLight = new THREE.AmbientLight(0xfef3c7, 0.9);
    scene.add(ambientLight);
    context.ambientLightRef.current = ambientLight;

    const dirLight = new THREE.DirectionalLight(0xffedd5, 1.6);
    dirLight.position.set(15, 25, 15);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 2048;
    dirLight.shadow.mapSize.height = 2048;
    dirLight.shadow.camera.near = 0.5;
    dirLight.shadow.camera.far = 60;
    dirLight.shadow.camera.left = -20;
    dirLight.shadow.camera.right = 20;
    dirLight.shadow.camera.top = 20;
    dirLight.shadow.camera.bottom = -20;
    // Sem bias, o terreno ondulado gera faixas de acne de sombra;
    // o normalBias afasta a consulta ao longo da normal e limpa as
    // faixas sem descolar a sombra dos objetos nesta escala.
    // A força da sombra cai à noite no loop (getDirectionalShadowIntensity):
    // a lua não pode desenhar faixas retas pela clareira — à noite
    // quem manda é a fogueira.
    dirLight.shadow.bias = -0.0004;
    dirLight.shadow.normalBias = 0.12;
    dirLight.shadow.radius = 3;
    scene.add(dirLight);
    context.dirLightRef.current = dirLight;

    // Ground Plane with 3D organic irregularities & undulating terrain
    const groundGeo = new THREE.PlaneGeometry(76, 76, 96, 96);
    const posAttr = groundGeo.attributes.position;
    const colors: number[] = [];

    // Precompute vertex heights and organic earthy tints — verde sálvia
    // apagado no lugar do verde vivo; ocre e terracota nas demais zonas.
    const colLush = new THREE.Color(EARTH.sage); // fertile farm and forest grass
    const colDry = new THREE.Color(0xcbb27a); // steppe savanna warm ochre
    const colDirt = new THREE.Color(0xc2a878); // trodden village soil
    const colClay = new THREE.Color(EARTH.terracotta); // riverbank clay and moist silt
    const colStone = new THREE.Color(EARTH.stoneWarm); // stony ridge warm stone

    for (let i = 0; i < posAttr.count; i++) {
      const vx = posAttr.getX(i);
      const vy = posAttr.getY(i);
      const worldX = vx;
      const worldZ = -vy;
      const height = getTerrainHeight(worldX, worldZ);
      posAttr.setZ(i, height);

      // Vertex color blending based on region
      const dist = Math.hypot(worldX, worldZ);
      const vColor = new THREE.Color();

      if (dist < 4.5) {
        // Village center trodden earth
        vColor.copy(colDirt);
      } else if (worldX > 4.5 && worldZ > 1.0) {
        // Riverbank and clay pit area
        vColor.copy(colClay).lerp(colDirt, 0.35);
      } else if (worldX < -3.0 && worldZ > -2.0) {
        // Wheat field & agricultural pasture
        vColor.copy(colLush);
      } else if (worldX > 4.0 && worldZ < -2.0) {
        // Quarry stone rise
        vColor.copy(colStone);
      } else if (dist > 18.0) {
        // Perimeter foothills and outer steppe
        vColor.copy(colDry).lerp(colLush, 0.3);
      } else {
        // Mixed savanna steppe
        vColor.copy(colDry);
      }

      // Subtle organic noise variation in brightness
      const brightness = 0.94 + ((i * 13) % 17) * 0.007;
      vColor.multiplyScalar(brightness);
      colors.push(vColor.r, vColor.g, vColor.b);
    }
    groundGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    groundGeo.computeVertexNormals();

    // Terreno plano estilo ilustração: toon com as cores de vértice
    // (o sombreamento em degraus vem do gradiente compartilhado).
    const groundMat = new THREE.MeshToonMaterial({
      vertexColors: true,
      gradientMap: getToonGradientMap(),
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    ground.name = 'ground';
    scene.add(ground);
    context.groundMatRef.current = groundMat;

    // 1. Varied Trees around the map borders / horizon (Conifers, Acacias, Oaks, Poplars, Birches, Cypresses, Willows)
    const borderForest = createBorderForestGroup();
    scene.add(borderForest);

    // 2. Low Ground Vegetation (Wild grass, chamomile, red poppies, lavender, ferns, shrubs, pebbles)
    const undergrowth = createUndergrowthVegetationGroup();
    scene.add(undergrowth);
    context.undergrowthGroupRef.current = undergrowth;

    // 3. Move Facility Placement Indicator Ring — ocre, não âmbar vivo
    const moveRingGeo = new THREE.RingGeometry(1.4, 1.8, 32);
    const moveRingMat = new THREE.MeshBasicMaterial({
      color: EARTH.ochre,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
    });
    const moveRing = new THREE.Mesh(moveRingGeo, moveRingMat);
    moveRing.rotation.x = -Math.PI / 2;
    moveRing.visible = false;
    scene.add(moveRing);
    context.moveRingRef.current = moveRing;

    // Sem cúpula de estrelas: a câmera isométrica olha de cima
    // (phi até ~69° da vertical, FOV 45°) e o céu não entra no
    // enquadramento em posição normal — a mata da borda tapa o
    // filete de horizonte. O clima visível mora na clareira:
    // poeira/pólen de dia, vaga-lumes e olhos vermelhos à noite.
    // A lua fica: no nascer/pôr dela, baixa, pode aparecer entre
    // as árvores quando a câmera baixa ao máximo.
    const moonGeo = new THREE.SphereGeometry(1.6, 16, 16);
    const moonMat = new THREE.MeshBasicMaterial({
      color: 0xf5e6c8,
      transparent: true,
      opacity: 0,
      fog: false,
    });
    const moon = new THREE.Mesh(moonGeo, moonMat);
    moon.position.set(-22, 28, -20);
    moon.name = 'night_moon';
    moon.raycast = () => {};
    scene.add(moon);
    context.moonMeshRef.current = moon;

    // Sem estradas no início (Fase 4): o vale começa selvagem — só mato,
    // relva e arbustos. Caminhos e construções surgem com a vila.

    // Permanent Nature Nodes / Facilities
    // 1. Wheat Patches (Agricultural Farm area)
    // Campo de trigo (fazenda): só existe depois da primeira moradia.
    // No início não há fazenda — o trigo é uma construção do jogador.
    const wheatPos = context.facilityPositionsRef.current['wheat'] || { x: -6.5, z: 4.0 };
    const wheatGroup = new THREE.Group();
    wheatGroup.position.set(wheatPos.x, getTerrainHeight(wheatPos.x, wheatPos.z), wheatPos.z);
    wheatGroup.add(createWheatPatchMesh());
    const wheatPatch2 = createWheatPatchMesh();
    wheatPatch2.position.set(2.5, 0, -1.0);
    wheatGroup.add(wheatPatch2);
    wheatGroup.name = 'facility-wheat';
    context.wheatGroupRef.current = wheatGroup;
    scene.add(wheatGroup);
    context.facilityGroupsRef.current.set('wheat', wheatGroup);

    // 2. Tree Grove (Lumberjack area)
    const woodPos = context.facilityPositionsRef.current['wood'] || { x: -6.0, z: -5.5 };
    const forestGroup = new THREE.Group();
    forestGroup.position.set(woodPos.x, getTerrainHeight(woodPos.x, woodPos.z), woodPos.z);
    forestGroup.add(createTreeMesh());
    const tree2 = createTreeMesh();
    tree2.position.set(1.6, 0, 1.2);
    forestGroup.add(tree2);
    const tree3 = createTreeMesh();
    tree3.position.set(-1.8, 0, 1.5);
    forestGroup.add(tree3);
    const tree4 = createTreeMesh();
    tree4.position.set(0.5, 0, -2.0);
    forestGroup.add(tree4);
    forestGroup.name = 'facility-wood';
    scene.add(forestGroup);
    context.facilityGroupsRef.current.set('wood', forestGroup);

    // 3. Stone Quarry (Rocks area) — fica oculta até ser descoberta (nível 2)
    const stonePos = context.facilityPositionsRef.current['stone'] || { x: 6.5, z: -4.5 };
    const quarryGroup = new THREE.Group();
    quarryGroup.position.set(stonePos.x, getTerrainHeight(stonePos.x, stonePos.z), stonePos.z);
    quarryGroup.add(createRockQuarryMesh());
    quarryGroup.name = 'facility-stone';
    context.stoneGroupRef.current = quarryGroup;
    scene.add(quarryGroup);
    context.facilityGroupsRef.current.set('stone', quarryGroup);

    // 4. Central Campfire
    const campPos = context.facilityPositionsRef.current['campfire'] || { x: 0, z: -0.8 };
    const campfire = createCampfireMesh();
    campfire.position.set(campPos.x, getTerrainHeight(campPos.x, campPos.z), campPos.z);
    campfire.name = 'facility-campfire';
    // Fagulhas, fumaça e brilho como filhos da fogueira: acompanham
    // se ela for movida e somem junto enquanto não está acesa.
    const campfireFx = createCampfireFx();
    campfire.add(campfireFx.group);
    context.campfireGroupRef.current = campfire;
    scene.add(campfire);
    context.facilityGroupsRef.current.set('campfire', campfire);

    // 5. Clay Pit (Oleiro / potter area) — fica oculta até ser descoberta (era 3)
    const clayPos = context.facilityPositionsRef.current['clay'] || { x: 7.0, z: 3.5 };
    const clayGroup = createClayPitMesh();
    clayGroup.position.set(clayPos.x, getTerrainHeight(clayPos.x, clayPos.z), clayPos.z);
    clayGroup.name = 'facility-clay';
    context.clayGroupRef.current = clayGroup;
    scene.add(clayGroup);
    context.facilityGroupsRef.current.set('clay', clayGroup);

    // 5b. Pilhas de madeira caída (Fase 4 — abertura): madeira solta no
    // chão para a primeira fogueira. Os aldeões as recolhem sozinhos
    // (+1); clicar numa pilha prioriza e rende +2.
    WOOD_PILE_POSITIONS.forEach((p, i) => {
      const pile = createWoodPileMesh();
      pile.position.set(p.x, getTerrainHeight(p.x, p.z), p.z);
      pile.rotation.y = i * 1.1;
      pile.name = `collectable-wood-${i}`;
      scene.add(pile);
      context.collectablesRef.current.set(`wood-${i}`, {
        id: `wood-${i}`,
        kind: 'woodPile',
        x: p.x,
        z: p.z,
        resource: 'wood',
        amount: WOOD_PILE_AMOUNT,
        group: pile,
      });
    });

    // 5c. Arbustos do mato (nomeados em
    // createUndergrowthVegetationGroup): só são removidos quando o
    // jogador clica para limpar a área — cada um dá 1 madeira de
    // subproduto. Nunca são alvo autônomo.
    context.undergrowthGroupRef.current?.traverse((child) => {
      if (child instanceof THREE.Group && child.name.startsWith('collectable-shrub-')) {
        const id = child.name.replace('collectable-shrub-', 'shrub-');
        context.collectablesRef.current.set(id, {
          id,
          kind: 'shrub',
          x: child.position.x,
          z: child.position.z,
          resource: 'wood',
          amount: SHRUB_CLEAR_AMOUNT,
          group: child,
        });
      }
    });

    // 6. Active Builder Site (Construtor / builder area) — só existe
    // quando o ofício de Construtor desbloqueia; no início não há nada.
    const builderPos = context.facilityPositionsRef.current['buildersite'] || { x: 3.0, z: 0 };
    const builderGroup = createBuilderSiteMesh();
    builderGroup.position.set(builderPos.x, getTerrainHeight(builderPos.x, builderPos.z), builderPos.z);
    builderGroup.name = 'facility-buildersite';
    context.builderGroupRef.current = builderGroup;
    scene.add(builderGroup);
    context.facilityGroupsRef.current.set('buildersite', builderGroup);

    // 7. Elder Study Altar & Table (Ancião / elder research area) — só
    // existe quando o ofício de Ancião desbloqueia.
    const elderPos = context.facilityPositionsRef.current['elderDesk'] || { x: -2.2, z: -2.8 };
    const elderGroup = createElderDeskMesh();
    elderGroup.position.set(elderPos.x, getTerrainHeight(elderPos.x, elderPos.z), elderPos.z);
    elderGroup.name = 'facility-elderDesk';
    context.elderGroupRef.current = elderGroup;
    scene.add(elderGroup);
    context.facilityGroupsRef.current.set('elderDesk', elderGroup);

    // 8. Guard Watchposts (Guarda / guard perimeter posts) — só existem
    // quando o ofício de Guarda desbloqueia.
    const guardPos = context.facilityPositionsRef.current['guardPost'] || { x: 5.5, z: 5.0 };
    const guardPost1 = createGuardPostMesh();
    guardPost1.position.set(guardPos.x, getTerrainHeight(guardPos.x, guardPos.z), guardPos.z);
    guardPost1.name = 'facility-guardPost';
    context.guardPost1Ref.current = guardPost1;
    scene.add(guardPost1);
    context.facilityGroupsRef.current.set('guardPost', guardPost1);

    const guardPost2 = createGuardPostMesh();
    guardPost2.position.set(-guardPos.x, getTerrainHeight(-guardPos.x, guardPos.z), guardPos.z);
    guardPost2.name = 'guard_node_2';
    context.guardPost2Ref.current = guardPost2;
    scene.add(guardPost2);

    // Olhos na escuridão (Fase 4): pares de olhos vermelhos na mata.
    // Começam invisíveis; o loop de animação mostra um par novo a cada
    // 30 minutos de jogo a partir das 19:00.
    context.nightEyesRef.current = createNightEyes(scene);

    // Vida no cenário (atmosfera): vaga-lumes no anel de vegetação,
    // poeira/pólen na luz do dia dentro da clareira e balanço leve
    // das copas — mata da borda e bosque do lenhador.
    // O mato rasteiro não balança: arbusto é clicável e alvo de
    // coleta, não pode se mexer debaixo do toque.
    const fireflies = createFireflies(getTerrainHeight);
    scene.add(fireflies.points);
    const dustMotes = createDustMotes(getTerrainHeight);
    scene.add(dustMotes.points);
    const swayTrees = collectSwayTrees([
      ...borderForest.children,
      ...forestGroup.children,
    ]);

    // Buildings container group
    const buildingsGroup = new THREE.Group();
    context.buildingsGroupRef.current = buildingsGroup;
    scene.add(buildingsGroup);

    // Resize Handler
    const handleResize = () => {
      if (!container || !renderer || !camera) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    // Animation Loop
    let animId: number;
    let clock = new THREE.Clock();
    // Cores e vetor de rascunho do clima, reutilizados todo frame
    // (sem alocação por frame).
    const tintColor = new THREE.Color();
    const targetColor = new THREE.Color();
    const celestialScratch = new THREE.Vector3();

    const animate = () => {
      animId = requestAnimationFrame(animate);
      const delta = clock.getDelta();
      const time = clock.getElapsedTime();

      // Chama respirando: senos lentos dessincronizados, sem o
      // tremor rápido de antes. A luz e o brilho usam a mesma
      // tremulação (campfireFlicker), então tudo pulsa junto.
      if (context.campfireGroupRef.current) {
        const flame = context.campfireGroupRef.current.getObjectByName('flame');
        const innerFlame = context.campfireGroupRef.current.getObjectByName('innerFlame');
        const breathe = campfireFlicker(time);
        if (flame) {
          flame.scale.y = 1 + breathe * 0.16;
          flame.scale.x = 1 - breathe * 0.05;
          flame.scale.z = 1 - breathe * 0.05;
          flame.rotation.y = time * 0.6;
        }
        if (innerFlame) {
          innerFlame.scale.y = 1 + campfireFlicker(time + 0.7) * 0.2;
        }
      }

      // Smooth Atmospheric Lighting & Day/Night Transition
      const targetTimeOfDay = context.effectiveTimeOfDayRef.current;
      const targetPreset = LIGHTING_PRESETS[targetTimeOfDay];

      if (targetPreset) {
        // Clima contínuo: escuridão e tinta sazonal modulam os alvos
        // dos presets. A tinta enfraquece à noite — o breu manda.
        const hour = context.gameStateRef.current.gameHour ?? 6.0;
        const darkness = getDarknessFactor(hour);
        const seasonTint = getSeasonTint(context.gameStateRef.current.seasonIndex ?? 0);
        tintColor.setHex(seasonTint.color);
        const tintStrength = seasonTint.strength * (1 - darkness * 0.75);

        // Lerp Sky background color smoothly
        targetColor.copy(targetPreset.skyColor).lerp(tintColor, tintStrength);
        context.currentSkyColorRef.current.lerp(targetColor, 0.04);
        scene.background = context.currentSkyColorRef.current;

        // Névoa: cor do preset com tinta sazonal; densidade contínua
        // com a escuridão, fechando as bordas da clareira à noite.
        if (scene.fog && scene.fog instanceof THREE.FogExp2) {
          targetColor.copy(targetPreset.fogColor).lerp(tintColor, tintStrength);
          context.currentFogColorRef.current.lerp(targetColor, 0.04);
          scene.fog.color.copy(context.currentFogColorRef.current);
          scene.fog.density = THREE.MathUtils.lerp(
            scene.fog.density,
            getFogDensity(hour),
            0.04
          );
        }

        // Lerp Ambient Light color and intensity
        if (context.ambientLightRef.current) {
          targetColor
            .copy(targetPreset.ambientColor)
            .lerp(tintColor, tintStrength * 0.6);
          context.ambientLightRef.current.color.lerp(targetColor, 0.04);
          context.ambientLightRef.current.intensity = THREE.MathUtils.lerp(
            context.ambientLightRef.current.intensity,
            targetPreset.ambientIntensity,
            0.04
          );
        }

        // Lerp Directional Light (Sun/Moon) color, intensity, and orbit position
        if (context.dirLightRef.current) {
          context.dirLightRef.current.color.lerp(targetPreset.sunColor, 0.04);
          context.dirLightRef.current.intensity = THREE.MathUtils.lerp(
            context.dirLightRef.current.intensity,
            targetPreset.sunIntensity,
            0.04
          );

          // Calculate continuous sun/moon position in the sky based on gameHour
          const h = ((context.gameStateRef.current.gameHour ?? 6.0) % 24 + 24) % 24;
          if (h >= 5.5 && h < 19.5) {
            // Daytime sun arc: rises in east, reaches peak at noon (12:00), sets in west
            const sunProgress = (h - 5.5) / 14.0;
            const sunAngle = sunProgress * Math.PI;
            celestialScratch.set(
              -Math.cos(sunAngle) * 26,
              Math.max(3, Math.sin(sunAngle) * 28),
              12 - sunProgress * 6
            );
          } else {
            // Nighttime moon arc
            const nightH = h >= 19.5 ? h - 19.5 : h + 4.5;
            const moonProgress = nightH / 10.0;
            const moonAngle = moonProgress * Math.PI;
            celestialScratch.set(
              -Math.cos(moonAngle) * 24,
              Math.max(4, Math.sin(moonAngle) * 26),
              -14
            );
          }
          context.dirLightRef.current.position.lerp(celestialScratch, 0.03);
          // Sombra direcional plena de dia, véu à noite: a lua não
          // desenha faixas retas pela clareira; a fogueira manda.
          context.dirLightRef.current.shadow.intensity =
            getDirectionalShadowIntensity(hour);
        }

        // Lerp Ground plane tint (com a tinta da estação por cima)
        if (context.groundMatRef.current) {
          targetColor
            .copy(targetPreset.groundColor)
            .lerp(tintColor, tintStrength);
          context.groundMatRef.current.color.lerp(targetColor, 0.04);
        }

        // Moon smooth fade in/out and celestial arc
        if (context.moonMeshRef.current) {
          const moonMat = context.moonMeshRef.current.material as THREE.MeshBasicMaterial;
          moonMat.opacity = THREE.MathUtils.lerp(
            moonMat.opacity,
            targetPreset.moonOpacity,
            0.04
          );
          context.moonMeshRef.current.visible = moonMat.opacity > 0.01;
          const h = ((context.gameStateRef.current.gameHour ?? 6.0) % 24 + 24) % 24;
          const nightH = h >= 19.5 ? h - 19.5 : h + 4.5;
          const moonProgress = nightH / 10.0;
          const moonAngle = moonProgress * Math.PI;
          context.moonMeshRef.current.position.x = -Math.cos(moonAngle) * 26;
          context.moonMeshRef.current.position.y = Math.sin(moonAngle) * 28 + 4;
          context.moonMeshRef.current.position.z = -20;
        }

        // Luz da fogueira: quente, respirando com a chama (sem
        // estrobo) e com o raio abrindo à noite — é ela que define
        // o que é seguro no escuro. De dia, presença discreta.
        if (context.campfireGroupRef.current) {
          const campfireLight = context.campfireGroupRef.current.getObjectByName(
            'campfirePointLight'
          ) as THREE.PointLight;
          if (campfireLight) {
            const targetCampfireIntensity =
              targetPreset.campfireLightIntensity *
              (1 + 0.13 * campfireFlicker(time));
            campfireLight.intensity = THREE.MathUtils.lerp(
              campfireLight.intensity,
              targetCampfireIntensity,
              0.12
            );
            campfireLight.distance = 11.5 + 2.5 * darkness;
          }
          // Fagulhas, fumaça e brilho só com a fogueira acesa
          // (o grupo some inteiro antes de acender).
          if (context.campfireGroupRef.current.visible) {
            campfireFx.update(delta, time, darkness);
          }
        }

        // Vaga-lumes, poeira do dia e balanço das copas.
        fireflies.update(time, hour);
        dustMotes.update(time, hour);
        updateSwayTrees(swayTrees, time);
      }

      // Olhos na escuridão (Fase 4): um par novo a cada 30 minutos de
      // jogo a partir das 19:00. Cada par pulsa devagar, fora de fase
      // com os outros, como se respirasse na mata — e pisca no seu
      // próprio ritmo (atmosfera), sem mudar quantos são nem quando.
      updateNightEyes(
        context.nightEyesRef.current,
        time,
        context.gameStateRef.current.gameHour ?? 6.0
      );

      // Update 3D Villagers movement and animations
      context.updateVillagersAnimation(delta, time);

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', handleResize);
      renderer.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };}
