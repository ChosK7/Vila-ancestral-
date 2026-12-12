import { Building, DailyMission, EraInfo, GameEvent, GameState, Technology, Villager } from '../types/game';

export const ERAS_INFO: Record<number, EraInfo> = {
  1: {
    id: 1,
    name: 'Era 1: Primeiros Passos & Coleta',
    subtitle: 'Nômades Sedentarizados no Vale Fértil',
    description: 'Dois aldeões começam a semear e colher os primeiros grãos silvestres de trigo sob cabanas rústicas de palha.',
    bgPalette: {
      sky: '#95B8C2',
      hills: '#D4C499',
      fields: '#E8B953',
      accent: '#8C5A32',
    },
    requiredTechsCount: 3,
  },
  2: {
    id: 2,
    name: 'Era 2: Aldeia Circular de Pedra',
    subtitle: 'Assentamento Neolítico e Moagem',
    description: 'A comunidade ergue cabanas circulares de alvenaria seca, cava poços de água e mói grãos em almofarizes de pedra.',
    bgPalette: {
      sky: '#8FB4C4',
      hills: '#CBB88B',
      fields: '#E2AC44',
      accent: '#6E4C2C',
    },
    requiredTechsCount: 6,
  },
  3: {
    id: 3,
    name: 'Era 3: Idade do Bronze & Divisão do Trabalho',
    subtitle: 'A Grande Casa Comunitária e Organização Social',
    description: 'A vila floresce com uma Casa Longa central. Especialização total: trabalhadores no campo, guardas, anciãos planejadores e distribuidores de comida.',
    bgPalette: {
      sky: '#E3C185',
      hills: '#BA9863',
      fields: '#D89938',
      accent: '#473A2B',
    },
    requiredTechsCount: 9,
  },
  4: {
    id: 4,
    name: 'Era 4: Cidadela Fortificada & O Grande Zigurate',
    subtitle: 'Metrópole Ancestral do Crescente Fértil',
    description: 'Muralhas ciclópicas de pedra protegem milhares de cidadãos, enquanto guindastes e centenas de trabalhadores erguem o monumental Zigurate ao céu.',
    bgPalette: {
      sky: '#D6A66C',
      hills: '#AC7F4F',
      fields: '#CC872E',
      accent: '#332418',
    },
    requiredTechsCount: 12,
  },
};

export const INITIAL_VILLAGERS: Villager[] = [
  {
    id: 'vil-1',
    name: 'Enki',
    gender: 'male',
    tunicColor: '#8C5A32', // brown tunic like in image 1
    hairStyle: 'spiky',
    job: 'farmer',
    morale: 85,
    health: 100,
    maxHealth: 100,
    isFed: true,
    workStart: 6.0,
    workEnd: 17.0,
    isWorking: false,
    trait: {
      name: 'Mãos Calejadas',
      description: '+25% de produção como Agricultor',
      bonusJob: 'farmer',
      multiplier: 1.25,
    },
  },
  {
    id: 'vil-2',
    name: 'Inanna',
    gender: 'female',
    tunicColor: '#4A7C8E', // blue tunic like in image 1
    hairStyle: 'wavy',
    job: 'lumberjack',
    morale: 85,
    health: 100,
    maxHealth: 100,
    isFed: true,
    workStart: 7.0,
    workEnd: 16.0,
    isWorking: false,
    trait: {
      name: 'Voz da Sabedoria',
      description: '+25% de produção como Anciã',
      bonusJob: 'elder',
      multiplier: 1.25,
    },
  },
];

