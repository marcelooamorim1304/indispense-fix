import { 
  AdminUser,
  ContractorUser, 
  ProviderUser, 
  ServiceOffering, 
  AvailabilitySlot, 
  ContractJob, 
  ChatMessage, 
  NotificationItem,
  Review 
} from '../types';

export const DEMO_ADMIN: AdminUser = {
  id: 'user-admin-master',
  name: 'Marcelo Amorim',
  email: 'admin@indispensefix.com.br',
  role: 'admin',
  phone: '(14) 99813-0013',
  document: '',
  createdAt: '2025-01-01T08:00:00Z',
  title: 'Administrador Master & Dono da Plataforma',
  department: 'Diretoria Executiva',
  accessLevel: 'master',
};

export const INITIAL_CATEGORIES = [
  { id: 'cat-eletrica', name: 'Elétrica Predial & QGBT', icon: 'Zap', count: 1, desc: 'Quadros QGBT, barramentos, termografia e laudos elétricos NBR 5410 para condomínios' },
  { id: 'cat-hidraulica', name: 'Hidráulica, Barriletes & Bombas de Recalque', icon: 'Droplets', count: 1, desc: 'Barriletes de cobre/PPR, bombas de recalque, prumadas e reservatórios prediais' },
  { id: 'cat-elevadores', name: 'Manutenção e Auditoria de Elevadores', icon: 'ArrowUpDown', count: 1, desc: 'Perícia, auditoria técnica de conservação, cabos de tração e laudo RIA anual' },
  { id: 'cat-cftv', name: 'Portaria Remota, CFTV & Interfonia', icon: 'Camera', count: 1, desc: 'Reconhecimento facial, portaria remota, câmeras IP e interfonia digital' },
  { id: 'cat-fachadas', name: 'Restauração de Fachadas & Impermeabilização', icon: 'Building2', count: 1, desc: 'Teste de percussão, lavagem técnica, impermeabilização de lajes e pastilhas' },
  { id: 'cat-incendio', name: 'Prevenção de Incêndio (AVCB & SPDA)', icon: 'Flame', count: 1, desc: 'Renovação de AVCB, teste de bombas de incêndio, hidrantes e para-raios (SPDA)' },
];

export const DEMO_CONTRACTORS: ContractorUser[] = [
  {
    id: 'user-contractor-1',
    name: 'Carlos Mendes',
    email: 'carlos.mendes@mirantedospinheiros.com.br',
    role: 'contractor',
    phone: '(14) 99812-1100',
    document: '',
    createdAt: '2025-01-15T09:00:00Z',
    condoName: 'Condomínio Edifício Mirante dos Pinheiros',
    condoAddress: 'Av. das Esmeraldas, 820 - Bairro Esmeralda, Marília - SP',
    condoUnits: 144,
    condoBlocks: 2,
    position: 'Síndico(a) Profissional',
    companyGroup: 'Administração Condominial Marília',
    activeUnitId: 'unit-1',
    corporateUnits: [
      {
        id: 'unit-1',
        name: 'Condomínio Edifício Mirante dos Pinheiros',
        type: 'condo_residencial',
        address: 'Av. das Esmeraldas, 820 - Bairro Esmeralda, Marília - SP',
        code: 'PINHEIROS-01'
      },
      {
        id: 'unit-2',
        name: 'Condomínio Residencial Parque das Esmeraldas',
        type: 'condo_casas',
        address: 'Rua das Roseiras, 450 - Bairro Esmeralda, Marília - SP',
        code: 'ESMERALDA-02'
      },
      {
        id: 'unit-3',
        name: 'Condomínio Comercial Esmeralda Corporate',
        type: 'condo_comercial',
        address: 'Av. Tiradentes, 1050 - Centro, Marília - SP',
        code: 'ESMERALDA-03'
      }
    ]
  },
  {
    id: 'user-contractor-2',
    name: 'Mariana Duarte Siqueira',
    email: 'mariana.sindica@residencialjardimdasoliveiras.com.br',
    role: 'contractor',
    phone: '(14) 99740-4321',
    document: '',
    createdAt: '2025-03-10T14:30:00Z',
    condoName: 'Residencial Jardim das Oliveiras',
    condoAddress: 'Rua Bahia, 1450 - Fragata, Marília - SP',
    condoUnits: 180,
    condoBlocks: 3,
    position: 'Síndico(a) Morador',
    companyGroup: 'Gestão Condominial Mirante',
    activeUnitId: 'unit-alpha-1',
    corporateUnits: [
      {
        id: 'unit-alpha-1',
        name: 'Condomínio Edifício Mirante dos Pinheiros',
        type: 'condo_residencial',
        address: 'Av. das Esmeraldas, 820 - Bairro Esmeralda, Marília - SP',
        code: 'PINHEIROS-01'
      },
      {
        id: 'unit-alpha-2',
        name: 'Condomínio Residencial Solar das Palmeiras',
        type: 'condo_casas',
        address: 'Rua das Acácias, 200 - Bairro Cascata, Marília - SP',
        code: 'PALMEIRAS-02'
      }
    ]
  }
];

