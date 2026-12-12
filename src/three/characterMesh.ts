import * as THREE from 'three';
import { Villager } from '../types/game';
import { EARTH, addInkOutline, toon } from './style';

export interface CharacterRig {
  root: THREE.Group;
  head: THREE.Mesh;
  body: THREE.Mesh;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  /** Antebraços (pivô no cotovelo) — os gestos de trabalho os dobram. */
  leftForearm: THREE.Group;
  rightForearm: THREE.Group;
  toolSlot: THREE.Group;
  /** Galho na mão, visível ao levantar no gesto de pegar. */
  branchCarry: THREE.Group;
  wheatCarry: THREE.Group;
  mealBowl: THREE.Group;
  villagerId: string;
}

/**
 * Aldeão redesenhado como o design da referência em 3D (cena da
 * colheita): a figura lê como uma PESSOA, não como "cone + bola +
 * quatro ganchos".
 *
 * - Túnica com forma de roupa: perfil em LatheGeometry (ombro →
 * peito → cintura com cinto → saia aberta), levemente achatada
 * frente-costas como uma vestimenta, com decote em V e mangas curtas.
 * - Cabeça redonda branca e limpa: só os dois olhos de ponto e
 * cabelo mínimo e discreto (a referência não tem sobrancelha nem
 * rosto cheio de detalhes).
 * - Braços que pertencem ao corpo: manga na cor da túnica no braço
 * superior, antebraço fino e mão visível, com dobra fixa no cotovelo
 * (o antebraço é um subgrupo do braço, com o pivô no cotovelo).
 * - Pernas visíveis sob a barra da túnica, com pé.
 *
 * A interface do rig e os pivôs são os mesmos de antes (cabeça em
 * y=1.35, corpo em y=0.85, ombros em (±0.25, 1.08, 0), quadris em
 * (±0.12, 0.55, 0)), para as animações existentes (andar, trabalhar,
 * sentar, conversar, dormir, acordar) continuarem funcionando sem
 * reescrever o sistema. O toolSlot e a tigela ficam no subgrupo do
 * antebraço direito, na altura da mão, para seguirem a dobra do
 * cotovelo.
 */