export const INITIAL_DAILY_MISSIONS: DailyMission[] = [
  {
    id: 'mission-food-1',
    title: 'Sustento dos Primeiros Colonos',
    description: 'Acumule 15 feixes de Trigo para nutrir os aldeões sem risco de fome.',
    category: 'food',
    target: 15,
    progress: 0,
    rewardText: '+30 XP, +10 Conhecimento',
    rewardXP: 30,
    rewardKnowledge: 10,
    completed: false,
    claimed: false,
  },
  {
    id: 'mission-wood-1',
    title: 'Reserva Madeireira para Abrigos',
    description: 'Derrube troncos e atinja 6 de Madeira para preparar novas construções.',
    category: 'wood',
    target: 6,
    progress: 0,
    rewardText: '+35 XP, Desbloqueia Construtor 🔨',
    rewardXP: 35,
    unlockJob: 'builder',
    completed: false,
    claimed: false,
  },
  {
    id: 'mission-stone-1',
    title: 'Mineração Primária',
    description: 'Extraia 4 blocos de Pedra pura da encosta rochosa.',
    category: 'stone',
    target: 4,
    progress: 0,
    rewardText: '+40 XP, +15 Conhecimento',
    rewardXP: 40,
    rewardKnowledge: 15,
    completed: false,
    claimed: false,
  },
];

