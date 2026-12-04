import { useMemo, useState } from 'react';
import { CalendarClock, ChevronDown, MessageSquare, PackageCheck } from 'lucide-react';
import { RequestStatusLabel } from '../StatusBadge';
import { formatDateTimeBr } from '../../lib/validation';
import type { EpiRequest, RequestStatus } from '../../types/epi';

interface WorkerRequestsViewProps {
  requests: EpiRequest[];
  onGoToCatalog: () => void;
}

type FilterOption = 'all' | RequestStatus;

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

export function WorkerRequestsView({ requests, onGoToCatalog }: WorkerRequestsViewProps) {
  const [filter, setFilter] = useState<FilterOption>('all');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  function toggleExpanded(id: string) {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  const counts = useMemo(() => {
    return {
      all: requests.length,
      pending: requests.filter((r) => r.status === 'pending').length,
      approved: requests.filter((r) => r.status === 'approved').length,
      rejected: requests.filter((r) => r.status === 'rejected').length,
      delivered: requests.filter((r) => r.status === 'delivered').length,
    };
  }, [requests]);

  const filtered = useMemo(() => {
    if (filter === 'all') return requests;
    return requests.filter((r) => r.status === filter);
  }, [requests, filter]);

  const totalDeliveredUnits = useMemo(
    () =>
      requests
        .filter((r) => r.status === 'delivered')
        .reduce((acc, r) => acc + r.items.reduce((s, i) => s + i.quantity, 0), 0),
    [requests]
  );

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
        <div className="bg-white border border-[#E6EEF5] rounded-2xl p-3.5 sm:p-4 flex flex-col justify-between gap-1.5 shadow-[0_2px_12px_-4px_rgba(15,36,56,0.03)]">
          <p className="text-xs text-slate-500 leading-snug">Pendentes</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#EC734E]">
            {counts.pending}
          </p>
        </div>
        <div className="bg-white border border-[#E6EEF5] rounded-2xl p-3.5 sm:p-4 flex flex-col justify-between gap-1.5 shadow-[0_2px_12px_-4px_rgba(15,36,56,0.03)]">
          <p className="text-xs text-slate-500 leading-snug">
            Aprovadas <span className="hidden sm:inline">(aguardando retirada)</span>
            <span className="sm:hidden">(retirada)</span>
          </p>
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
          <p className="text-xs text-slate-500 leading-snug">Total de EPIs retirados</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#0F2438]">
            {totalDeliveredUnits}
          </p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 p-1.5 bg-[#EAF4FA] rounded-2xl w-full sm:w-auto">
          {(
            [
              { id: 'all', label: `Todos (${counts.all})` },
              { id: 'pending', label: `Pendente (${counts.pending})` },
              { id: 'approved', label: `Aprovada (${counts.approved})` },
              { id: 'rejected', label: `Recusada (${counts.rejected})` },
              { id: 'delivered', label: `Entregue (${counts.delivered})` },
            ] as { id: FilterOption; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`flex-1 sm:flex-initial min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-xl transition-colors whitespace-nowrap text-center ${
                filter === tab.id
                  ? 'bg-white text-[#066294] font-semibold shadow-sm'
                  : 'text-slate-600 hover:text-[#066294]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onGoToCatalog}
          className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center px-4 py-2.5 text-xs sm:text-sm font-semibold text-white bg-[#066294] hover:bg-[#05527C] rounded-xl transition-colors whitespace-nowrap shrink-0"
        >
          Nova Solicitação de EPI
        </button>
      </div>

      {/* Requests List */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-[#E6EEF5] rounded-2xl p-6 sm:p-10 text-center space-y-3">
          <p className="text-sm font-semibold text-[#0F2438]">
            Nenhuma solicitação nesta visualização
          </p>
          <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
            Quando você solicitar EPIs pelo catálogo, o andamento e o histórico de retiradas aparecerão aqui em tempo real.
          </p>
          <button
            type="button"
            onClick={onGoToCatalog}
            className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#066294] hover:bg-[#05527C] rounded-xl transition-colors"
          >
            Ir para Solicitar EPI
          </button>
        </div>
      ) : (
        <>
          {/* Mobile Stacked Expandable Cards */}
          <div className="block md:hidden space-y-2.5">
            {filtered.map((req) => {
              const isExpanded = Boolean(expandedIds[req.id]);
              const totalItems = req.items.reduce((acc, item) => acc + item.quantity, 0);
              const mainItemName =
                req.items.length === 1
                  ? req.items[0].epiName
                  : `${req.items[0]?.epiName || 'Pedido'} (+${req.items.length - 1})`;
              return (
                <article
                  key={req.id}
                  className="bg-white border border-[#E6EEF5] rounded-2xl overflow-hidden shadow-[0_2px_10px_-4px_rgba(15,36,56,0.04)]"
                >
                  <button
                    type="button"
                    onClick={() => toggleExpanded(req.id)}
                    className="w-full min-h-[56px] px-4 py-3.5 flex items-center justify-between gap-3 text-left"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#0F2438] truncate">{mainItemName}</p>
                      <p className="text-xs text-slate-500 mt-0.5 truncate">
                        #{req.id.slice(-8).toUpperCase()} · {totalItems}{' '}
                        {totalItems === 1 ? 'item' : 'itens'} · {getStatusLabelPt(req.status)}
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
                    <div className="px-4 pb-4 pt-3 border-t border-[#EEF3F8] space-y-3 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-slate-500 font-mono tabular-nums">
                          {formatDateTimeBr(req.createdAt)} · {req.sector}
                        </span>
                        <RequestStatusLabel status={req.status} />
                      </div>

                      <div className="space-y-1.5">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                          Equipamentos
                        </p>
                        <ul className="space-y-1.5">
                          {req.items.map((item, idx) => (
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
                            </li>
                          ))}
                        </ul>
                      </div>

                      {req.workerNotes && (
                        <div className="p-2.5 rounded-xl bg-[#F4F8FB] border border-[#E6EEF5]">
                          <p className="font-semibold text-[#0F2438] mb-0.5">Sua observação</p>
                          <p className="text-slate-600">{req.workerNotes}</p>
                        </div>
                      )}

                      {req.managerNotes && (
                        <div className="p-2.5 rounded-xl bg-[#DCEEF8] border border-[#CBE2F2]">
                          <p className="font-semibold text-[#066294] inline-flex items-center gap-1.5 mb-0.5">
                            <MessageSquare className="w-3.5 h-3.5" />
                            Observação do Responsável
                          </p>
                          <p className="text-[#0F2438]">{req.managerNotes}</p>
                        </div>
                      )}

                      {req.deliveredAt && (
                        <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center gap-2 text-emerald-900">
                          <PackageCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                          <span>
                            Retirada confirmada em{' '}
                            <strong className="font-mono tabular-nums">
                              {formatDateTimeBr(req.deliveredAt)}
                            </strong>
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>

          {/* Desktop Requests List */}
          <div className="hidden md:block space-y-4">
          {filtered.map((req) => (
            <article
              key={req.id}
              className="bg-white border border-[#E6EEF5] rounded-2xl p-5 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EEF3F8] pb-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span className="font-mono tabular-nums font-semibold text-[#066294]">
                      #{req.id.slice(-8).toUpperCase()}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                      <CalendarClock className="w-3.5 h-3.5" />
                      {formatDateTimeBr(req.createdAt)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{req.sector}</span>
                  </div>
                </div>
                <RequestStatusLabel status={req.status} />
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="text-slate-500 border-b border-[#EEF3F8]">
                      <th className="py-2 pr-4 font-medium">Equipamento</th>
                      <th className="py-2 px-3 font-medium">CA</th>
                      <th className="py-2 px-3 font-medium">Tamanho</th>
                      <th className="py-2 pl-3 text-right font-medium">Qtd.</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF3F8]">
                    {req.items.map((item, idx) => (
                      <tr key={`${item.epiId}_${item.size}_${idx}`}>
                        <td className="py-2 pr-4 font-medium text-[#0F2438]">{item.epiName}</td>
                        <td className="py-2 px-3 font-mono tabular-nums text-slate-600">
                          {item.ca}
                        </td>
                        <td className="py-2 px-3 text-slate-700">{item.size}</td>
                        <td className="py-2 pl-3 text-right font-mono tabular-nums font-semibold text-[#0F2438]">
                          {item.quantity}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {(req.workerNotes || req.managerNotes || req.deliveredAt) && (
                <div className="pt-2 border-t border-[#EEF3F8] grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  {req.workerNotes && (
                    <div className="p-3 rounded-xl bg-[#F4F8FB] border border-[#E6EEF5]">
                      <p className="font-semibold text-[#0F2438] mb-0.5">Sua observação</p>
                      <p className="text-slate-600">{req.workerNotes}</p>
                    </div>
                  )}

                  {req.managerNotes && (
                    <div className="p-3 rounded-xl bg-[#DCEEF8] border border-[#CBE2F2]">
                      <p className="font-semibold text-[#066294] inline-flex items-center gap-1.5 mb-0.5">
                        <MessageSquare className="w-3.5 h-3.5" />
                        Observação do Responsável
                      </p>
                      <p className="text-[#0F2438]">{req.managerNotes}</p>
                    </div>
                  )}

                  {req.deliveredAt && (
                    <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 md:col-span-2 flex items-center gap-2 text-emerald-900">
                      <PackageCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                      <span>
                        Retirada confirmada pelo Responsável em{' '}
                        <strong className="font-mono tabular-nums">
                          {formatDateTimeBr(req.deliveredAt)}
                        </strong>
                      </span>
                    </div>
                  )}
                </div>
              )}
            </article>
          ))}
          </div>
        </>
      )}
    </div>
  );
}