export function createCharacterMesh(villager: Villager): CharacterRig {
  const root = new THREE.Group();
  root.name = `character-${villager.id}`;

  // Materials — ilustração plana: toon em cores de terra, cabeça
  // redonda clara como nas referências (olhos pretos, túnica de terra).
  const skinMaterial = toon(EARTH.skin);

  const eyeMaterial = new THREE.MeshBasicMaterial({ color: 0x111111 });
  const hairColor = villager.hairStyle === 'elder' ? 0x9ca3af : 0x221f1d;
  const hairMaterial = toon(hairColor);

  const tunicColor = new THREE.Color(villager.tunicColor || '#8C5A32');
  const tunicMaterial = toon(tunicColor.getHex());

  const beltMaterial = toon(0x3e2723);
  const limbMaterial = toon(0x1e1b18);

  // 1. Head (round white sphere, clean like the reference: only two
  // dot eyes, no eyebrows, minimal hair)
  const headGeo = new THREE.SphereGeometry(0.32, 24, 24);
  const head = new THREE.Mesh(headGeo, skinMaterial);
  head.position.y = 1.35;
  head.castShadow = true;
  addInkOutline(head, 1.05);
  root.add(head);

  // Eyes (two black dots on the front face). A frente do rig é +Z:
  // olhos em z positivo, coque em z negativo. Quem gira o aldeão
  // (raiz) usa atan2(dx, dz); pitch negativo de braço/perna leva o
  // membro para a frente, pitch positivo de tronco/cabeça inclina
  // para a frente/baixo.
  const eyeGeo = new THREE.SphereGeometry(0.04, 12, 12);
  const leftEye = new THREE.Mesh(eyeGeo, eyeMaterial);
  leftEye.position.set(-0.09, 0.04, 0.29);
  head.add(leftEye);

  const rightEye = new THREE.Mesh(eyeGeo, eyeMaterial);
  rightEye.position.set(0.09, 0.04, 0.29);
  head.add(rightEye);

  // Hair — minimal and discreet, like the reference (a little short
  // black hair on some figures, none on others). The old prominent
  // tufts / helmet-like cap dominated the head.
  if (villager.hairStyle === 'spiky') {
    // Three short spikes, much smaller than before
    for (let i = -1; i <= 1; i++) {
      const spikeGeo = new THREE.ConeGeometry(0.035, 0.09, 6);
      const spike = new THREE.Mesh(spikeGeo, hairMaterial);
      spike.position.set(i * 0.07, 0.31, 0.03 - Math.abs(i) * 0.02);
      spike.rotation.z = -i * 0.12;
      head.add(spike);
    }
  } else if (villager.hairStyle === 'side' || villager.hairStyle === 'wavy') {
    // Low, flat hair cap hugging the head (smaller than before)
    const hairCapGeo = new THREE.SphereGeometry(0.325, 16, 16, 0, Math.PI * 2, 0, Math.PI * 0.35);
    const hairCap = new THREE.Mesh(hairCapGeo, hairMaterial);
    hairCap.position.y = 0.05;
    hairCap.scale.y = 0.85;
    head.add(hairCap);
  } else if (villager.hairStyle === 'elder') {
    // White/grey hair cap + beard
    const hairCapGeo = new THREE.SphereGeometry(0.325, 16, 16, 0, Math.PI * 2, 0, Math.PI * 0.35);
    const hairCap = new THREE.Mesh(hairCapGeo, hairMaterial);
    hairCap.position.y = 0.05;
    hairCap.scale.y = 0.85;
    head.add(hairCap);

    // Beard
    const beardGeo = new THREE.ConeGeometry(0.12, 0.25, 8);
    const beard = new THREE.Mesh(beardGeo, hairMaterial);
    beard.position.set(0, -0.22, 0.22);
    beard.rotation.x = 0.2;
    head.add(beard);
  } else if (villager.hairStyle === 'bun') {
    const bunGeo = new THREE.SphereGeometry(0.12, 12, 12);
    const bun = new THREE.Mesh(bunGeo, hairMaterial);
    bun.position.set(0, 0.36, -0.1);
    head.add(bun);
  }
  // 'bald': no hair, like the rightmost figure in the reference.

  // 2. Body / Tunic — a garment, not a cone. Lathe profile:
  // flared hem -> skirt -> pinched waist (belt) -> chest -> sloped
  // shoulders -> neck. Slightly flattened front-to-back (scale.z)
  // so it reads as clothing instead of a bell.
  const tunicProfile: THREE.Vector2[] = [
    new THREE.Vector2(0.3, -0.36), // hem
    new THREE.Vector2(0.335, -0.3), // hem flare (widest)
    new THREE.Vector2(0.315, -0.2), // skirt
    new THREE.Vector2(0.26, -0.08), // lower waist
    new THREE.Vector2(0.235, -0.02), // waist (belt sits here)
    new THREE.Vector2(0.255, 0.08), // chest
    new THREE.Vector2(0.275, 0.16), // chest, fullest
    new THREE.Vector2(0.25, 0.26), // shoulder slope
    new THREE.Vector2(0.17, 0.32), // shoulder
    new THREE.Vector2(0.12, 0.35), // neck
    new THREE.Vector2(0.001, 0.35), // close the top
  ];
  const bodyGeo = new THREE.LatheGeometry(tunicProfile, 20);
  const body = new THREE.Mesh(bodyGeo, tunicMaterial);
  body.position.y = 0.85;
  body.scale.z = 0.85;
  body.castShadow = true;
  addInkOutline(body, 1.025);
  root.add(body);

  // Belt at the waist
  const beltGeo = new THREE.CylinderGeometry(0.25, 0.26, 0.06, 16);
  const belt = new THREE.Mesh(beltGeo, beltMaterial);
  belt.position.y = -0.02;
  body.add(belt);

  // V-neck opening at the chest (skin triangle, like the reference)
  const vNeckShape = new THREE.Shape();
  vNeckShape.moveTo(-0.06, 0.07);
  vNeckShape.lineTo(0.06, 0.07);
  vNeckShape.lineTo(0, -0.06);
  vNeckShape.closePath();
  const vNeckGeo = new THREE.ShapeGeometry(vNeckShape);
  const vNeck = new THREE.Mesh(vNeckGeo, skinMaterial);
  vNeck.position.set(0, 0.2, 0.275);
  body.add(vNeck);

  // 3. Legs (Hips at y=0.55, legs extend down to y=0) — visible
  // under the tunic hem, with feet, like the reference.
  const legGeo = new THREE.CylinderGeometry(0.045, 0.04, 0.5, 12);
  const footGeo = new THREE.BoxGeometry(0.09, 0.05, 0.15);

  // Left Leg Pivot
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.12, 0.55, 0);
  const leftLegMesh = new THREE.Mesh(legGeo, limbMaterial);
  leftLegMesh.position.y = -0.25;
  leftLegMesh.castShadow = true;
  leftLeg.add(leftLegMesh);

  const leftFoot = new THREE.Mesh(footGeo, limbMaterial);
  leftFoot.position.set(0, -0.48, 0.04);
  leftLeg.add(leftFoot);
  root.add(leftLeg);

  // Right Leg Pivot
  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.12, 0.55, 0);
  const rightLegMesh = new THREE.Mesh(legGeo, limbMaterial);
  rightLegMesh.position.y = -0.25;
  rightLegMesh.castShadow = true;
  rightLeg.add(rightLegMesh);

  const rightFoot = new THREE.Mesh(footGeo, limbMaterial);
  rightFoot.position.set(0, -0.48, 0.04);
  rightLeg.add(rightFoot);
  root.add(rightLeg);

  // 4. Arms (Shoulders at y=1.08) — they belong to the body:
  // a short sleeve in tunic color on the upper arm, then a thin
  // forearm and a visible hand, with a fixed slight elbow bend
  // (forearm subgroup pivoted at the elbow, rotation.x negative =
  // forearm forward, since the character faces +Z).
  const sleeveGeo = new THREE.CylinderGeometry(0.085, 0.065, 0.18, 12);
  const forearmGeo = new THREE.CylinderGeometry(0.034, 0.03, 0.26, 10);
  const handGeo = new THREE.SphereGeometry(0.05, 10, 10);

  // Left Arm Pivot
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.25, 1.08, 0);
  const leftSleeve = new THREE.Mesh(sleeveGeo, tunicMaterial);
  leftSleeve.position.y = -0.08;
  leftSleeve.castShadow = true;
  leftArm.add(leftSleeve);

  const leftForearm = new THREE.Group();
  leftForearm.position.set(0, -0.17, 0);
  leftForearm.rotation.x = -0.28;
  const leftForearmMesh = new THREE.Mesh(forearmGeo, limbMaterial);
  leftForearmMesh.position.y = -0.13;
  leftForearmMesh.castShadow = true;
  leftForearm.add(leftForearmMesh);

  const leftHand = new THREE.Mesh(handGeo, skinMaterial);
  leftHand.position.y = -0.27;
  leftForearm.add(leftHand);
  leftArm.add(leftForearm);
  root.add(leftArm);

  // Right Arm Pivot (Holds primary tools like sickle/axe/spear)
  const rightArm = new THREE.Group();
  rightArm.position.set(0.25, 1.08, 0);
  const rightSleeve = new THREE.Mesh(sleeveGeo, tunicMaterial);
  rightSleeve.position.y = -0.08;
  rightSleeve.castShadow = true;
  rightArm.add(rightSleeve);

  const rightForearm = new THREE.Group();
  rightForearm.position.set(0, -0.17, 0);
  rightForearm.rotation.x = -0.28;
  const rightForearmMesh = new THREE.Mesh(forearmGeo, limbMaterial);
  rightForearmMesh.position.y = -0.13;
  rightForearmMesh.castShadow = true;
  rightForearm.add(rightForearmMesh);

  const rightHand = new THREE.Mesh(handGeo, skinMaterial);
  rightHand.position.y = -0.27;
  rightForearm.add(rightHand);

  // Tool attachment point on right hand (follows the elbow bend)
  const toolSlot = new THREE.Group();
  toolSlot.position.set(0, -0.27, 0);
  rightForearm.add(toolSlot);

  // Meal Bowl / Cup for breakfast, lunch, and dinner (follows the hand)
  const mealBowl = new THREE.Group();
  mealBowl.position.set(0, -0.25, 0.12);
  mealBowl.visible = false;

  const bowlGeo = new THREE.CylinderGeometry(0.12, 0.08, 0.09, 12);
  const bowlMat = toon(0x9a3412); // rustic terracotta bowl
  const bowlMesh = new THREE.Mesh(bowlGeo, bowlMat);
  mealBowl.add(bowlMesh);

  // Food porridge/stew surface inside bowl
  const soupGeo = new THREE.CircleGeometry(0.1, 12);
  const soupMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
  const soupMesh = new THREE.Mesh(soupGeo, soupMat);
  soupMesh.rotation.x = -Math.PI / 2;
  soupMesh.position.y = 0.04;
  mealBowl.add(soupMesh);

  // Small spoon/bread
  const spoonGeo = new THREE.CylinderGeometry(0.015, 0.015, 0.15, 6);
  const spoonMat = toon(0xd97706);
  const spoonMesh = new THREE.Mesh(spoonGeo, spoonMat);
  spoonMesh.rotation.z = Math.PI / 4;
  spoonMesh.position.set(0.06, 0.05, 0);
  mealBowl.add(spoonMesh);

  rightForearm.add(mealBowl);

  // Galho recolhido (pilha de madeira/arbusto): aparece na mão direita
  // quando o gesto de pegar levanta, e some ao fim da coleta.
  const branchCarry = new THREE.Group();
  branchCarry.position.set(0, -0.27, 0.05);
  branchCarry.rotation.z = 0.7;
  branchCarry.rotation.x = -0.5;
  branchCarry.visible = false;
  const branchMat = toon(EARTH.woodDark);
  const branchGeo = new THREE.CylinderGeometry(0.03, 0.04, 0.62, 8);
  const branchMesh = new THREE.Mesh(branchGeo, branchMat);
  branchMesh.castShadow = true;
  addInkOutline(branchMesh, 1.12);
  branchCarry.add(branchMesh);
  const twigGeo = new THREE.CylinderGeometry(0.015, 0.02, 0.28, 6);
  const twig = new THREE.Mesh(twigGeo, branchMat);
  twig.position.set(0.09, 0.18, 0);
  twig.rotation.z = -0.8;
  branchCarry.add(twig);
  const leafMat = toon(EARTH.sage);
  const leafGeo = new THREE.SphereGeometry(0.09, 10, 8);
  const leaf = new THREE.Mesh(leafGeo, leafMat);
  leaf.position.set(0.18, 0.3, 0);
  leaf.scale.set(1, 0.65, 1);
  branchCarry.add(leaf);
  rightForearm.add(branchCarry);

  rightArm.add(rightForearm);
  root.add(rightArm);

  // Wheat bundle carried under arm / on back
  const wheatCarry = new THREE.Group();
  wheatCarry.position.set(0, 0.9, -0.22);
  wheatCarry.visible = false;

  const wheatSheafGeo = new THREE.CylinderGeometry(0.18, 0.22, 0.7, 12);
  const wheatMat = toon(EARTH.wheat);
  const wheatSheaf = new THREE.Mesh(wheatSheafGeo, wheatMat);
  wheatSheaf.rotation.x = Math.PI / 4;
  wheatCarry.add(wheatSheaf);

  // Twine rope around sheaf
  const twineGeo = new THREE.TorusGeometry(0.2, 0.03, 8, 16);
  const twineMat = toon(0x78350f);
  const twine = new THREE.Mesh(twineGeo, twineMat);
  twine.rotation.x = Math.PI / 4;
  wheatCarry.add(twine);

  root.add(wheatCarry);

  // Setup specific tool according to villager job
  setupToolForJob(toolSlot, villager.job);

  // Shadow circle on ground
  const shadowGeo = new THREE.CircleGeometry(0.35, 16);
  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x000000,
    transparent: true,
    opacity: 0.25,
  });
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  root.add(shadow);

  return {
    root,
    head,
    body,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    leftForearm,
    rightForearm,
    toolSlot,
    branchCarry,
    wheatCarry,
    mealBowl,
    villagerId: villager.id,
  };
}