// Custos no modelo de ritmo de 30h aprovado por Carlos em
// 2026-12-12 (600 dias de jogo até a fase 10): as construções
// grandes escalam para o arco longo, combinando com a coleta por
// aldeão/dia por ferramenta (pedra 3, polida 4, cobre 7, bronze
// 10, ferro 14). A cabana mantém 20 madeiras — é a meta da fase 2.
export const INITIAL_BUILDINGS: Record<string, Building> = {
  // Moradias
  hut: {
    id: 'hut',
    name: 'Cabana de Palha',
    description: 'Abrigo rústico feito de estacas de madeira e esteiras trançadas. Aumenta a capacidade da vila.',
    category: 'housing',
    cost: { wood: 20 },
    requiredEra: 1,
    // Abertura (Fase 4): a vila começa sem nada — nem cabana. A primeira
    // cabana é construída pelo jogador depois da primeira fogueira.
    count: 0,
    housingCap: 2,
    benefitsDescription: '+2 Vagas para aldeões',
    icon: 'hut',
    constructionTurnsTotal: 1,
    constructionTurnsLeft: 0,
  },
  stone_dwelling: {
    id: 'stone_dwelling',
    name: 'Casa Circular de Pedra',
    description: 'Habitação resistente de blocos de calcário seco com teto de colmo espesso. Dá conforto e estabilidade térmica.',
    category: 'housing',
    cost: { wood: 40, stone: 50 },
    requiredEra: 2,
    requiredTech: 'circular_masonry',
    count: 0,
    housingCap: 3,
    benefitsDescription: '+3 Vagas para aldeões, +5% moral na vila',
    icon: 'round_house',
    constructionTurnsTotal: 2,
    constructionTurnsLeft: 0,
  },
  longhouse: {
    id: 'longhouse',
    name: 'Casa Longa Comunitária',
    description: 'Sede central da vila onde anciãos se reúnem com mapas e as tarefas são formalmente distribuídas.',
    category: 'housing',
    cost: { wood: 120, stone: 90, clay: 50 },
    requiredEra: 3,
    requiredTech: 'division_of_labor',
    count: 0,
    maxCount: 1,
    housingCap: 6,
    benefitsDescription: '+6 Vagas, +1 de bônus em todas as tarefas da vila',
    icon: 'longhouse',
    constructionTurnsTotal: 3,
    constructionTurnsLeft: 0,
  },
  adobe_district: {
    id: 'adobe_district',
    name: 'Complexo Residencial de Adobe',
    description: 'Bairro planejado de casas de tijolos cozidos com terraços e pátios internos.',
    category: 'housing',
    cost: { wood: 80, stone: 160, clay: 140 },
    requiredEra: 4,
    requiredTech: 'urban_planning',
    count: 0,
    housingCap: 10,
    benefitsDescription: '+10 Vagas para novos cidadãos',
    icon: 'city_dwellings',
    constructionTurnsTotal: 4,
    constructionTurnsLeft: 0,
  },

  // Produção e Utilidade
  granary: {
    id: 'granary',
    name: 'Silo & Celeiro de Grãos',
    description: 'Estrutura elevada que protege feixes de trigo colhidos contra roedores e umidade.',
    category: 'production',
    cost: { wood: 50, stone: 30 },
    requiredEra: 1,
    requiredTech: 'basketry',
    count: 0,
    benefitsDescription: '+200 capacidade de alimentos, +150 de madeira, pedra e argila; previne perdas',
    icon: 'granary',
    constructionTurnsTotal: 1,
    constructionTurnsLeft: 0,
  },
  grain_grinding: {
    id: 'grain_grinding',
    name: 'Almofarizes & Moenda de Grãos',
    description: 'Estações de pedra onde farinha fina é pilada diariamente. Multiplica o valor calórico do trigo.',
    category: 'production',
    cost: { stone: 60 },
    requiredEra: 2,
    requiredTech: 'mortar_pestle',
    count: 0,
    benefitsDescription: 'Reduz o consumo de trigo da vila em 20%',
    icon: 'grinding',
    constructionTurnsTotal: 2,
    constructionTurnsLeft: 0,
  },
  village_well: {
    id: 'village_well',
    name: 'Poço Circular de Água Fresca',
    description: 'Poço profundo revestido de pedras que irriga os campos próximos e sacia a sede da aldeia.',
    category: 'production',
    cost: { wood: 30, stone: 70 },
    requiredEra: 2,
    requiredTech: 'basic_irrigation',
    count: 0,
    benefitsDescription: '+25% de colheita de trigo por agricultor',
    icon: 'well',
    constructionTurnsTotal: 2,
    constructionTurnsLeft: 0,
  },
  cooking_pit: {
    id: 'cooking_pit',
    name: 'Fossa de Cozimento & Caldeirão',
    description: 'Círculo de pedras quentes e fogueira comunitária onde o pão e sopas quentes são partilhados.',
    category: 'production',
    cost: { wood: 40, stone: 50 },
    requiredEra: 2,
    requiredTech: 'circular_masonry',
    count: 0,
    maxCount: 2,
    benefitsDescription: '+15 Moral para todos os aldeões e saúde elevada',
    icon: 'cooking_pit',
    constructionTurnsTotal: 1,
    constructionTurnsLeft: 0,
  },
  pottery_kiln: {
    id: 'pottery_kiln',
    name: 'Olaria & Forno de Argila',
    description: 'Forno de alta temperatura para cozer vasos de armazenamento, telhas e tijolos de argila.',
    category: 'production',
    cost: { wood: 60, clay: 60 },
    requiredEra: 2,
    requiredTech: 'pottery',
    count: 0,
    benefitsDescription: 'Desbloqueia produção refinada de Argila (+50%) e tábuas duráveis',
    icon: 'kiln',
    constructionTurnsTotal: 2,
    constructionTurnsLeft: 0,
  },
  scribal_school: {
    id: 'scribal_school',
    name: 'Escola de Escribas & Registros',
    description: 'Local onde escribas talham marcas em tábuas de argila úmida para registrar estoques e astronomia.',
    category: 'production',
    cost: { wood: 60, stone: 60, clay: 90 },
    requiredEra: 3,
    requiredTech: 'clay_tablets',
    count: 0,
    benefitsDescription: 'Dobra a produção de Conhecimento gerada por Anciãos',
    icon: 'tablets',
    constructionTurnsTotal: 2,
    constructionTurnsLeft: 0,
  },

  // Defesa e Monumentos
  stone_wall: {
    id: 'stone_wall',
    name: 'Muralhas Ciclópicas e Portão',
    description: 'Muralhas maciças de blocos talhados com andaimes de madeira e guaritas com arqueiros.',
    category: 'defense',
    cost: { wood: 120, stone: 220 },
    requiredEra: 3,
    requiredTech: 'stone_fortifications',
    count: 0,
    benefitsDescription: '+50 Pontos de Defesa da Vila; elimina ataques de salteadores',
    icon: 'walls',
    constructionTurnsTotal: 3,
    constructionTurnsLeft: 0,
  },
  crane_scaffolding: {
    id: 'crane_scaffolding',
    name: 'Guindastes e Roldanas de Madeira',
    description: 'Engenhosas vigas e roldanas de corda que içam blocos de várias toneladas com facilidade.',
    category: 'production',
    cost: { wood: 120, stone: 60, clay: 40 },
    requiredEra: 4,
    requiredTech: 'pulleys_cranes',
    count: 0,
    maxCount: 1,
    benefitsDescription: 'Dobra a velocidade de construção de todos os projetos',
    icon: 'crane',
    constructionTurnsTotal: 2,
    constructionTurnsLeft: 0,
  },
  ziggurat: {
    id: 'ziggurat',
    name: 'O Grande Zigurate (Maravilha)',
    description: 'Pirâmide monumental em terraços que toca as nuvens. O ápice da civilização e da glória da sua cidade!',
    category: 'wonder',
    cost: { wood: 400, stone: 800, clay: 600, knowledge: 300 },
    requiredEra: 4,
    requiredTech: 'monumental_architecture',
    count: 0,
    maxCount: 1,
    benefitsDescription: 'Construa os 4 terraços para coroar a vitória suprema da sua Civilização!',
    icon: 'ziggurat',
    constructionTurnsTotal: 6,
    constructionTurnsLeft: 0,
  },
};

