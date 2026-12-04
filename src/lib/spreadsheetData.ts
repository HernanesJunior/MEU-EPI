import { formatDateTimeBr } from './validation';
import type {
  CatalogItem,
  EpiRequest,
  MemberStatus,
  Organization,
  OrganizationMember,
  RequestStatus,
} from '../types/epi';

export interface SpreadsheetPayload {
  orgName: string;
  sectorName: string;
  generatedAt: string;
  summary: {
    totalRequests: number;
    pending: number;
    approved: number;
    delivered: number;
    rejected: number;
    deliveredUnits: number;
    catalogCount: number;
    activeMembers: number;
  };
  sheets: {
    Dashboard: (string | number)[][];
    Movimentacoes: (string | number)[][];
    Catalogo_EPIs: (string | number)[][];
    Colaboradores: (string | number)[][];
  };
}

export function getStatusLabelPt(status: RequestStatus): string {
  switch (status) {
    case 'pending':
      return 'Pendente';
    case 'approved':
      return 'Aprovada';
    case 'delivered':
      return 'Entregue';
    case 'rejected':
      return 'Recusada';
  }
}

export function getMemberStatusLabelPt(status: MemberStatus): string {
  switch (status) {
    case 'active':
      return 'Ativo';
    case 'away':
      return 'Afastado';
    case 'terminated':
      return 'Encerrado';
  }
}

function safeCellText(value: string | number | undefined | null): string {
  const str = String(value ?? '').replace(/\r?\n/g, ' ').trim();
  if (!str) return '';
  return /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
}

