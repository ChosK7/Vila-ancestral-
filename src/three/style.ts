import * as THREE from 'three';

/**
 * Estilo visual do Vila Ancestral (fase de estilo): ilustração plana,
 * traço à mão, paleta de terra — das 10 imagens de referência enviadas
 * por Carlos (cenas de vida neolítica: colheita de trigo, moer grão,
 * tecer, construir muralha, cidade com zigurate).
 *
 * A cena continua em 3D, mas vestida com esse estilo: cores planas de
 * terra, sombreamento em poucos degraus (toon) e contorno escuro
 * estilo traço à mão nos objetos principais. A jogabilidade não muda.
 */
export const EARTH = {
  sand: 0xe8d9b0, // areia / terreno claro
  parchment: 0xf2e8c9, // pergaminho (painéis da interface)
  ochre: 0xc9a227, // ocre / trigo
  wheat: 0xd4a843, // dourado do trigo
  wood: 0x8b6f47, // marrom quente (madeira, túnicas)
  woodDark: 0x5a4128, // marrom escuro (troncos, vigas)
  ink: 0x3d2f1f, // contorno / texto escuro
  inkSoft: 0x4a3a28, // marrom escuro suave
  sage: 0x7a8b6f, // verde sálvia apagado (árvores, relva)
  sageLight: 0x8a9a7b, // verde sálvia claro
  sageDark: 0x55684a, // verde sálvia escuro
  dustyBlue: 0x7a9ba8, // azul empoeirado (céu, água)
  dustyBlueLight: 0x8fa8b5, // azul empoeirado claro
  terracotta: 0xb0714f, // terracota / argila
  stoneWarm: 0x9a8f7a, // pedra quente
  stoneDark: 0x6b5d4c, // pedra escura
  clay: 0xb0714f, // argila
  skin: 0xfffaf0, // cabeça redonda clara dos aldeões
  nightUmber: 0x26211b, // breu da noite (mantém o terror, sem azul frio)
} as const;

/**
 * Mapa de gradiente em 4 degraus para o MeshToonMaterial: o sombreamento
 * vira faixas planas, como na ilustração de referência, em vez do
 * degradê suave do MeshStandardMaterial.
 */
let toonGradientMap: THREE.DataTexture | null = null;
export function getToonGradientMap(): THREE.DataTexture {
  if (!toonGradientMap) {
    const levels = new Uint8Array([96, 150, 205, 255]);
    const tex = new THREE.DataTexture(levels, levels.length, 1, THREE.RedFormat);
    tex.minFilter = THREE.NearestFilter;
    tex.magFilter = THREE.NearestFilter;
    tex.needsUpdate = true;
    toonGradientMap = tex;
  }
  return toonGradientMap;
}

/** Material plano estilo ilustração, na cor de terra indicada. */
export function toon(
  color: number,
  extra: Partial<THREE.MeshToonMaterialParameters> = {}
): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({
    color,
    gradientMap: getToonGradientMap(),
    ...extra,
  });
}

/**
 * Contorno escuro estilo traço à mão (casca invertida): uma cópia da
 * geometria um pouco maior, desenhada só pelo avesso, em tinta escura.
 * Não intercepta raycast (não quebra clique/mover) nem projeta sombra.
 */
const outlineMaterial = new THREE.MeshBasicMaterial({
  color: EARTH.ink,
  side: THREE.BackSide,
});

export function addInkOutline(mesh: THREE.Mesh, scale = 1.045): void {
  const outline = new THREE.Mesh(mesh.geometry, outlineMaterial);
  outline.scale.setScalar(scale);
  outline.castShadow = false;
  outline.receiveShadow = false;
  outline.raycast = () => {};
  mesh.add(outline);
}