export const INITIAL_TECHNOLOGIES: Record<string, Technology> = {
  // Era 1
  curved_sickles: {
    id: 'curved_sickles',
    name: 'Foices Curvas de Sílex',
    description: 'Lâminas curvas de sílex polido com cabos de madeira para ceifar grandes feixes de trigo rapidamente.',
    era: 1,
    cost: 15,
    prerequisites: [],
    unlocked: false,
    effectDescription: '+35% na colheita de trigo por trabalhador',
    icon: '🌾',
  },
  basketry: {
    id: 'basketry',
    name: 'Cestaria e Fibras Trançadas',
    description: 'Cestas leves de vime para transportar grãos e armazenar sementes secas. Desbloqueia o Celeiro.',
    era: 1,
    cost: 20,
    prerequisites: ['curved_sickles'],
    unlocked: false,
    effectDescription: 'Desbloqueia construção de Silos de Grãos e +2 capacidade de carga',
    icon: '🧺',
  },
  mortar_pestle: {
    id: 'mortar_pestle',
    name: 'Almofarizes & Pilões de Pedra',
    description: 'Pesadas bacias de basalto para triturar trigo em farinha fina.',
    era: 1,
    cost: 25,
    prerequisites: ['basketry'],
    unlocked: false,
    effectDescription: 'Desbloqueia a Moagem de Grãos, diminuindo consumo de trigo',
    icon: '🪨',
  },

  // Era 2
  circular_masonry: {
    id: 'circular_masonry',
    name: 'Alvenaria Circular de Pedra',
    description: 'Técnica de encaixar pedras de campo em anéis circulares resistentes contra o vento.',
    era: 2,
    cost: 35,
    prerequisites: ['mortar_pestle'],
    unlocked: false,
    effectDescription: 'Desbloqueia Casas Circulares de Pedra e Fossas de Cozimento',
    icon: '🛖',
  },
  basic_irrigation: {
    id: 'basic_irrigation',
    name: 'Poços & Canais Básicos',
    description: 'Valas de terra batida para direcionar a água do rio e poços até as lavouras.',
    era: 2,
    cost: 45,
    prerequisites: ['circular_masonry'],
    unlocked: false,
    effectDescription: 'Desbloqueia o Poço Circular (+25% produção agrícola)',
    icon: '💧',
  },
  pottery: {
    id: 'pottery',
    name: 'Olaria & Cerâmica Queimada',
    description: 'Modelagem de vasos impermeáveis para óleo, grãos e água fresca.',
    era: 2,
    cost: 50,
    prerequisites: ['circular_masonry'],
    unlocked: false,
    effectDescription: 'Desbloqueia extração de Argila e Forno de Olaria',
    icon: '🏺',
  },

  // Era 3
  clay_tablets: {
    id: 'clay_tablets',
    name: 'Tábuas de Argila & Contabilidade',
    description: 'Registros contábeis com marcas de estilete em argila úmida. O nascimento da escrita!',
    era: 3,
    cost: 65,
    prerequisites: ['pottery'],
    unlocked: false,
    effectDescription: 'Desbloqueia Escola de Escribas; Anciãos geram +100% Conhecimento',
    icon: '📋',
  },
  division_of_labor: {
    id: 'division_of_labor',
    name: 'Divisão Formal do Trabalho',
    description: 'Especialização em castas: Trabalhadores braçais, Guardas com escudos, Planejadores e Distribuidores.',
    era: 3,
    cost: 75,
    prerequisites: ['clay_tablets'],
    unlocked: false,
    effectDescription: 'Desbloqueia a Casa Longa Comunitária e bônus de sinergia entre ofícios',
    icon: '🏛️',
  },
  stone_fortifications: {
    id: 'stone_fortifications',
    name: 'Fortificação de Pedra Ciclópica',
    description: 'Muralhas defensivas com ameias e portões reforçados.',
    era: 3,
    cost: 85,
    prerequisites: ['division_of_labor'],
    unlocked: false,
    effectDescription: 'Desbloqueia Muralha de Pedra e posto de Guarda',
    icon: '🛡️',
  },

  // Era 4
  pulleys_cranes: {
    id: 'pulleys_cranes',
    name: 'Polias & Roldanas Monumentais',
    description: 'Mecanismos de tração com cordas para elevar blocos maciços a dezenas de metros de altura.',
    era: 4,
    cost: 110,
    prerequisites: ['stone_fortifications'],
    unlocked: false,
    effectDescription: 'Desbloqueia Guindastes de Madeira (+100% velocidade construtiva)',
    icon: '🏗️',
  },
  urban_planning: {
    id: 'urban_planning',
    name: 'Urbanismo em Quadras & Drenagem',
    description: 'Ruas alinhadas com calçadas de tijolo e esgoto primitivo para milhares de habitantes.',
    era: 4,
    cost: 125,
    prerequisites: ['pulleys_cranes'],
    unlocked: false,
    effectDescription: 'Desbloqueia Bairros Residenciais de Adobe (+10 população)',
    icon: '🏙️',
  },
  monumental_architecture: {
    id: 'monumental_architecture',
    name: 'Arquitetura Sagrada do Zigurate',
    description: 'Cálculos matemáticos e alinhamento celestial para erguer templos escalonados que tocam os deuses.',
    era: 4,
    cost: 160,
    prerequisites: ['urban_planning'],
    unlocked: false,
    effectDescription: 'Desbloqueia a construção do Grande Zigurate (Condição de Vitória)',
    icon: '🌟',
  },
};