export const DEMO_PROVIDERS: ProviderUser[] = [
  {
    id: 'user-provider-1',
    name: 'Rafael Nogueira',
    companyName: 'Técnica Demo Elétrica',
    tradeName: 'Técnica Demo Elétrica',
    email: 'eletrica@demo.indispensefix.com.br',
    role: 'provider',
    avatar: 'https://images.unsplash.com/photo-1621905251189-08b45d6a269e?auto=format&fit=crop&w=400&q=80',
    coverImage: 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=800&q=80',
    phone: '(14) 3413-8890',
    document: '',
    createdAt: '2024-11-20T10:00:00Z',
    categories: [
      'Elétrica Predial & QGBT',
      'Hidráulica, Barriletes & Bombas de Recalque',
      'Portaria Remota, CFTV & Interfonia'
    ],
    city: 'Marília',
    state: 'SP',
    rating: 4.8,
    reviewCount: 78,
    completedJobsCount: 74,
    verifiedBadges: {
      creaOrCft: true,
      technicalInsurance: true,
      cnpjActive: true,
      backgroundChecked: true,
    },
    technicalRegistry: 'CREA-SP 5069281726/D',
    bio: 'Equipe multidisciplinar de engenharia predial: manutenção e termografia de quadros QGBT NBR 5410, revisão de barriletes/bombas de recalque e infraestrutura para CFTV/portaria em condomínios de Marília e região.',
    hourlyRateEstimate: 190,
    emergencyAvailable: true,
    portfolio: [
      {
        title: 'Manutenção e Termografia de QGBT',
        image: 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=600&q=80',
        desc: 'Inspeção com câmera termográfica FLIR e reaperto no Condomínio Edifício Mirante dos Pinheiros.',
        tag: 'QGBT & Termografia'
      },
      {
        title: 'Revisão de Barramento e Painel de Proteção',
        image: 'https://images.unsplash.com/photo-1544725176-7c40e5a71c5e?auto=format&fit=crop&w=600&q=80',
        desc: 'Adequação de barramentos e disjuntores em condomínio residencial.',
        tag: 'Painéis Prediais'
      }
    ]
  },
  {
    id: 'user-provider-2',
    name: 'Mestre Gilberto Fonseca',
    companyName: 'Demo Hidráulica',
    tradeName: 'Demo Hidráulica',
    email: 'hidraulica@demo.indispensefix.com.br',
    role: 'provider',
    avatar: 'https://images.unsplash.com/photo-1581578731548-c64695cc6952?auto=format&fit=crop&w=400&q=80',
    coverImage: 'https://images.unsplash.com/photo-1585704032915-c3400ca199e7?auto=format&fit=crop&w=800&q=80',
    phone: '(14) 3432-6677',
    document: '',
    createdAt: '2024-12-05T08:00:00Z',
    categories: [
      'Hidráulica, Barriletes & Bombas de Recalque',
      'Prevenção de Incêndio (AVCB & SPDA)',
      'Elétrica Predial & QGBT'
    ],
    city: 'Marília',
    state: 'SP',
    rating: 4.91,
    reviewCount: 39,
    completedJobsCount: 58,
    verifiedBadges: {
      creaOrCft: true,
      technicalInsurance: true,
      cnpjActive: true,
      backgroundChecked: true,
    },
    technicalRegistry: 'CFT-SP 209841-BR',
    bio: 'Corpo técnico especializado em barriletes de cobre/PPR, bombas de recalque, quadros de comando elétrico e adequação de rede de hidrantes AVCB para condomínios de Marília.',
    hourlyRateEstimate: 170,
    emergencyAvailable: true,
    portfolio: [
      {
        title: 'Substituição de Barrilete em Cobre e PPR',
        image: 'https://images.unsplash.com/photo-1581244277943-fe4a9c777189?auto=format&fit=crop&w=600&q=80',
        desc: 'Reforma da prumada hidráulica e registros esféricos no Condomínio Edifício Mirante dos Pinheiros.',
        tag: 'Barriletes PPR'
      },
      {
        title: 'Automação de Bombas de Recalque',
        image: 'https://images.unsplash.com/photo-1504307651254-35680f356dfd?auto=format&fit=crop&w=600&q=80',
        desc: 'Quadro alternador inteligente com sensores de nível eletrônicos na casa de bombas.',
        tag: 'Bombas de Recalque'
      }
    ]
  },
  {
    id: 'user-provider-3',
    name: 'Arq. Camila Penteado',
    companyName: 'Demo Fachadas & Impermeabilização',
    tradeName: 'Demo Fachadas & Impermeabilização',
    email: 'fachadas@demo.indispensefix.com.br',
    role: 'provider',
    avatar: 'https://images.unsplash.com/photo-1541888946425-d0fbb186156f?auto=format&fit=crop&w=400&q=80',
    coverImage: 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=800&q=80',
    phone: '(14) 3454-2244',
    document: '',
    createdAt: '2025-01-08T11:00:00Z',
    categories: [
      'Restauração de Fachadas & Impermeabilização',
      'Prevenção de Incêndio (AVCB & SPDA)',
      'Hidráulica, Barriletes & Bombas de Recalque'
    ],
    city: 'Marília',
    state: 'SP',
    rating: 4.95,
    reviewCount: 33,
    completedJobsCount: 42,
    verifiedBadges: {
      creaOrCft: true,
      technicalInsurance: true,
      cnpjActive: true,
      backgroundChecked: true,
    },
    technicalRegistry: 'CAU-SP A104928-1',
    bio: 'Engenharia diagnóstica: teste de percussão, lavagem técnica, impermeabilização de lajes/reservatórios e descidas de para-raios (SPDA) por alpinismo industrial em condomínios de Marília.',
    hourlyRateEstimate: 2400,
    emergencyAvailable: false,
    portfolio: [
      {
        title: 'Mapeamento e Teste de Percussão em Fachada',
        image: 'https://images.unsplash.com/photo-1541888946425-d0fbb1861593?auto=format&fit=crop&w=600&q=80',
        desc: 'Vistoria por alpinismo industrial com martelo de teflon e relatório NBR 16747 em torre residencial.',
        tag: 'NBR 16747'
      },
      {
        title: 'Impermeabilização de Cobertura com Manta Asfáltica',
        image: 'https://images.unsplash.com/photo-1503387762-592deb58ef4e?auto=format&fit=crop&w=600&q=80',
        desc: 'Recuperação de laje superior com teste de estanqueidade de 72h e garantia de 5 anos em condomínio.',
        tag: 'Garantia 5 Anos'
      }
    ]
  },
  {
    id: 'user-provider-4',
    name: 'Diego Sanches',
    companyName: 'Demo Segurança & Interfonia',
    tradeName: 'Demo Segurança & Interfonia',
    email: 'seguranca@demo.indispensefix.com.br',
    role: 'provider',
    avatar: 'https://images.unsplash.com/photo-1557597774-9d273605dfa9?auto=format&fit=crop&w=400&q=80',
    coverImage: 'https://images.unsplash.com/photo-1557597774-9d273605dfa9?auto=format&fit=crop&w=800&q=80',
    phone: '(14) 3422-5533',
    document: '',
    createdAt: '2025-02-01T15:00:00Z',
    categories: [
      'Portaria Remota, CFTV & Interfonia',
      'Elétrica Predial & QGBT',
      'Manutenção e Auditoria de Elevadores'
    ],
    city: 'Marília',
    state: 'SP',
    rating: 4.88,
    reviewCount: 35,
    completedJobsCount: 52,
    verifiedBadges: {
      creaOrCft: true,
      technicalInsurance: false,
      cnpjActive: true,
      backgroundChecked: true,
    },
    technicalRegistry: 'CFT-BR 149202',
    bio: 'Integração tecnológica condominial: biometria facial, interfonia IP, controle de clausura, quadros elétricos dedicados e monitoramento de poços/elevadores. Bairro Fragata, Marília.',
    hourlyRateEstimate: 220,
    emergencyAvailable: true,
    portfolio: [
      {
        title: 'Implantação de Portaria Remota e Reconhecimento Facial',
        image: 'https://images.unsplash.com/photo-1558494949-ef010cbdcc31?auto=format&fit=crop&w=600&q=80',
        desc: 'Controle de acesso com leitores biométricos faciais e clausura com nobreak autônomo em condomínio.',
        tag: 'Acesso Facial'
      },
      {
        title: 'Circuito Fechado de Câmeras IP Full HD',
        image: 'https://images.unsplash.com/photo-1563986768609-322da13575f3?auto=format&fit=crop&w=600&q=80',
        desc: 'Monitoramento perimetral com analíticos de inteligência artificial para condomínios fechados.',
        tag: 'CFTV Perimetral'
      }
    ]
  },
  {
    id: 'user-provider-5',
    name: 'Eng. Marcos Vinicius Andrade',
    companyName: 'Demo Prevenção de Incêndio',
    tradeName: 'Demo Prevenção de Incêndio',
    email: 'incendio@demo.indispensefix.com.br',
    role: 'provider',
    avatar: 'https://images.unsplash.com/photo-1621905252507-b35492cc74b4?auto=format&fit=crop&w=400&q=80',
    coverImage: 'https://images.unsplash.com/photo-1581092580497-e0d23cbdf1dc?auto=format&fit=crop&w=800&q=80',
    phone: '(14) 3433-9900',
    document: '',
    createdAt: '2025-02-14T10:00:00Z',
    categories: [
      'Prevenção de Incêndio (AVCB & SPDA)',
      'Elétrica Predial & QGBT',
      'Hidráulica, Barriletes & Bombas de Recalque'
    ],
    city: 'Marília',
    state: 'SP',
    rating: 4.94,
    reviewCount: 38,
    completedJobsCount: 49,
    verifiedBadges: {
      creaOrCft: true,
      technicalInsurance: true,
      cnpjActive: true,
      backgroundChecked: true,
    },
    technicalRegistry: 'CREA-SP 5078129033',
    bio: 'Engenharia de segurança contra incêndio: renovação de AVCB, para-raios SPDA NBR 5419, bombas de incêndio, rede de hidrantes e painéis elétricos com ART. Bairro Maria Izabel, Marília.',
    hourlyRateEstimate: 230,
    emergencyAvailable: true,
    portfolio: [
      {
        title: 'Renovação de AVCB e Teste de Hidrantes em Condomínio',
        image: 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=600&q=80',
        desc: 'Vistoria e emissão de laudo técnico com ART junto ao Corpo de Bombeiros da Polícia Militar de SP.',
        tag: 'AVCB Bombeiros'
      },
      {
        title: 'Laudo Pericial de SPDA e Malha de Aterramento',
        image: 'https://images.unsplash.com/photo-1581092580497-e0d23cbdf1dc?auto=format&fit=crop&w=600&q=80',
        desc: 'Medição ôhmica de para-raios e inspeção visual de captores conforme a NBR 5419 em condomínio.',
        tag: 'SPDA NBR 5419'
      }
    ]
  },
  {
    id: 'user-provider-6',
    name: 'Engª. Fernanda Albuquerque',
    companyName: 'Demo Elevadores',
    tradeName: 'Demo Elevadores',
    email: 'elevadores@demo.indispensefix.com.br',
    role: 'provider',
    avatar: 'https://images.unsplash.com/photo-1504307651254-35680f356dfd?auto=format&fit=crop&w=400&q=80',
    coverImage: 'https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?auto=format&fit=crop&w=800&q=80',
    phone: '(14) 3415-3322',
    document: '',
    createdAt: '2025-01-22T09:00:00Z',
    categories: [
      'Manutenção e Auditoria de Elevadores',
      'Elétrica Predial & QGBT',
      'Prevenção de Incêndio (AVCB & SPDA)'
    ],
    city: 'Marília',
    state: 'SP',
    rating: 4.98,
    reviewCount: 44,
    completedJobsCount: 61,
    verifiedBadges: {
      creaOrCft: true,
      technicalInsurance: true,
      cnpjActive: true,
      backgroundChecked: true,
    },
    technicalRegistry: 'CREA-SP 5092182910',
    bio: 'Perícia técnica independente de contratos de conservação de elevadores, emissão de RIA anual, vistoria de intertravamento de segurança e quadros elétricos de comando para condomínios.',
    hourlyRateEstimate: 380,
    emergencyAvailable: true,
    portfolio: [
      {
        title: 'Auditoria de Máquinas de Tração e Cabos de Aço',
        image: 'https://images.unsplash.com/photo-1504307651254-35680f356dfd?auto=format&fit=crop&w=600&q=80',
        desc: 'Inspeção não-destrutiva de polias, limitadores de velocidade e freios em torres condominiais.',
        tag: 'Auditoria RIA'
      },
      {
        title: 'Adequação de Acessibilidade em Cabinas',
        image: 'https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?auto=format&fit=crop&w=600&q=80',
        desc: 'Vistoria e emissão de laudo de conformidade NBR NM 207 e NBR 9050 para condomínios.',
        tag: 'Acessibilidade NBR'
      }
    ]
  }
];

