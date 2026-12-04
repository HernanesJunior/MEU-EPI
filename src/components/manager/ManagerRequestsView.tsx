import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  MessageCircle,
  PackageCheck,
  Search,
  XCircle,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { RequestStatusLabel } from '../StatusBadge';
import {
  confirmRequestDelivery,
  reviewEpiRequest,
  updateManagerObservation,
} from '../../services/epiService';
import { BLUEPRINT_LIMITS, buildWhatsAppUrl, formatDateTimeBr } from '../../lib/validation';
import type {
  CatalogItem,
  EpiRequest,
  Organization,
  OrganizationMember,
  RequestStatus,
} from '../../types/epi';

interface ManagerRequestsViewProps {
  user: User;
  org: Organization;
  requests: EpiRequest[];
  members: OrganizationMember[];
  catalog?: CatalogItem[];
}

type FilterOption = 'pending' | 'approved' | 'rejected' | 'delivered' | 'all';

function getStatusLabelPt(status: RequestStatus): string {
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

export function ManagerRequestsView({
  user,
  org,
  requests,
  members,
  catalog = [],
}: ManagerRequestsViewProps) {
  const [filter, setFilter] = useState<FilterOption>('pending');
  const [search, setSearch] = useState('');
  const [notesDraft, setNotesDraft] = useState<Record<string, string>>({});
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  function toggleExpanded(id: string) {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  const catalogById = useMemo(() => {
    const map = new Map<string, CatalogItem>();
    for (const item of catalog) {
      map.set(item.id, item);
    }
    return map;
  }, [catalog]);

  const memberPhoneMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of members) {
      if (m.linkedUid && m.phone) {
        map.set(m.linkedUid, m.phone);
      }
    }
    return map;
  }, [members]);

  const counts = useMemo(() => {
    return {
      all: requests.length,
      pending: requests.filter((r) => r.status === 'pending').length,
      approved: requests.filter((r) => r.status === 'approved').length,
      rejected: requests.filter((r) => r.status === 'rejected').length,
      delivered: requests.filter((r) => r.status === 'delivered').length,
      activeMembers: members.filter((m) => m.status === 'active').length,
    };
  }, [requests, members]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return requests.filter((req) => {
      if (filter !== 'all' && req.status !== (filter as RequestStatus)) return false;
      if (term) {
        const hit =
          req.requesterName.toLowerCase().includes(term) ||
          req.sector.toLowerCase().includes(term) ||
          req.items.some(
            (i) => i.epiName.toLowerCase().includes(term) || i.ca.toLowerCase().includes(term)
          );
        if (!hit) return false;
      }
      return true;
    });
  }, [requests, filter, search]);

  function getNotes(req: EpiRequest): string {
    return notesDraft[req.id] ?? req.managerNotes ?? '';
  }

  async function handleReview(req: EpiRequest, decision: 'approved' | 'rejected') {
    setActionError(null);
    setBusyId(req.id);
    try {
      await reviewEpiRequest({
        orgId: org.id,
        requestId: req.id,
        reviewerUid: user.uid,
        decision,
        managerNotes: getNotes(req),
      });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Erro ao atualizar solicitação.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleDeliver(req: EpiRequest) {
    setActionError(null);
    setBusyId(req.id);
    try {
      await confirmRequestDelivery({
        orgId: org.id,
        requestId: req.id,
        managerNotes: getNotes(req),
      });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Erro ao confirmar entrega.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleSaveNotes(req: EpiRequest) {
    setActionError(null);
    setBusyId(req.id);
    try {
      await updateManagerObservation({
        orgId: org.id,
        requestId: req.id,
        managerNotes: getNotes(req),
      });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Erro ao salvar observação.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
        <div className="bg-white border border-[#E6EEF5] rounded-2xl p-3.5 sm:p-4 flex flex-col justify-between gap-1.5 shadow-[0_2px_12px_-4px_rgba(15,36,56,0.03)]">
          <p className="text-xs text-slate-500 leading-snug">Aguardando análise</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#EC734E]">
            {counts.pending}
          </p>
        </div>
        <div className="bg-white border border-[#E6EEF5] rounded-2xl p-3.5 sm:p-4 flex flex-col justify-between gap-1.5 shadow-[0_2px_12px_-4px_rgba(15,36,56,0.03)]">
          <p className="text-xs text-slate-500 leading-snug">Aprovadas para entrega</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#066294]">
            {counts.approved}
          </p>
        </div>
        <div className="bg-white border border-[#E6EEF5] rounded-2xl p-3.5 sm:p-4 flex flex-col justify-between gap-1.5 shadow-[0_2px_12px_-4px_rgba(15,36,56,0.03)]">
          <p className="text-xs text-slate-500 leading-snug">Entregas confirmadas</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-emerald-700">
            {counts.delivered}
          </p>
        </div>
        <div className="bg-white border border-[#E6EEF5] rounded-2xl p-3.5 sm:p-4 flex flex-col justify-between gap-1.5 shadow-[0_2px_12px_-4px_rgba(15,36,56,0.03)]">
          <p className="text-xs text-slate-500 leading-snug">Colaboradores ativos</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#0F2438]">
            {counts.activeMembers}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1.5 bg-white border border-[#E6EEF5] rounded-2xl w-full lg:w-auto">
          {(
            [
              { id: 'pending', label: `Pendentes (${counts.pending})` },
              { id: 'approved', label: `Aprovadas (${counts.approved})` },
              { id: 'delivered', label: `Entregues (${counts.delivered})` },
              { id: 'rejected', label: `Recusadas (${counts.rejected})` },
              { id: 'all', label: `Todas (${counts.all})` },
            ] as { id: FilterOption; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`flex-1 sm:flex-initial min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-xl transition-colors whitespace-nowrap text-center ${
                filter === tab.id
                  ? 'bg-[#EAF4FA] text-[#066294] font-semibold'
                  : 'text-slate-600 hover:text-[#0F2438]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar colaborador, setor ou EPI..."
            className="w-full h-10 pl-9 pr-3 text-xs bg-white border border-[#E6EEF5] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#066294]"
          />
        </div>
      </div>

      {actionError && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">
          {actionError}
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="bg-white border border-[#E6EEF5] rounded-2xl p-6 sm:p-10 text-center space-y-1.5">
          <p className="text-sm font-semibold text-[#0F2438]">
            Nenhuma solicitação encontrada neste filtro
          </p>
          <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
            Novos pedidos enviados pelos colaboradores aparecem automaticamente aqui em tempo real.
          </p>
        </div>
      ) : (
        <>
          {/* Mobile Stacked Expandable Cards */}
          <div className="block md:hidden space-y-2.5">
            {filtered.map((req) => {
              const phone = req.requesterPhone || memberPhoneMap.get(req.requesterId) || '';
              const itemSummary = req.items
                .map((i) => `${i.quantity}x ${i.epiName} (Tam. ${i.size})`)
                .join(', ');
              const statusText =
                req.status === 'approved'
                  ? 'sua solicitação de EPI foi APROVADA e está disponível para retirada'
                  : req.status === 'delivered'
                    ? 'a entrega do seu EPI foi confirmada'
                    : req.status === 'rejected'
                      ? 'sua solicitação de EPI foi recusada pelo Responsável'
                      : 'recebemos sua solicitação de EPI';
              const waUrl = buildWhatsAppUrl(
                phone,
                `Olá ${req.requesterName}, ${statusText} (${itemSummary}).`
              );
              const isBusy = busyId === req.id;
              const isExpanded = Boolean(expandedIds[req.id]);
              const totalItems = req.items.reduce((acc, item) => acc + item.quantity, 0);

              return (
                <article
                  key={req.id}
                  className="bg-white border border-[#E6EEF5] rounded-2xl overflow-hidden shadow-[0_2px_10px_-4px_rgba(15,36,56,0.04)]"
                >
                  <button
                    type="button"
                    onClick={() => toggleExpanded(req.id)}
                    className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#0F2438] truncate">
                        {req.requesterName}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5 truncate">
                        {totalItems} {totalItems === 1 ? 'item' : 'itens'} ·{' '}
                        {getStatusLabelPt(req.status)} · {formatDateTimeBr(req.createdAt)}
                      </p>
                    </div>

                    <span className="inline-flex items-center gap-1 px-3 py-1.5 text-[11px] font-semibold text-[#0F2438] bg-[#F4F8FB] border border-[#E6EEF5] rounded-xl whitespace-nowrap shrink-0">
                      {isExpanded ? 'Fechar' : 'Ver detalhes'}
                      <ChevronDown
                        className={`w-3.5 h-3.5 text-slate-500 transition-transform ${
                          isExpanded ? 'rotate-180' : ''
                        }`}
                      />
                    </span>
                  </button>

                  {isExpanded && (
                    <div className="px-4 pb-4 pt-3 border-t border-[#EEF4F8] space-y-3 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-slate-500">
                          Posto: <strong className="text-[#0F2438]">{req.sector}</strong>
                        </span>
                        <RequestStatusLabel status={req.status} />
                      </div>

                      {waUrl ? (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl transition-colors"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          WhatsApp do colaborador
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      ) : (
                        <p className="text-[11px] text-slate-400">Sem telefone cadastrado</p>
                      )}

                      <div className="space-y-1.5">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                          Equipamentos solicitados
                        </p>
                        <ul className="space-y-1.5">
                          {req.items.map((item, idx) => {
                            const catItem = catalogById.get(item.epiId);
                            const hasStock = typeof catItem?.stockQuantity === 'number';
                            const stockVal = catItem?.stockQuantity ?? 0;
                            const isInsufficient = hasStock && stockVal < item.quantity;
                            const isLow =
                              hasStock && stockVal <= (catItem?.minStockAlert ?? 10);
                            return (
                              <li
                                key={`${item.epiId}_${item.size}_${idx}`}
                                className="p-2.5 rounded-xl bg-[#F4F8FB] border border-[#E6EEF5] text-slate-700"
                              >
                                <span className="font-mono tabular-nums font-semibold text-[#0F2438]">
                                  {item.quantity}x
                                </span>{' '}
                                <span className="font-medium text-[#0F2438]">{item.epiName}</span>
                                <p className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                                  {item.ca || 'CA a definir'} · Tam. {item.size}
                                </p>
                                {(req.status === 'pending' || req.status === 'approved') &&
                                  hasStock && (
                                    <p
                                      className={`text-[11px] font-mono tabular-nums font-semibold mt-0.5 ${
                                        isInsufficient
                                          ? 'text-red-700'
                                          : isLow
                                            ? 'text-[#EC734E]'
                                            : 'text-emerald-700'
                                      }`}
                                    >
                                      Estoque atual: {stockVal} un.
                                      {isInsufficient ? ' (insuficiente)' : isLow ? ' (repor)' : ''}
                                    </p>
                                  )}
                              </li>
                            );
                          })}
                        </ul>
                      </div>

                      {req.workerNotes && (
                        <div className="p-2.5 rounded-xl bg-[#F4F8FB] border border-[#E6EEF5]">
                          <span className="font-semibold text-[#0F2438]">
                            Obs. do colaborador:{' '}
                          </span>
                          <span className="text-slate-600">{req.workerNotes}</span>
                        </div>
                      )}

                      {(req.status === 'pending' || req.status === 'approved') && (
                        <div className="pt-2 border-t border-[#EEF4F8] space-y-2.5">
                          <div>
                            <label className="block text-xs font-medium text-slate-700 mb-1">
                              Observação para o colaborador
                            </label>
                            <div className="flex flex-col gap-2">
                              <input
                                type="text"
                                maxLength={BLUEPRINT_LIMITS.NOTES_MAX}
                                value={getNotes(req)}
                                onChange={(e) =>
                                  setNotesDraft((prev) => ({ ...prev, [req.id]: e.target.value }))
                                }
                                placeholder="Ex: Retirar no almoxarifado a partir das 14h..."
                                className="w-full px-3 py-2 text-xs border border-[#D8E5F0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#066294]"
                              />
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleSaveNotes(req)}
                                className="w-full px-3.5 py-2 text-xs font-medium text-[#066294] bg-[#EAF4FA] hover:bg-[#DCEEF8] rounded-xl transition-colors"
                              >
                                Salvar nota
                              </button>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            {req.status === 'pending' && (
                              <>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleReview(req, 'approved')}
                                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#066294] hover:bg-[#05527C] disabled:opacity-60 rounded-xl transition-colors"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Aprovar
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleReview(req, 'rejected')}
                                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 disabled:opacity-60 rounded-xl transition-colors"
                                >
                                  <XCircle className="w-3.5 h-3.5" />
                                  Recusar
                                </button>
                              </>
                            )}

                            {req.status === 'approved' && (
                              <div className="w-full space-y-1.5">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleDeliver(req)}
                                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 rounded-xl transition-colors"
                                >
                                  <PackageCheck className="w-3.5 h-3.5" />
                                  Confirmar Entrega
                                </button>
                                <p className="text-[11px] text-slate-500 text-center">
                                  Desconta automaticamente do estoque ao confirmar.
                                </p>
                              </div>
                            )}
                          </div>
                        </div>
                      )}

                      {(req.status === 'rejected' || req.status === 'delivered') &&
                        (req.managerNotes || req.deliveredAt) && (
                          <div className="pt-2 border-t border-[#EEF4F8] space-y-1.5 text-xs text-slate-600">
                            {req.managerNotes && (
                              <p>
                                <strong className="text-[#0F2438]">Obs. Responsável:</strong>{' '}
                                {req.managerNotes}
                              </p>
                            )}
                            {req.deliveredAt && (
                              <p className="font-mono tabular-nums text-emerald-700 font-medium">
                                Entregue em {formatDateTimeBr(req.deliveredAt)}
                              </p>
                            )}
                          </div>
                        )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>

          {/* Desktop Cards */}
          <div className="hidden md:block space-y-4">
          {filtered.map((req) => {
            const phone = req.requesterPhone || memberPhoneMap.get(req.requesterId) || '';
            const itemSummary = req.items
              .map((i) => `${i.quantity}x ${i.epiName} (Tam. ${i.size})`)
              .join(', ');
            const statusText =
              req.status === 'approved'
                ? 'sua solicitação de EPI foi APROVADA e está disponível para retirada'
                : req.status === 'delivered'
                  ? 'a entrega do seu EPI foi confirmada'
                  : req.status === 'rejected'
                    ? 'sua solicitação de EPI foi recusada pelo Responsável'
                    : 'recebemos sua solicitação de EPI';
            const waUrl = buildWhatsAppUrl(
              phone,
              `Olá ${req.requesterName}, ${statusText} (${itemSummary}).`
            );
            const isBusy = busyId === req.id;

            return (
              <article
                key={req.id}
                className="bg-white border border-[#E6EEF5] rounded-2xl p-5 space-y-4 shadow-[0_2px_12px_-4px_rgba(15,36,56,0.03)]"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EEF4F8] pb-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-[#0F2438]">
                        {req.requesterName}
                      </h3>
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <span className="text-xs text-slate-600">{req.sector}</span>
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <span className="text-xs font-mono tabular-nums text-slate-500">
                        {formatDateTimeBr(req.createdAt)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {waUrl ? (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl transition-colors whitespace-nowrap shrink-0"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        WhatsApp
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    ) : (
                      <span className="text-[11px] text-slate-400 whitespace-nowrap">
                        Sem telefone
                      </span>
                    )}
                    <RequestStatusLabel status={req.status} />
                  </div>
                </div>

                {/* Items Table */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="text-slate-500 border-b border-[#EEF4F8]">
                        <th className="py-2 pr-4 font-medium">EPI</th>
                        <th className="py-2 px-3 font-medium">CA</th>
                        <th className="py-2 px-3 font-medium">Tamanho</th>
                        {(req.status === 'pending' || req.status === 'approved') && (
                          <th className="py-2 px-3 text-right font-medium">Estoque</th>
                        )}
                        <th className="py-2 pl-3 text-right font-medium">Qtd.</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F6FA]">
                      {req.items.map((item, idx) => {
                        const catItem = catalogById.get(item.epiId);
                        const hasStock = typeof catItem?.stockQuantity === 'number';
                        const stockVal = catItem?.stockQuantity ?? 0;
                        const isInsufficient = hasStock && stockVal < item.quantity;
                        const isLow =
                          hasStock && stockVal <= (catItem?.minStockAlert ?? 10);
                        return (
                          <tr key={`${item.epiId}_${item.size}_${idx}`}>
                            <td className="py-2 pr-4 font-medium text-[#0F2438]">{item.epiName}</td>
                            <td className="py-2 px-3 font-mono tabular-nums text-slate-600">
                              {item.ca}
                            </td>
                            <td className="py-2 px-3 text-slate-700">{item.size}</td>
                            {(req.status === 'pending' || req.status === 'approved') && (
                              <td className="py-2 px-3 text-right font-mono tabular-nums">
                                {hasStock ? (
                                  <span
                                    className={`font-semibold ${
                                      isInsufficient
                                        ? 'text-red-700'
                                        : isLow
                                          ? 'text-[#EC734E]'
                                          : 'text-emerald-700'
                                    }`}
                                  >
                                    {stockVal} un.
                                    {isInsufficient ? ' (insuf.)' : isLow ? ' (repor)' : ''}
                                  </span>
                                ) : (
                                  <span className="text-slate-400">—</span>
                                )}
                              </td>
                            )}
                            <td className="py-2 pl-3 text-right font-mono tabular-nums font-semibold text-[#0F2438]">
                              {item.quantity}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {req.workerNotes && (
                  <div className="p-3 rounded-xl bg-[#F4F8FB] border border-[#E6EEF5] text-xs">
                    <span className="font-semibold text-[#0F2438]">Observação do colaborador: </span>
                    <span className="text-slate-600">{req.workerNotes}</span>
                  </div>
                )}

                {/* Manager Review & Delivery Controls */}
                {(req.status === 'pending' || req.status === 'approved') && (
                  <div className="pt-3 border-t border-[#EEF4F8] space-y-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Observação para o colaborador
                      </label>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          maxLength={BLUEPRINT_LIMITS.NOTES_MAX}
                          value={getNotes(req)}
                          onChange={(e) =>
                            setNotesDraft((prev) => ({ ...prev, [req.id]: e.target.value }))
                          }
                          placeholder="Ex: Retirar no almoxarifado a partir das 14h..."
                          className="flex-1 px-3 py-2 text-xs border border-[#D8E5F0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#066294]"
                        />
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleSaveNotes(req)}
                          className="px-3.5 py-2 text-xs font-medium text-[#066294] bg-[#EAF4FA] hover:bg-[#DCEEF8] rounded-xl transition-colors whitespace-nowrap shrink-0"
                        >
                          Salvar nota
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      {req.status === 'pending' && (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleReview(req, 'approved')}
                            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#066294] hover:bg-[#05527C] disabled:opacity-60 rounded-xl transition-colors whitespace-nowrap"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Aprovar solicitação
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleReview(req, 'rejected')}
                            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 disabled:opacity-60 rounded-xl transition-colors whitespace-nowrap"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            Recusar
                          </button>
                        </>
                      )}

                      {req.status === 'approved' && (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDeliver(req)}
                            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 rounded-xl transition-colors whitespace-nowrap"
                          >
                            <PackageCheck className="w-3.5 h-3.5" />
                            Confirmar Entrega
                          </button>
                          <span className="text-[11px] text-slate-500">
                            Desconta do estoque automaticamente ao confirmar.
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                )}

                {(req.status === 'rejected' || req.status === 'delivered') &&
                  (req.managerNotes || req.deliveredAt) && (
                    <div className="pt-2 border-t border-[#EEF4F8] flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                      {req.managerNotes && (
                        <span>
                          <strong className="text-[#0F2438]">Obs. Responsável:</strong> {req.managerNotes}
                        </span>
                      )}
                      {req.deliveredAt && (
                        <span className="font-mono tabular-nums text-emerald-700 font-medium">
                          Entregue em {formatDateTimeBr(req.deliveredAt)}
                        </span>
                      )}
                    </div>
                  )}
              </article>
            );
          })}
          </div>
        </>
      )}
    </div>
  );
}
