import { formatDateTimeBr } from '../lib/validation';
import {
  getMemberStatusLabelPt,
  getStatusLabelPt,
  type SpreadsheetPayload,
} from '../lib/spreadsheetData';
import type {
  CatalogItem,
  EpiRequest,
  Organization,
  OrganizationMember,
} from '../types/epi';

export interface PowerAppsConfig {
  appUrl: string;
  webhookUrl: string;
  lastSyncAt?: string;
}

export interface PowerAppsWebhookPayload {
  empresa: string;
  setor: string;
  atualizadoEm: string;
  resumo: {
    totalPedidos: number;
    pendentes: number;
    aprovadas: number;
    entregues: number;
    recusadas: number;
    unidadesEntregues: number;
    totalEpis: number;
    colaboradoresAtivos: number;
  };
  movimentacoes: Array<{
    protocolo: string;
    dataSolicitacao: string;
    colaborador: string;
    posto: string;
    status: string;
    totalUnidades: number;
    equipamentos: string;
    obsColaborador: string;
    obsResponsavel: string;
    dataEntrega: string;
  }>;
  catalogoEpis: Array<{
    nome: string;
    categoria: string;
    ca: string;
    tamanhos: string;
    qtdMaxima: number;
    estoqueAtual: number | null;
    estoqueMinimo: number | null;
    situacaoEstoque: string;
    pinturaPo: string;
    status: string;
  }>;
  colaboradores: Array<{
    nome: string;
    posto: string;
    perfil: string;
    situacao: string;
    telefone: string;
    email: string;
    cadastro: string;
  }>;
}

const STORAGE_PREFIX = 'meu_epi_powerapps_v1_';

export function isValidHttpsUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function loadPowerAppsConfig(orgId: string): PowerAppsConfig {
  if (!orgId || typeof window === 'undefined') {
    return { appUrl: '', webhookUrl: '' };
  }
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${orgId}`);
    if (!raw) return { appUrl: '', webhookUrl: '' };
    const parsed = JSON.parse(raw) as Partial<PowerAppsConfig>;
    return {
      appUrl: typeof parsed.appUrl === 'string' && isValidHttpsUrl(parsed.appUrl) ? parsed.appUrl : '',
      webhookUrl:
        typeof parsed.webhookUrl === 'string' && isValidHttpsUrl(parsed.webhookUrl)
          ? parsed.webhookUrl
          : '',
      lastSyncAt: typeof parsed.lastSyncAt === 'string' ? parsed.lastSyncAt : undefined,
    };
  } catch {
    return { appUrl: '', webhookUrl: '' };
  }
}

export function savePowerAppsConfig(orgId: string, config: PowerAppsConfig): void {
  if (!orgId || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${STORAGE_PREFIX}${orgId}`, JSON.stringify(config));
  } catch {
    // ignore storage quota errors
  }
}

export function clearPowerAppsConfig(orgId: string): void {
  if (!orgId || typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(`${STORAGE_PREFIX}${orgId}`);
  } catch {
    // ignore
  }
}