export const RANDOM_EVENTS: GameEvent[] = [
  {
    id: 'bountiful_rain',
    title: 'Chuvas Benfazejas da Estação',
    description: 'Nuvens carregadas regaram os campos e as brotações de trigo cresceram vigorosas!',
    imageTheme: 'rain',
    options: [
      {
        text: 'Abençoar a colheita',
        effectText: '+20 Trigo para os celeiros',
        action: (state) => ({
          resources: {
            ...state.resources,
            food: state.resources.food + 20,
          },
        }),
      },
      {
        text: 'Celebrar com uma festa da colheita',
        effectText: 'Gasta 5 Trigo; +20 Moral na vila',
        action: (state) => ({
          resources: {
            ...state.resources,
            food: Math.max(0, state.resources.food - 5),
          },
          villagers: state.villagers.map((v) => ({ ...v, morale: Math.min(100, v.morale + 20) })),
        }),
      },
    ],
  },
  {
    id: 'wandering_family',
    title: 'Viajantes Nômades no Horizonte',
    description: 'Uma família de nômades cansados avistou sua fogueira e pede abrigo e alimento.',
    imageTheme: 'wanderers',
    options: [
      {
        text: 'Oferecer trigo e convidá-los a ficar',
        effectText: 'Gasta 15 Trigo; Recruta 1 novo Aldeão (se houver vaga na moradia)',
        action: (state) => {
          const housingCap = Object.values(state.buildings).reduce((acc, b) => acc + (b.housingCap || 0) * b.count, 0);
          if (state.villagers.length >= housingCap || state.resources.food < 15) {
            return {
              resources: {
                ...state.resources,
                food: Math.max(0, state.resources.food - 5),
              },
            };
          }

          const newVillager: Villager = {
            id: `vil-${Date.now()}`,
            name: ['Dara', 'Tariq', 'Zaid', 'Ninsun', 'Kish', 'Urba'][Math.floor(Math.random() * 6)],
            gender: Math.random() > 0.5 ? 'male' : 'female',
            tunicColor: ['#7A9A60', '#A66B38', '#5E748B', '#B8860B'][Math.floor(Math.random() * 4)],
            hairStyle: ['side', 'spiky', 'wavy'][Math.floor(Math.random() * 3)] as any,
            job: 'idle',
            morale: 85,
            health: 100,
            maxHealth: 100,
            isFed: true,
            workStart: 7.0,
            workEnd: 17.0,
            isWorking: false,
            trait: {
              name: 'Trabalhador Dedicado',
              description: 'Gera recursos com 10% mais eficiência',
              multiplier: 1.1,
            },
          };

          return {
            resources: {
              ...state.resources,
              food: state.resources.food - 15,
            },
            villagers: [...state.villagers, newVillager],
          };
        },
      },
      {
        text: 'Apenas compartilhar uma refeição e desejar boa viagem',
        effectText: 'Gasta 5 Trigo; +5 Moral',
        action: (state) => ({
          resources: {
            ...state.resources,
            food: Math.max(0, state.resources.food - 5),
          },
          villagers: state.villagers.map((v) => ({ ...v, morale: Math.min(100, v.morale + 5) })),
        }),
      },
    ],
  },
  {
    id: 'clay_deposit',
    title: 'Descoberta de Barro Nobre no Leito do Rio',
    description: 'Ao cavar próximo à curva do rio, seus aldeões encontraram uma camada abundante de argila plástica excelente.',
    imageTheme: 'harvest',
    options: [
      {
        text: 'Recolher e moldar potes',
        effectText: '+25 Argila para a vila',
        action: (state) => ({
          resources: {
            ...state.resources,
            clay: state.resources.clay + 25,
          },
        }),
      },
      {
        text: 'Vender o barro aos mercadores do rio',
        effectText: 'Em vez da argila, +25 Madeira',
        action: (state) => ({
          resources: {
            ...state.resources,
            wood: state.resources.wood + 25,
          },
        }),
      },
    ],
  },
  {
    id: 'wild_beasts',
    title: 'Lobos e Predadores Noturnos',
    description: 'Predadores rondaram as cabanas durante a noite buscando roubar carcaças e grãos.',
    imageTheme: 'scout',
    options: [
      {
        text: 'Nossos guardas empunham lanças e tochas',
        effectText: 'Com guarda ou muralha: +10 Moral. Sem defesa: -10 Trigo e -10 Moral.',
        action: (state) => {
          const guardsCount = state.villagers.filter((v) => v.job === 'guard').length;
          if (guardsCount > 0 || (state.buildings.stone_wall && state.buildings.stone_wall.count > 0)) {
            return {
              villagers: state.villagers.map((v) => ({ ...v, morale: Math.min(100, v.morale + 10) })),
            };
          } else {
            return {
              resources: {
                ...state.resources,
                food: Math.max(0, state.resources.food - 10),
              },
              villagers: state.villagers.map((v) => ({ ...v, morale: Math.max(20, v.morale - 10) })),
            };
          }
        },
      },
      {
        text: 'Apagar a fogueira e esperar em silêncio',
        effectText: 'Gasta 5 Trigo em oferendas; sem confronto e sem perdas maiores',
        action: (state) => ({
          resources: {
            ...state.resources,
            food: Math.max(0, state.resources.food - 5),
          },
        }),
      },
    ],
  },
  {
    id: 'star_observation',
    title: 'Alinhamento Celestial Revelador',
    description: 'Na escuridão da noite no vale fértil, os anciãos notaram um padrão nas estrelas que dita o ciclo exato das cheias do rio.',
    imageTheme: 'harvest',
    options: [
      {
        text: 'Gravar as constelações em pedra',
        effectText: '+20 Conhecimento ancestral',
        action: (state) => ({
          resources: {
            ...state.resources,
            knowledge: state.resources.knowledge + 20,
          },
        }),
      },
      {
        text: 'Ensinar o céu aos jovens da vila',
        effectText: '+10 Conhecimento e +10 Moral',
        action: (state) => ({
          resources: {
            ...state.resources,
            knowledge: state.resources.knowledge + 10,
          },
          villagers: state.villagers.map((v) => ({ ...v, morale: Math.min(100, v.morale + 10) })),
        }),
      },
    ],
  },
  {
    id: 'river_trader',
    title: 'Mercador do Rio com Carga de Grãos',
    description: 'Um mercador atracou sua canoa na margem com sacos de trigo e ofereceu troca: madeira boa por comida, ou argila por saber.',
    imageTheme: 'trader',
    options: [
      {
        text: 'Trocar madeira por trigo',
        effectText: 'Gasta até 20 Madeira; +30 Trigo (proporcional ao pago)',
        action: (state) => {
          const paid = Math.min(20, state.resources.wood);
          return {
            resources: {
              ...state.resources,
              wood: state.resources.wood - paid,
              food: state.resources.food + Math.round(paid * 1.5),
            },
          };
        },
      },
      {
        text: 'Trocar argila por conhecimento',
        effectText: 'Gasta até 10 Argila; +15 Conhecimento (proporcional ao pago)',
        action: (state) => {
          const paid = Math.min(10, state.resources.clay);
          return {
            resources: {
              ...state.resources,
              clay: state.resources.clay - paid,
              knowledge: state.resources.knowledge + Math.round(paid * 1.5),
            },
          };
        },
      },
    ],
  },
  {
    id: 'drought',
    title: 'Seca no Vale',
    description: 'O rio baixou e o sol castiga os campos. Os celeiros têm trigo, mas cada decisão agora pesa: racionar e aguentar, ou abrir os estoques e manter o ânimo da vila.',
    imageTheme: 'scout',
    options: [
      {
        text: 'Racionar água e comida',
        effectText: 'Nada é gasto; -10 Moral na vila',
        action: (state) => ({
          villagers: state.villagers.map((v) => ({ ...v, morale: Math.max(20, v.morale - 10) })),
        }),
      },
      {
        text: 'Abrir os celeiros para todos',
        effectText: 'Gasta até 15 Trigo; +1 Moral por trigo partilhado',
        action: (state) => {
          const shared = Math.min(15, state.resources.food);
          return {
            resources: {
              ...state.resources,
              food: state.resources.food - shared,
            },
            villagers: state.villagers.map((v) => ({
              ...v,
              morale: Math.min(100, v.morale + shared),
            })),
          };
        },
      },
    ],
  },
];