export const INITIAL_SERVICES: ServiceOffering[] = [
  {
    id: 'srv-1',
    providerId: 'user-provider-1',
    category: 'Elétrica Predial & QGBT',
    title: 'Manutenção de Quadros QGBT, Termografia e Adequação NBR 5410',
    description: 'Manutenção de quadros QGBT, termografia com câmera FLIR, adequação à NBR 5410 e laudos elétricos para condomínios em Marília.',
    basePrice: 190,
    priceType: 'per_hour',
    estimatedHours: 4,
    isActive: true,
  },
  {
    id: 'srv-2',
    providerId: 'user-provider-1',
    category: 'Elétrica Predial & QGBT',
    title: 'Vistoria Termográfica Completa e Manutenção de Painéis Elétricos',
    description: 'Revisão técnica de disjuntores, barramentos e emissão de laudo conclusivo com ART para condomínios.',
    basePrice: 1250,
    priceType: 'fixed',
    estimatedHours: 5,
    isActive: true,
  },
  {
    id: 'srv-3',
    providerId: 'user-provider-2',
    category: 'Hidráulica, Barriletes & Bombas de Recalque',
    title: 'Troca de Barriletes de Cobre/PPR e Reparos de Prumada',
    description: 'Troca de barriletes de cobre/PPR, manutenção de bombas de recalque e caixas d\'água prediais em Marília e região.',
    basePrice: 170,
    priceType: 'per_hour',
    estimatedHours: 4,
    isActive: true,
  },
  {
    id: 'srv-4',
    providerId: 'user-provider-2',
    category: 'Hidráulica, Barriletes & Bombas de Recalque',
    title: 'Manutenção Preventiva de Bombas de Recalque e Válvulas',
    description: 'Revisão de selos mecânicos, rolamentos e automação com sensores de nível na casa de bombas condominial.',
    basePrice: 850,
    priceType: 'fixed',
    estimatedHours: 3,
    isActive: true,
  },
  {
    id: 'srv-5',
    providerId: 'user-provider-3',
    category: 'Restauração de Fachadas & Impermeabilização',
    title: 'Restauração de Fachada, Teste de Percussão & Impermeabilização',
    description: 'Teste de percussão, lavagem técnica, impermeabilização de lajes e restauração de pastilhas por alpinismo industrial em condomínios.',
    basePrice: 2400,
    priceType: 'fixed',
    estimatedHours: 12,
    isActive: true,
  },
  {
    id: 'srv-6',
    providerId: 'user-provider-3',
    category: 'Restauração de Fachadas & Impermeabilização',
    title: 'Laudo de Inspeção Predial de Fachadas NBR 16747 com ART',
    description: 'Mapeamento minucioso de patologias, trincas estruturais e destacamento cerâmico com garantia de 5 anos para condomínios.',
    basePrice: 3800,
    priceType: 'fixed',
    estimatedHours: 16,
    isActive: true,
  },
  {
    id: 'srv-7',
    providerId: 'user-provider-4',
    category: 'Portaria Remota, CFTV & Interfonia',
    title: 'Sistemas de Reconhecimento Facial, Portaria Remota e Câmeras IP',
    description: 'Sistemas de reconhecimento facial, portaria remota, câmeras IP e manutenção de clausuras condominiais.',
    basePrice: 220,
    priceType: 'per_hour',
    estimatedHours: 3,
    isActive: true,
  },
  {
    id: 'srv-8',
    providerId: 'user-provider-4',
    category: 'Portaria Remota, CFTV & Interfonia',
    title: 'Diagnóstico e Manutenção de Circuito de Interfonia e Clausura',
    description: 'Localização de falhas de sinal, substituição de centrais e configuração de interfonia predial.',
    basePrice: 450,
    priceType: 'inspection_fee',
    estimatedHours: 2,
    isActive: true,
  },
  {
    id: 'srv-9',
    providerId: 'user-provider-5',
    category: 'Prevenção de Incêndio (AVCB & SPDA)',
    title: 'Renovação e Adequação de AVCB para Condomínios',
    description: 'Vistoria técnica, teste de bombas de incêndio, rede de hidrantes, sinalização e emissão de laudo com ART para condomínios.',
    basePrice: 950,
    priceType: 'fixed',
    estimatedHours: 6,
    isActive: true,
  },
  {
    id: 'srv-10',
    providerId: 'user-provider-5',
    category: 'Prevenção de Incêndio (AVCB & SPDA)',
    title: 'Laudo Técnico de SPDA (Para-Raios) Conforme NBR 5419',
    description: 'Medição ôhmica de resistência de aterramento, inspeção de captores, descidas e laudo conclusivo com ART.',
    basePrice: 1200,
    priceType: 'fixed',
    estimatedHours: 4,
    isActive: true,
  },
  {
    id: 'srv-11',
    providerId: 'user-provider-6',
    category: 'Manutenção e Auditoria de Elevadores',
    title: 'Perícia e Auditoria Técnica de Contratos de Conservação de Elevadores',
    description: 'Perícia e auditoria técnica de contratos de conservação de elevadores e emissão de laudo anual (RIA) para condomínios.',
    basePrice: 380,
    priceType: 'per_hour',
    estimatedHours: 4,
    isActive: true,
  },
  {
    id: 'srv-12',
    providerId: 'user-provider-6',
    category: 'Manutenção e Auditoria de Elevadores',
    title: 'Vistoria Conclusiva e Emissão de RIA Anual com ART',
    description: 'Auditoria independente de cabos de tração, freios de emergência, polias e laudo para regularização municipal do condomínio.',
    basePrice: 1400,
    priceType: 'fixed',
    estimatedHours: 5,
    isActive: true,
  },
];

export const INITIAL_AVAILABILITY: AvailabilitySlot[] = [
  { id: 'av-1', dayOfWeek: 1, startTime: '08:00', endTime: '18:00', isAvailable: true },
  { id: 'av-2', dayOfWeek: 2, startTime: '08:00', endTime: '18:00', isAvailable: true },
  { id: 'av-3', dayOfWeek: 3, startTime: '08:00', endTime: '18:00', isAvailable: true },
  { id: 'av-4', dayOfWeek: 4, startTime: '08:00', endTime: '18:00', isAvailable: true },
  { id: 'av-5', dayOfWeek: 5, startTime: '08:00', endTime: '18:00', isAvailable: true },
  { id: 'av-6', dayOfWeek: 6, startTime: '08:00', endTime: '13:00', isAvailable: true },
];


// Pedidos, mensagens, notificações e avaliações da demo: datas relativas a hoje
export { INITIAL_CONTRACTS, INITIAL_MESSAGES, INITIAL_NOTIFICATIONS, INITIAL_REVIEWS } from './demoJobs';