export function buildPowerAppsPayload(params: {
  org: Organization;
  requests: EpiRequest[];
  catalog: CatalogItem[];
  members: OrganizationMember[];
  summary: SpreadsheetPayload['summary'];
}): PowerAppsWebhookPayload {
  const { org, requests, catalog, members, summary } = params;

  return {
    empresa: org.name || 'MEU EPI',
    setor: org.sector || org.name || 'Setor',
    atualizadoEm: formatDateTimeBr(new Date()),
    resumo: {
      totalPedidos: summary.totalRequests,
      pendentes: summary.pending,
      aprovadas: summary.approved,
      entregues: summary.delivered,
      recusadas: summary.rejected,
      unidadesEntregues: summary.deliveredUnits,
      totalEpis: summary.catalogCount,
      colaboradoresAtivos: summary.activeMembers,
    },
    movimentacoes: requests.map((req) => ({
      protocolo: `#${req.id.slice(-8).toUpperCase()}`,
      dataSolicitacao: formatDateTimeBr(req.createdAt),
      colaborador: req.requesterName || '',
      posto: req.sector || '',
      status: getStatusLabelPt(req.status),
      totalUnidades: req.items.reduce((sum, item) => sum + item.quantity, 0),
      equipamentos: req.items
        .map((i) => `${i.quantity}x ${i.epiName} (${i.ca || 'S/ CA'} · Tam. ${i.size})`)
        .join(' | '),
      obsColaborador: req.workerNotes || '',
      obsResponsavel: req.managerNotes || '',
      dataEntrega: formatDateTimeBr(req.deliveredAt),
    })),
    catalogoEpis: catalog.map((item) => {
      const hasStock = typeof item.stockQuantity === 'number';
      const minAlert = typeof item.minStockAlert === 'number' ? item.minStockAlert : 10;
      const situacaoEstoque = !hasStock
        ? 'Sem controle'
        : (item.stockQuantity ?? 0) <= 0
          ? 'Sem estoque'
          : (item.stockQuantity ?? 0) <= minAlert
            ? 'Repor estoque'
            : 'Normal';

      return {
        nome: item.name,
        categoria: item.category,
        ca: item.ca || 'A definir',
        tamanhos: item.sizes.join(', '),
        qtdMaxima: item.maxQuantity,
        estoqueAtual: hasStock ? (item.stockQuantity ?? 0) : null,
        estoqueMinimo: hasStock ? minAlert : null,
        situacaoEstoque,
        pinturaPo: item.recommendedForPowderCoating ? 'Sim' : 'Não',
        status: item.active ? 'Ativo' : 'Inativo',
      };
    }),
    colaboradores: members.map((m) => ({
      nome: m.name,
      posto: m.sector,
      perfil: m.role === 'manager' ? 'Responsável' : 'Colaborador',
      situacao: getMemberStatusLabelPt(m.status),
      telefone: m.phone || '',
      email: m.email || '',
      cadastro: formatDateTimeBr(m.createdAt),
    })),
  };
}

export function getSamplePowerAppsSchemaJson(): string {
  const sample: PowerAppsWebhookPayload = {
    empresa: 'Minha Empresa',
    setor: 'Pintura Eletrostática',
    atualizadoEm: '04/12/2026 17:00',
    resumo: {
      totalPedidos: 1,
      pendentes: 0,
      aprovadas: 0,
      entregues: 1,
      recusadas: 0,
      unidadesEntregues: 2,
      totalEpis: 1,
      colaboradoresAtivos: 1,
    },
    movimentacoes: [
      {
        protocolo: '#AB12CD34',
        dataSolicitacao: '04/12/2026 16:45',
        colaborador: 'Colaborador',
        posto: 'Cabine 1',
        status: 'Entregue',
        totalUnidades: 2,
        equipamentos: '2x Luva Nitrílica (CA 12345 · Tam. G)',
        obsColaborador: 'Substituição por desgaste',
        obsResponsavel: 'Entregue no almoxarifado',
        dataEntrega: '04/12/2026 17:00',
      },
    ],
    catalogoEpis: [
      {
        nome: 'Luva Nitrílica',
        categoria: 'Mãos',
        ca: '12345',
        tamanhos: 'P, M, G',
        qtdMaxima: 5,
        estoqueAtual: 50,
        estoqueMinimo: 10,
        situacaoEstoque: 'Normal',
        pinturaPo: 'Sim',
        status: 'Ativo',
      },
    ],
    colaboradores: [
      {
        nome: 'Colaborador',
        posto: 'Cabine 1',
        perfil: 'Colaborador',
        situacao: 'Ativo',
        telefone: '(11) 99999-9999',
        email: 'colaborador@empresa.com',
        cadastro: '04/12/2026 10:00',
      },
    ],
  };
  return JSON.stringify(sample, null, 2);
}

export async function sendToPowerAppsWebhook(
  webhookUrl: string,
  payload: PowerAppsWebhookPayload
): Promise<void> {
  const trimmed = webhookUrl.trim();
  if (!isValidHttpsUrl(trimmed)) {
    throw new Error('Informe uma URL HTTPS válida do gatilho do Power Automate.');
  }

  let res: Response;
  try {
    res = await fetch(trimmed, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new Error(
      'Não foi possível conectar ao fluxo do Power Automate. Verifique a URL do gatilho e se o fluxo está ativado.'
    );
  }

  if (!res.ok) {
    throw new Error(
      `O Power Automate recusou o envio (código ${res.status}). Verifique se o fluxo está ativo e aceita requisições POST JSON.`
    );
  }
}
