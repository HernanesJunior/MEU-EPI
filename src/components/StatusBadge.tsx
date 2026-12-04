import { CheckCircle2, Clock, PackageCheck, ShieldAlert, UserCheck, UserMinus, XCircle } from 'lucide-react';
import type { MemberStatus, RequestStatus } from '../types/epi';

export function RequestStatusLabel({ status }: { status: RequestStatus }) {
  switch (status) {
    case 'pending':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-[#FDF0EB] text-[#C85634] border border-[#F8D6C9] whitespace-nowrap shrink-0">
          <Clock className="w-3.5 h-3.5 text-[#EC734E]" />
          Pendente
        </span>
      );
    case 'approved':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-[#EAF4FA] text-[#066294] border border-[#CBE2F2] whitespace-nowrap shrink-0">
          <CheckCircle2 className="w-3.5 h-3.5 text-[#066294]" />
          Aprovada
        </span>
      );
    case 'rejected':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-red-50 text-red-700 border border-red-200 whitespace-nowrap shrink-0">
          <XCircle className="w-3.5 h-3.5 text-red-600" />
          Recusada
        </span>
      );
    case 'delivered':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap shrink-0">
          <PackageCheck className="w-3.5 h-3.5 text-emerald-600" />
          Entregue
        </span>
      );
  }
}

export function MemberStatusLabel({ status }: { status: MemberStatus }) {
  switch (status) {
    case 'active':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#066294] whitespace-nowrap shrink-0">
          <UserCheck className="w-3.5 h-3.5" />
          Ativo
        </span>
      );
    case 'away':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#EC734E] whitespace-nowrap shrink-0">
          <UserMinus className="w-3.5 h-3.5" />
          Afastado
        </span>
      );
    case 'terminated':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 whitespace-nowrap shrink-0">
          <ShieldAlert className="w-3.5 h-3.5" />
          Acesso encerrado
        </span>
      );
  }
}
