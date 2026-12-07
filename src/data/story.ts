/**
 * story.ts — A história da Vila Ancestral.
 *
 * A narrativa é simples de propósito: dois aldeões, um vale fértil e um
 * sonho que atravessa quatro eras. Cada era tem um objetivo claro que
 * aproxima a vila do Grande Zigurate; cumprir o objetivo rende
 * conhecimento e fica registrado na crônica da vila.
 */

export const INTRO_STORY = {
  title: 'A Chegada ao Vale',
  subtitle: 'Primavera, Ano 1 — o começo de tudo',
  paragraphs: [
    'Enki e Inanna caminharam por muitas luas até encontrar este vale. O rio corre manso entre as colinas, o trigo selvagem balança ao vento e a terra, pisada pela primeira vez, parece prometer fartura.',
    'Eles não trouxeram nada além de duas foices de sílex, um punhado de sementes e uma promessa feita ao redor da primeira fogueira: aqui, erguerão uma vila que há de durar mais que eles.',
    'Você é o Líder da Vila. Cada decisão — quem planta, quem corta madeira, o que pesquisar, o que construir — escreve o próximo capítulo dessa história. Se a vila sobreviver às estações, ao inverno e à fome, um dia o Grande Zigurate tocará o céu.',
  ],
};

export interface EraObjective {
  id: string;
  era: number;
  title: string;
  description: string;
  /** Texto curto do progresso atual, ex.: "2/4 aldeões". */
  progressHint: string;
}

export const ERA_OBJECTIVES: EraObjective[] = [
  {
    id: 'era1_roots',
    era: 1,
    title: 'Primeiras Raízes',
    description:
      'Uma vila não é feita de dois aldeões. Acolha novos viajantes até a vila ter 4 aldeões e prove que o vale pode sustentar uma comunidade.',
    progressHint: 'aldeões na vila',
  },
  {
    id: 'era2_bread_water',
    era: 2,
    title: 'Água e Pão',
    description:
      'Com o poço, os campos nunca mais passam sede; com a moenda, o trigo vira farinha. Construa o Poço Circular e os Almofarizes & Moenda de Grãos.',
    progressHint: 'poço e moenda construídos',
  },
  {
    id: 'era3_longhouse',
    era: 3,
    title: 'A Casa de Todos',
    description:
      'A vila cresceu e precisa de um coração: a Casa Longa, onde os anciãos se reúnem, as tarefas são distribuídas e as decisões são tomadas em comum.',
    progressHint: 'Casa Longa construída',
  },
  {
    id: 'era4_ziggurat',
    era: 4,
    title: 'Tocar o Céu',
    description:
      'O sonho da primeira fogueira: erguer o Grande Zigurate, terraço por terraço, até que ele toque as nuvens e a vila se torne lenda.',
    progressHint: 'Grande Zigurate construído',
  },
];

/** Conhecimento concedido ao cumprir um objetivo de era. */
export const ERA_OBJECTIVE_KNOWLEDGE_REWARD = 15;