export function buildSpreadsheetPayload(params: {
  org: Organization;
  requests: EpiRequest[];
  catalog: CatalogItem[];
  members: OrganizationMember[];
}): SpreadsheetPayload {
  const { org, requests, catalog, members } = params;
  const orgName = org.name || 'MEU EPI';
  const sectorName = org.sector || org.name || 'Setor';
  const generatedAt = formatDateTimeBr(new Date());

  const pending = requests.filter((r) => r.status === 'pending').length;
  const approved = requests.filter((r) => r.status === 'approved').length;
  const delivered = requests.filter((r) => r.status === 'delivered').length;
  const rejected = requests.filter((r) => r.status === 'rejected').length;
  const deliveredUnits = requests
    .filter((r) => r.status === 'delivered')
    .reduce((acc, r) => acc + r.items.reduce((sum, item) => sum + item.quantity, 0), 0);
  const activeMembers = members.filter((m) => m.status === 'active').length;

  const movementsHeader: (string | number)[] = [
    'Protocolo',
    'Data Solicitação',
    'Colaborador',
    'Posto',
    'Status',
    'Total Unidades',
    'Equipamentos (CA · Tam · Qtd)',
    'Obs. Colaborador',
    'Obs. Responsável',
    'Data Entrega',
  ];

  const movementsData = requests.map((req) => {
    const totalUnits = req.items.reduce((sum, item) => sum + item.quantity, 0);
    const itemsText = req.items
      .map((i) => `${i.quantity}x ${i.epiName} (${i.ca || 'S/ CA'} · Tam. ${i.size})`)
      .join(' | ');
    return [
      `#${req.id.slice(-8).toUpperCase()}`,
      formatDateTimeBr(req.createdAt),
      safeCellText(req.requesterName),
      safeCellText(req.sector),
      getStatusLabelPt(req.status),
      totalUnits,
      safeCellText(itemsText),
      safeCellText(req.workerNotes || ''),
      safeCellText(req.managerNotes || ''),
      formatDateTimeBr(req.deliveredAt),
    ];
  });

  const catalogHeader: (string | number)[] = [
    'Nome do EPI',
    'Categoria',
    'CA',
    'Tamanhos',
    'Qtd Máxima',
    'Estoque Atual',
    'Estoque Mínimo',
    'Situação Estoque',
    'Pintura a Pó',
    'Status',
  ];

  const catalogData = catalog.map((item) => {
    const hasStock = typeof item.stockQuantity === 'number';
    const minAlert = typeof item.minStockAlert === 'number' ? item.minStockAlert : 10;
    const stockStatus = !hasStock
      ? 'Sem controle'
      : (item.stockQuantity ?? 0) <= 0
        ? 'Sem estoque'
        : (item.stockQuantity ?? 0) <= minAlert
          ? 'Repor estoque'
          : 'Normal';
    return [
      safeCellText(item.name),
      safeCellText(item.category),
      safeCellText(item.ca || 'A definir'),
      safeCellText(item.sizes.join(', ')),
      item.maxQuantity,
      hasStock ? (item.stockQuantity ?? 0) : '',
      hasStock ? minAlert : '',
      stockStatus,
      item.recommendedForPowderCoating ? 'Sim' : 'Não',
      item.active ? 'Ativo' : 'Inativo',
    ];
  });

  const membersHeader: (string | number)[] = [
    'Nome',
    'Posto',
    'Perfil',
    'Situação',
    'Telefone',
    'E-mail',
    'Cadastro',
  ];

  const membersData = members.map((m) => [
    safeCellText(m.name),
    safeCellText(m.sector),
    m.role === 'manager' ? 'Responsável' : 'Colaborador',
    getMemberStatusLabelPt(m.status),
    safeCellText(m.phone || ''),
    safeCellText(m.email || ''),
    formatDateTimeBr(m.createdAt),
  ]);

  // Unique postos for Dashboard breakdown
  const postoSet = new Set<string>();
  for (const s of org.sectors ?? [org.sector]) {
    if (s?.trim()) postoSet.add(s.trim());
  }
  for (const r of requests) {
    if (r.sector?.trim()) postoSet.add(r.sector.trim());
  }
  const postoList = Array.from(postoSet).slice(0, 30);

  // EPI breakdown totals
  const epiTotalsMap = new Map<
    string,
    { name: string; category: string; ca: string; requestedUnits: number; deliveredUnits: number }
  >();
  for (const item of catalog) {
    epiTotalsMap.set(item.name, {
      name: item.name,
      category: item.category,
      ca: item.ca || 'A definir',
      requestedUnits: 0,
      deliveredUnits: 0,
    });
  }
  for (const req of requests) {
    for (const line of req.items) {
      const prev = epiTotalsMap.get(line.epiName) ?? {
        name: line.epiName,
        category: line.category || 'Outros',
        ca: line.ca || 'A definir',
        requestedUnits: 0,
        deliveredUnits: 0,
      };
      prev.requestedUnits += line.quantity;
      if (req.status === 'delivered') {
        prev.deliveredUnits += line.quantity;
      }
      epiTotalsMap.set(line.epiName, prev);
    }
  }
  const epiBreakdown = Array.from(epiTotalsMap.values()).sort(
    (a, b) => b.requestedUnits - a.requestedUnits
  );

  const dashboardRows: (string | number)[][] = [
    ['MEU EPI — Painel / Dashboard de Controle', '', '', '', ''],
    [`Setor: ${safeCellText(sectorName)}`, `Atualizado em: ${generatedAt}`, '', '', ''],
    ['', '', '', '', ''],
    ['INDICADORES GERAIS', 'QUANTIDADE', 'OBSERVAÇÃO', '', ''],
    ['Total de Solicitações', '=COUNTA(Movimentacoes!A2:A5000)', 'Pedidos registrados', '', ''],
    ['Pendentes', '=COUNTIF(Movimentacoes!E2:E5000,"Pendente")', 'Aguardando aprovação', '', ''],
    ['Aprovadas', '=COUNTIF(Movimentacoes!E2:E5000,"Aprovada")', 'Prontas para retirada', '', ''],
    ['Entregues', '=COUNTIF(Movimentacoes!E2:E5000,"Entregue")', 'Retiradas confirmadas', '', ''],
    ['Recusadas', '=COUNTIF(Movimentacoes!E2:E5000,"Recusada")', 'Pedidos recusados', '', ''],
    ['Total de Unidades Solicitadas', '=SUM(Movimentacoes!F2:F5000)', 'Soma de todos os itens', '', ''],
    ['Unidades Entregues', '=SUMIF(Movimentacoes!E2:E5000,"Entregue",Movimentacoes!F2:F5000)', 'Itens entregues', '', ''],
    ['EPIs no Catálogo', '=COUNTA(Catalogo_EPIs!A2:A5000)', 'Equipamentos cadastrados', '', ''],
    ['Colaboradores Ativos', '=COUNTIF(Colaboradores!D2:D5000,"Ativo")', 'Equipe ativa no setor', '', ''],
    ['', '', '', '', ''],
    ['RESUMO POR STATUS', 'SOLICITAÇÕES', 'UNIDADES', '', ''],
    ['Pendente', '=COUNTIF(Movimentacoes!E2:E5000,"Pendente")', '=SUMIF(Movimentacoes!E2:E5000,"Pendente",Movimentacoes!F2:F5000)', '', ''],
    ['Aprovada', '=COUNTIF(Movimentacoes!E2:E5000,"Aprovada")', '=SUMIF(Movimentacoes!E2:E5000,"Aprovada",Movimentacoes!F2:F5000)', '', ''],
    ['Entregue', '=COUNTIF(Movimentacoes!E2:E5000,"Entregue")', '=SUMIF(Movimentacoes!E2:E5000,"Entregue",Movimentacoes!F2:F5000)', '', ''],
    ['Recusada', '=COUNTIF(Movimentacoes!E2:E5000,"Recusada")', '=SUMIF(Movimentacoes!E2:E5000,"Recusada",Movimentacoes!F2:F5000)', '', ''],
    ['', '', '', '', ''],
    ['RESUMO POR POSTO', 'SOLICITAÇÕES', 'UNIDADES ENTREGUES', '', ''],
    ...postoList.map((posto) => {
      const escapedPosto = posto.replace(/"/g, '""');
      return [
        safeCellText(posto),
        `=COUNTIF(Movimentacoes!D2:D5000,"${escapedPosto}")`,
        `=SUMIFS(Movimentacoes!F2:F5000,Movimentacoes!D2:D5000,"${escapedPosto}",Movimentacoes!E2:E5000,"Entregue")`,
        '',
        '',
      ];
    }),
    ['', '', '', '', ''],
    ['CONSUMO POR EQUIPAMENTO (EPI)', 'CATEGORIA', 'CA', 'QTD SOLICITADA', 'QTD ENTREGUE'],
    ...epiBreakdown.map((e) => [
      safeCellText(e.name),
      safeCellText(e.category),
      safeCellText(e.ca),
      e.requestedUnits,
      e.deliveredUnits,
    ]),
  ];

  return {
    orgName,
    sectorName,
    generatedAt,
    summary: {
      totalRequests: requests.length,
      pending,
      approved,
      delivered,
      rejected,
      deliveredUnits,
      catalogCount: catalog.length,
      activeMembers,
    },
    sheets: {
      Dashboard: dashboardRows,
      Movimentacoes: [movementsHeader, ...movementsData],
      Catalogo_EPIs: [catalogHeader, ...catalogData],
      Colaboradores: [membersHeader, ...membersData],
    },
  };
}
