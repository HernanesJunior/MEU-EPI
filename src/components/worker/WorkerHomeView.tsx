import { useMemo } from 'react';
import {
  Archive,
  BadgeCheck,
  CheckCircle2,
  ClipboardList,
  Clock,
  MoreHorizontal,
  PlusSquare,
  Shield,
} from 'lucide-react';
import { formatDateTimeBr } from '../../lib/validation';
import type { EpiRequest, Organization, RequestStatus, UserProfile } from '../../types/epi';

interface WorkerHomeViewProps {
  profile: UserProfile;
  org: Organization;
  requests: EpiRequest[];
  onGoToSolicitar: () => void;
  onGoToPedidos: () => void;
}

function getShortStatusLabel(status: RequestStatus): string {
  switch (status) {
    case 'pending':
      return 'Pendente';
    case 'approved':
      return 'Aprovada';
    case 'rejected':
      return 'Recusada';
    case 'delivered':
      return 'Entregue';
  }
}

function formatShortDateBr(dateLike?: { toDate?: () => Date } | Date | null): string {
  if (!dateLike) {
    return new Intl.DateTimeFormat('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(new Date());
  }
  const date =
    typeof (dateLike as { toDate?: () => Date }).toDate === 'function'
      ? (dateLike as { toDate: () => Date }).toDate()
      : dateLike instanceof Date
        ? dateLike
        : null;
  if (!date || Number.isNaN(date.getTime())) {
    return '—';
  }
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
}

export function WorkerHomeView({
  profile,
  org,
  requests,
  onGoToSolicitar,
  onGoToPedidos,
}: WorkerHomeViewProps) {
  const firstName = useMemo(() => {
    const clean = (profile.name || 'Colaborador').trim();
    return clean.split(/\s+/)[0] || 'Colaborador';
  }, [profile.name]);

  const todayKicker = useMemo(() => {
    return new Intl.DateTimeFormat('pt-BR', {
      weekday: 'long',
      day: '2-digit',
      month: 'long',
    })
      .format(new Date())
      .toUpperCase();
  }, []);

  const activeEpisCount = useMemo(
    () =>
      requests
        .filter((r) => r.status === 'delivered')
        .reduce((acc, r) => acc + r.items.reduce((sum, i) => sum + i.quantity, 0), 0),
    [requests]
  );

  const openRequestsCount = useMemo(
    () => requests.filter((r) => r.status === 'pending' || r.status === 'approved').length,
    [requests]
  );

  const approvedCount = useMemo(
    () => requests.filter((r) => r.status === 'approved').length,
    [requests]
  );

  const latestRelevantRequest = useMemo(() => {
    return (
      requests.find((r) => r.status === 'approved') ||
      requests.find((r) => r.status === 'pending') ||
      requests[0] ||
      null
    );
  }, [requests]);

  const recentRequests = useMemo(() => requests.slice(0, 5), [requests]);

  return (
    <div className="max-w-4xl mx-auto space-y-5 sm:space-y-6">
      {/* Greeting Header */}
      <div className="space-y-1">
        <p className="text-[11px] font-bold tracking-wider text-[#066294]">{todayKicker}</p>
        <h2 className="text-2xl sm:text-3xl font-bold text-[#0F2438] tracking-tight">
          Olá, {firstName}.
        </h2>
        <p className="text-sm text-slate-500">
          Tudo certo com a sua proteção no setor {profile.sector || org.sector} hoje?
        </p>
      </div>

      {/* 2-Card KPI Row */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        <div className="bg-white border border-[#E6EEF5] rounded-2xl p-3.5 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-4">
          <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-[#EAF4FA] text-[#066294] flex items-center justify-center shrink-0">
            <BadgeCheck className="w-5 h-5" />
          </div>
          <div>
            <p className="text-2xl font-bold font-mono tabular-nums text-[#0F2438] leading-none">
              {activeEpisCount}
            </p>
            <p className="text-xs text-slate-500 mt-1.5">EPIs ativos</p>
          </div>
        </div>

        <div className="bg-white border border-[#E6EEF5] rounded-2xl p-3.5 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-4">
          <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-[#FDF0EB] text-[#EC734E] flex items-center justify-center shrink-0">
            <ClipboardList className="w-5 h-5" />
          </div>
          <div>
            <p className="text-2xl font-bold font-mono tabular-nums text-[#0F2438] leading-none">
              {openRequestsCount}
            </p>
            <p className="text-xs text-slate-500 mt-1.5">Solicitações abertas</p>
          </div>
        </div>
      </div>

      {/* Soft Sky Status Banner */}
      <button
        type="button"
        onClick={onGoToPedidos}
        className="w-full text-left bg-[#DCEEF8] hover:bg-[#D0E8F6] transition-colors rounded-2xl p-4 sm:px-5 flex items-center justify-between gap-3 sm:gap-4"
      >
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-full bg-[#066294] text-white flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[#0F2438] leading-snug">
              {approvedCount > 0
                ? 'EPI aprovado aguardando retirada'
                : openRequestsCount > 0
                  ? 'Solicitação em análise pelo Responsável'
                  : 'Tempo para retirada'}
            </p>
            <p className="text-xs text-slate-600 mt-0.5 leading-snug">
              {approvedCount > 0
                ? `${approvedCount} solicitação(ões) pronta(s) para retirada no setor.`
                : 'Acompanhe quando seu próximo EPI estará disponível.'}
            </p>
          </div>
        </div>

        <span className="text-[11px] sm:text-xs font-bold font-mono tabular-nums text-[#066294] whitespace-nowrap shrink-0">
          {formatShortDateBr(latestRelevantRequest?.reviewedAt || latestRelevantRequest?.createdAt)}
        </span>
      </button>

      {/* Acesso Rápido */}
      <section className="space-y-3">
        <h3 className="text-sm font-bold text-[#0F2438]">Acesso rápido</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
          <button
            type="button"
            onClick={onGoToSolicitar}
            className="text-left bg-[#066294] hover:bg-[#05527C] text-white rounded-2xl p-4 sm:p-5 flex items-center gap-3.5 sm:gap-4 transition-colors min-h-[68px]"
          >
            <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <PlusSquare className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold leading-snug">Solicitar EPI</p>
              <p className="text-xs text-sky-100 mt-0.5 truncate">Peça um item novo ou troca</p>
            </div>
          </button>

          <button
            type="button"
            onClick={onGoToPedidos}
            className="text-left bg-[#EC734E] hover:bg-[#DA623D] text-white rounded-2xl p-4 sm:p-5 flex items-center gap-3.5 sm:gap-4 transition-colors min-h-[68px]"
          >
            <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <Archive className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold leading-snug">Meus equipamentos</p>
              <p className="text-xs text-orange-50 mt-0.5 truncate">Confira validade e CA</p>
            </div>
          </button>
        </div>
      </section>

      {/* Últimas movimentações */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#0F2438]">Últimas movimentações</h3>
          {requests.length > 0 && (
            <button
              type="button"
              onClick={onGoToPedidos}
              className="text-xs font-semibold text-[#066294] hover:underline py-1"
            >
              Ver todas
            </button>
          )}
        </div>

        {recentRequests.length === 0 ? (
          <div className="bg-white border border-[#E6EEF5] rounded-2xl p-6 sm:p-8 text-center space-y-3">
            <p className="text-sm font-semibold text-[#0F2438]">
              Nenhuma movimentação registrada ainda
            </p>
            <p className="text-xs text-slate-500">
              Solicite seus equipamentos pelo catálogo para acompanhar aprovações e retiradas aqui.
            </p>
            <button
              type="button"
              onClick={onGoToSolicitar}
              className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#066294] hover:bg-[#05527C] rounded-xl transition-colors"
            >
              <PlusSquare className="w-3.5 h-3.5" />
              Fazer primeira solicitação
            </button>
          </div>
        ) : (
          <div className="bg-white border border-[#E6EEF5] rounded-2xl divide-y divide-[#EEF3F8] overflow-hidden">
            {recentRequests.map((req) => {
              const titleText =
                req.items.length === 1
                  ? req.items[0].epiName
                  : `${req.items[0]?.epiName || 'EPI'} (+${req.items.length - 1})`;
              return (
                <button
                  key={req.id}
                  type="button"
                  onClick={onGoToPedidos}
                  className="w-full text-left px-4 sm:px-5 py-3.5 sm:py-4 hover:bg-[#F8FBFE] transition-colors flex items-center justify-between gap-3 sm:gap-4"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-10 h-10 rounded-full bg-[#EAF4FA] text-[#066294] flex items-center justify-center shrink-0">
                      <Shield className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#0F2438] truncate">{titleText}</p>
                      <p className="text-xs text-slate-500 mt-0.5 truncate">
                        Solicitado em{' '}
                        <span className="font-mono tabular-nums">
                          {formatDateTimeBr(req.createdAt)}
                        </span>{' '}
                        · Status: {getShortStatusLabel(req.status)}
                      </p>
                    </div>
                  </div>

                  <div className="shrink-0">
                    {req.status === 'delivered' || req.status === 'approved' ? (
                      <CheckCircle2 className="w-4 h-4 text-[#066294]" />
                    ) : req.status === 'pending' ? (
                      <Clock className="w-4 h-4 text-[#EC734E]" />
                    ) : (
                      <MoreHorizontal className="w-4 h-4 text-slate-400" />
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
