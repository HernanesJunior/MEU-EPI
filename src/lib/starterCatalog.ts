export interface StarterEpiSeed {
  id: string;
  name: string;
  category: string;
  ca: string;
  sizes: string[];
  maxQuantity: number;
  recommendedForPowderCoating: boolean;
  description: string;
  imageUrl: string;
}

export const HERO_WORKSHOP_IMAGE = '/src/assets/images/epi_workshop_hero_1795905178276.jpg';

export const EPI_IMAGE_OPTIONS = [
  {
    label: 'Respirador Semifacial',
    url: '/src/assets/images/epi_respirator_pff2_1795892656209.jpg',
  },
  {
    label: 'Capacete de proteção',
    url: '/src/assets/images/epi_helmet_visor_1795892657352.jpg',
  },
  {
    label: 'Luvas de Proteção',
    url: '/src/assets/images/epi_gloves_nitrile_1795892656841.jpg',
  },
  {
    label: 'Macacão + Óculos Ampla Visão',
    url: '/src/assets/images/epi_coverall_tyvek_1795892657142.jpg',
  },
  {
    label: 'Botina de Segurança',
    url: '/src/assets/images/epi_safety_boots_1795892658540.jpg',
  },
  {
    label: 'Ícone Técnico Padrão',
    url: '',
  },
  {
    label: 'Imagem personalizada (URL)',
    url: 'custom',
  },
];

export const EPI_CATEGORIES = [
  'Proteção Respiratória',
  'Proteção Corporal',
  'Proteção Visual',
  'Proteção das Mãos',
  'Proteção da Cabeça',
  'Proteção dos Pés',
  'Proteção Auditiva',
];

export const STARTER_EPI_CATALOG: StarterEpiSeed[] = [
  {
    id: 'epi_respirador_p2',
    name: 'Respirador Semifacial P2/PFF2 Duplo Filtro',
    category: 'Proteção Respiratória',
    ca: '',
    sizes: ['P', 'M', 'G'],
    maxQuantity: 2,
    recommendedForPowderCoating: true,
    description:
      'Indicado para cabine de pintura eletrostática a pó, com vedação facial em silicone e filtros contra particulados finos.',
    imageUrl: '/src/assets/images/epi_respirator_pff2_1795892656209.jpg',
  },
  {
    id: 'epi_macacao_tyvek',
    name: 'Macacão de Segurança Antiestático com Capuz',
    category: 'Proteção Corporal',
    ca: '',
    sizes: ['P', 'M', 'G', 'GG', 'XG'],
    maxQuantity: 3,
    recommendedForPowderCoating: true,
    description:
      'Barreira contra partículas secas de tinta em pó e poeiras industriais, com elástico nos punhos e tornozelos.',
    imageUrl: '/src/assets/images/epi_coverall_tyvek_1795892657142.jpg',
  },
  {
    id: 'epi_luva_nitrilica',
    name: 'Luva Tátil Antiestática com Punho Reforçado',
    category: 'Proteção das Mãos',
    ca: '',
    sizes: ['P', 'M', 'G', 'GG'],
    maxQuantity: 4,
    recommendedForPowderCoating: true,
    description:
      'Alta sensibilidade para manuseio de peças metálicas, pistolas de pintura a pó e resistência mecânica à abrasão.',
    imageUrl: '/src/assets/images/epi_gloves_nitrile_1795892656841.jpg',
  },
  {
    id: 'epi_capacete_visor',
    name: 'Capacete Industrial com Visor Facial Policarbonato',
    category: 'Proteção da Cabeça',
    ca: '',
    sizes: ['Único'],
    maxQuantity: 1,
    recommendedForPowderCoating: false,
    description:
      'Casco em polietileno de alta densidade com suspensão catraca e visor transparente articulado contra impactos e respingos.',
    imageUrl: '/src/assets/images/epi_helmet_visor_1795892657352.jpg',
  },
  {
    id: 'epi_botina_composite',
    name: 'Botina de Segurança Biqueira Composite',
    category: 'Proteção dos Pés',
    ca: '',
    sizes: ['37', '38', '39', '40', '41', '42', '43', '44'],
    maxQuantity: 1,
    recommendedForPowderCoating: true,
    description:
      'Calçado isolante elétrico com biqueira em composite e solado bidensidade antiderrapante para áreas de pintura e serralheria.',
    imageUrl: '/src/assets/images/epi_safety_boots_1795892658540.jpg',
  },
  {
    id: 'epi_abafador_concha',
    name: 'Protetor Auditivo Tipo Concha 24 dB',
    category: 'Proteção Auditiva',
    ca: '',
    sizes: ['Único'],
    maxQuantity: 2,
    recommendedForPowderCoating: false,
    description:
      'Atenuação de ruído contínua para áreas de jateamento, compressores e exaustores de cabine.',
    imageUrl: '',
  },
];