export function setupToolForJob(toolSlot: THREE.Group, job: string) {
  // Clear existing tools
  while (toolSlot.children.length > 0) {
    toolSlot.remove(toolSlot.children[0]);
  }

  const woodMat = toon(EARTH.wood);
  const stoneMat = toon(EARTH.stoneDark);
  const clayMat = toon(EARTH.terracotta);

  if (job === 'farmer') {
    // Curved Sickle
    const sickleGroup = new THREE.Group();
    // Handle
    const handleGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.35, 8);
    const handle = new THREE.Mesh(handleGeo, woodMat);
    handle.rotation.x = Math.PI / 2;
    sickleGroup.add(handle);

    // Curved Blade (Torus arc)
    const bladeGeo = new THREE.TorusGeometry(0.14, 0.02, 8, 16, Math.PI * 0.9);
    const blade = new THREE.Mesh(bladeGeo, stoneMat);
    addInkOutline(blade, 1.1);
    blade.position.set(0, 0, 0.2);
    blade.rotation.y = Math.PI / 2;
    sickleGroup.add(blade);

    toolSlot.add(sickleGroup);
  } else if (job === 'lumberjack') {
    // Stone Axe
    const axeGroup = new THREE.Group();
    const handleGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.55, 8);
    const handle = new THREE.Mesh(handleGeo, woodMat);
    handle.rotation.x = Math.PI / 2;
    axeGroup.add(handle);

    const headGeo = new THREE.BoxGeometry(0.06, 0.16, 0.1);
    const head = new THREE.Mesh(headGeo, stoneMat);
    addInkOutline(head, 1.07);
    head.position.set(0, 0, 0.25);
    axeGroup.add(head);

    toolSlot.add(axeGroup);
  } else if (job === 'quarryman') {
    // Picareta: cabo com duas pontas de pedra opostas.
    const pickGroup = new THREE.Group();
    const handleGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.55, 8);
    const handle = new THREE.Mesh(handleGeo, woodMat);
    handle.rotation.x = Math.PI / 2;
    pickGroup.add(handle);

    for (const side of [-1, 1]) {
      const pointGeo = new THREE.ConeGeometry(0.045, 0.24, 8);
      const point = new THREE.Mesh(pointGeo, stoneMat);
      point.position.set(side * 0.13, 0, 0.24);
      point.rotation.z = side * (Math.PI / 2 + 0.35);
      addInkOutline(point, 1.08);
      pickGroup.add(point);
    }

    toolSlot.add(pickGroup);
  } else if (job === 'builder') {
    // Martelo de obra: cabo curto e cabeça de pedra retangular.
    const hammerGroup = new THREE.Group();
    const handleGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.45, 8);
    const handle = new THREE.Mesh(handleGeo, woodMat);
    handle.rotation.x = Math.PI / 2;
    hammerGroup.add(handle);

    const headGeo = new THREE.BoxGeometry(0.3, 0.11, 0.11);
    const head = new THREE.Mesh(headGeo, stoneMat);
    head.position.set(0, 0, 0.2);
    addInkOutline(head, 1.06);
    hammerGroup.add(head);

    toolSlot.add(hammerGroup);
  } else if (job === 'potter') {
    // Pedaço de argila sendo moldado nas mãos.
    const clayGroup = new THREE.Group();
    const lumpGeo = new THREE.SphereGeometry(0.14, 14, 12);
    const lump = new THREE.Mesh(lumpGeo, clayMat);
    lump.position.set(0, 0.02, 0.14);
    lump.scale.set(1, 0.82, 1);
    addInkOutline(lump, 1.05);
    clayGroup.add(lump);

    const ribGeo = new THREE.BoxGeometry(0.16, 0.03, 0.1);
    const rib = new THREE.Mesh(ribGeo, woodMat);
    rib.position.set(0.1, 0.1, 0.14);
    rib.rotation.z = -0.5;
    clayGroup.add(rib);

    toolSlot.add(clayGroup);
  } else if (job === 'guard') {
    // Spear & Round Shield
    const guardGroup = new THREE.Group();
    // Tall spear
    const shaftGeo = new THREE.CylinderGeometry(0.02, 0.02, 1.4, 8);
    const shaft = new THREE.Mesh(shaftGeo, woodMat);
    shaft.position.y = 0.4;
    guardGroup.add(shaft);

    const tipGeo = new THREE.ConeGeometry(0.05, 0.2, 8);
    const tip = new THREE.Mesh(tipGeo, stoneMat);
    tip.position.y = 1.15;
    guardGroup.add(tip);

    // Round wooden shield on arm
    const shieldGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.04, 16);
    const shield = new THREE.Mesh(shieldGeo, woodMat);
    shield.position.set(-0.15, 0.1, 0.1);
    shield.rotation.z = Math.PI / 2;
    guardGroup.add(shield);

    toolSlot.add(guardGroup);
  } else if (job === 'elder') {
    // Cuneiform Clay Tablet
    const tabletGroup = new THREE.Group();
    const tabGeo = new THREE.BoxGeometry(0.24, 0.32, 0.04);
    const tablet = new THREE.Mesh(tabGeo, clayMat);
    tablet.rotation.x = Math.PI / 3;
    tabletGroup.add(tablet);

    toolSlot.add(tabletGroup);
  }
}