/**
 * Evento roteirizado da primeira noite (Fase 4 — abertura). Não é sorteio:
 * dispara uma única vez, na noite do dia 1, se a fogueira estiver acesa.
 * Sem a fogueira, a noite 1 termina em derrota pelas trevas (ver
 * OpeningSystem.resolveFirstNight), nunca neste evento.
 */
export const FIRST_NIGHT_EVENT: GameEvent = {
  id: 'first_night_eyes',
  title: 'Olhos na Escuridão',
  description:
    'A primeira noite caiu. Da floresta vêm sons de animais, galhos estalando — e, na escuridão além do círculo de luz, pares de olhos que observam os dois. Não são lobos. Algo desconhecido se move dentro do breu, esperando o fogo fraquejar.',
  imageTheme: 'darkness',
  options: [
    {
      text: 'Manter o fogo alto a noite toda',
      effectText: 'O fogo arde forte; os olhos recuam. +10 Moral',
      action: (state) => ({
        villagers: state.villagers.map((v) => ({
          ...v,
          morale: Math.min(100, v.morale + 10),
        })),
      }),
    },
    {
      text: 'Apagar as brasas e vigiar em silêncio',
      effectText: 'Vocês passam a noite em vigília, de olhos abertos. +10 Conhecimento',
      action: (state) => ({
        resources: {
          ...state.resources,
          knowledge: state.resources.knowledge + 10,
        },
      }),
    },
  ],
};

export const INITIAL_STATE: GameState = {
  playerName: 'Líder da Vila',
  playerNameLocked: false,
  autoAssignIdle: true,
  // Ritmo aprovado: o dia de jogo dura 3 minutos reais, então o dia 1
  // começa às 06:00. Das 06:00 às 21:30 são 15,5 horas de jogo, cerca
  // de 116 segundos reais para recolher as 6 madeiras da fogueira
  // (incluindo os 4 s do acordar). Começar às 15:30 daria só ~45 s.
  gameHour: 6.0,
  isTimePaused: false,
  villageLevel: 1,
  villageXP: 0,
  xpToNextLevel: 100,
  // Abertura (Fase 4): o pedreiro só existe depois que a pedreira é
  // descoberta (nível 2 da vila). No início, só agricultor e lenhador.
  unlockedJobs: ['farmer', 'lumberjack'],
  dailyMissions: INITIAL_DAILY_MISSIONS,
  woodConsumedPerTurn: 1,
  turn: 1,
  year: 1,
  seasonIndex: 0,
  dayOfSeason: 1,
  currentEra: 1,
  resources: {
    // Abertura (Fase 4): a vila começa com o básico — um pouco de comida
    // que os dois carregavam, e mais nada. Madeira, pedra e argila precisam
    // ser recolhidas e exploradas a partir do zero.
    food: 6,
    wood: 0,
    stone: 0,
    clay: 0,
    knowledge: 0,
  },
  maxStorage: {
    food: 200,
    wood: 200,
    stone: 200,
    clay: 200,
  },
  villagers: INITIAL_VILLAGERS,
  buildings: INITIAL_BUILDINGS,
  technologies: INITIAL_TECHNOLOGIES,
  activeEvent: null,
  lastTurnReport: null,
  isGameOver: false,
  soundEnabled: true,
  gameWon: false,
  zigguratStagesCompleted: 0,
  journal: [
    {
      id: 'j-1-0',
      turn: 1,
      year: 1,
      season: 'Primavera',
      text: '🌱 Enki e Inanna acordaram num lugar desconhecido, sem saber como foram parar ali. Antes que a noite caia, precisam de fogo.',
    },
  ],
  completedObjectives: [],
  introSeen: false,
  // Abertura (Fase 4): a primeira fogueira ainda não foi acesa.
  campfireLit: false,
  firstNightResolved: false,
  darknessCinematic: false,
  // O mapa começa selvagem: pedreira e argila ainda não foram descobertas.
  quarryDiscovered: false,
  clayDiscovered: false,
  nightAccelerated: false,
};
