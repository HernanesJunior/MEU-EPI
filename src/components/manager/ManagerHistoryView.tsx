import { useMemo, useState } from 'react';
import { ChevronDown, Download, FileSpreadsheet, FileText, Search } from 'lucide-react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { RequestStatusLabel } from '../StatusBadge';
import { formatDateTimeBr, sanitizeCsvCell } from '../../lib/validation';
import type { EpiRequest, Organization, RequestStatus } from '../../types/epi';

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

interface ManagerHistoryViewProps {
  org: Organization;
  requests: EpiRequest[];
  onOpenSpreadsheets?: () => void;
}

export function ManagerHistoryView({
  org,
  requests,
  onOpenSpreadsheets,
}: ManagerHistoryViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | RequestStatus>('all');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  function toggleExpanded(id: string) {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return requests.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (term) {
        const hit =
          r.requesterName.toLowerCase().includes(term) ||
          r.sector.toLowerCase().includes(term) ||
          r.items.some(
            (i) => i.epiName.toLowerCase().includes(term) || i.ca.toLowerCase().includes(term)
          );
        if (!hit) return false;
      }
      return true;
    });
  }, [requests, statusFilter, search]);

  function handleExportCsv() {
    const headers = [
      'ID',
      'Data Solicitação',
      'Colaborador',
      'Setor',
      'Status',
      'Itens (CA / Tam / Qtd)',
      'Observação Responsável',
      'Data Entrega',
    ];
    const rows = filtered.map((r) => [
      sanitizeCsvCell(r.id),
      sanitizeCsvCell(formatDateTimeBr(r.createdAt)),
      sanitizeCsvCell(r.requesterName),
      sanitizeCsvCell(r.sector),
      sanitizeCsvCell(r.status),
      sanitizeCsvCell(
        r.items.map((i) => `${i.epiName} (${i.ca}, Tam ${i.size}, Qtd ${i.quantity})`).join(' | ')
      ),
      sanitizeCsvCell(r.managerNotes || ''),
      sanitizeCsvCell(formatDateTimeBr(r.deliveredAt)),
    ]);

    const csvContent = [headers.map(sanitizeCsvCell).join(','), ...rows.map((r) => r.join(','))].join(
      '\n'
    );
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `historico-epi-${org.id}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  function handleExportPdf() {
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    const sectorTitle = org.sector || org.name;
    const generatedAt = formatDateTimeBr(new Date());

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(15, 36, 56);
    doc.text('MEU EPI — Histórico de Solicitações e Entregas', 14, 16);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(71, 85, 105);
    doc.text(
      `Setor: ${sectorTitle}   |   Registros exportados: ${filtered.length}   |   Emitido em: ${generatedAt}`,
      14,
      22
    );

    autoTable(doc, {
      startY: 27,
      head: [[
        'Data Solicitação',
        'Colaborador / Posto',
        'Equipamentos (CA · Tam · Qtd)',
        'Status',
        'Observação',
        'Entrega',
      ]],
      body: filtered.map((r) => [
        formatDateTimeBr(r.createdAt),
        `${r.requesterName}\n${r.sector}`,
        r.items
          .map((i) => `${i.quantity}x ${i.epiName} (${i.ca || 'S/ CA'} · Tam. ${i.size})`)
          .join('\n'),
        getStatusLabelPt(r.status),
        r.managerNotes || '—',
        formatDateTimeBr(r.deliveredAt),
      ]),
      styles: {
        font: 'helvetica',
        fontSize: 8.5,
        cellPadding: 3,
        textColor: [15, 36, 56],
        valign: 'top',
      },
      headStyles: {
        fillColor: [6, 98, 148],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
      },
      alternateRowStyles: {
        fillColor: [244, 248, 251],
      },
      columnStyles: {
        0: { cellWidth: 32 },
        1: { cellWidth: 44 },
        2: { cellWidth: 94 },
        3: { cellWidth: 24 },
        4: { cellWidth: 45 },
        5: { cellWidth: 30 },
      },
      didDrawPage: (data) => {
        const pageCount = doc.getNumberOfPages();
        doc.setFontSize(8);
        doc.setTextColor(100, 116, 139);
        doc.text(
          `Página ${data.pageNumber} de ${pageCount}`,
          doc.internal.pageSize.getWidth() - 14,
          doc.internal.pageSize.getHeight() - 8,
          { align: 'right' }
        );
      },
    });

    doc.save(`historico-epi-${org.id}.pdf`);
  }

  return (
    <div className="space-y-4">
      <div className="bg-white border border-[#E6EEF5] rounded-2xl p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 sm:gap-3 shadow-[0_2px_12px_-4px_rgba(15,36,56,0.03)]">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1 min-w-0">
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar colaborador, setor ou CA..."
              className="w-full h-10 pl-9 pr-3 text-xs bg-[#F4F8FB] border border-[#E6EEF5] rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#066294]"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | RequestStatus)}
            className="w-full sm:w-44 h-10 px-3 text-xs bg-white border border-[#D8E5F0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#066294]"
          >
            <option value="all">Todos os status</option>
            <option value="pending">Pendente</option>
            <option value="approved">Aprovada</option>
            <option value="delivered">Entregue</option>
            <option value="rejected">Recusada</option>
          </select>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filtered.length === 0}
            className="h-10 inline-flex items-center justify-center gap-2 px-3.5 text-xs font-semibold text-[#066294] bg-[#EAF4FA] hover:bg-[#DCEEF8] disabled:opacity-50 rounded-xl transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Exportar CSV
          </button>

          <button
            type="button"
            onClick={handleExportPdf}
            disabled={filtered.length === 0}
            className="h-10 inline-flex items-center justify-center gap-2 px-3.5 text-xs font-semibold text-white bg-[#066294] hover:bg-[#05527C] disabled:opacity-50 rounded-xl transition-colors whitespace-nowrap shrink-0"
          >
            <FileText className="w-3.5 h-3.5" />
            Exportar PDF
          </button>

          {onOpenSpreadsheets && (
            <button
              type="button"
              onClick={onOpenSpreadsheets}
              className="col-span-2 sm:col-span-1 h-10 inline-flex items-center justify-center gap-2 px-3.5 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Planilhas / Excel
            </button>
          )}
        </div>
      </div>

      {/* Mobile Stacked Expandable Cards (matches reference style) */}
      <div className="block md:hidden space-y-2.5">
        {filtered.length === 0 ? (
          <div className="bg-white border border-[#E6EEF5] rounded-2xl py-10 px-4 text-center text-xs text-slate-500">
            Nenhum registro encontrado para o filtro selecionado.
          </div>
        ) : (
          filtered.map((req) => {
            const isExpanded = Boolean(expandedIds[req.id]);
            const totalItems = req.items.reduce((acc, item) => acc + item.quantity, 0);
            return (
              <div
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
                      {totalItems} {totalItems === 1 ? 'item' : 'itens'} · {getStatusLabelPt(req.status)} · {formatDateTimeBr(req.createdAt)}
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
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500">Posto: <strong className="text-[#0F2438]">{req.sector}</strong></span>
                      <RequestStatusLabel status={req.status} />
                    </div>

                    <div className="space-y-1.5">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                        Equipamentos
                      </p>
                      <ul className="space-y-1.5">
                        {req.items.map((item, i) => (
                          <li
                            key={i}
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

                    {req.managerNotes && (
                      <div className="p-2.5 rounded-xl bg-[#EAF4FA] border border-[#CBE2F2] text-[#0F2438]">
                        <span className="font-semibold">Obs. Responsável: </span>
                        {req.managerNotes}
                      </div>
                    )}

                    <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
                      <span>Data entrega:</span>
                      <span className="font-mono tabular-nums font-medium text-[#0F2438]">
                        {formatDateTimeBr(req.deliveredAt)}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Desktop Table View */}
      <div className="hidden md:block bg-white border border-[#E6EEF5] rounded-2xl overflow-hidden shadow-[0_2px_12px_-4px_rgba(15,36,56,0.03)]">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F4F8FB] text-slate-500 border-b border-[#E6EEF5]">
              <tr>
                <th className="py-3 px-4 font-medium">Data</th>
                <th className="py-3 px-4 font-medium">Colaborador</th>
                <th className="py-3 px-4 font-medium">Equipamentos</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium text-right">Entrega</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F6FA]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-slate-500">
                    Nenhum registro encontrado para o filtro selecionado.
                  </td>
                </tr>
              ) : (
                filtered.map((req) => (
                  <tr key={req.id} className="hover:bg-[#F4F8FB]/70 align-top">
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {formatDateTimeBr(req.createdAt)}
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-semibold text-[#0F2438]">{req.requesterName}</p>
                      <p className="text-[11px] text-slate-500">{req.sector}</p>
                    </td>
                    <td className="py-3 px-4">
                      <ul className="space-y-0.5">
                        {req.items.map((item, i) => (
                          <li key={i} className="text-slate-700">
                            <span className="font-mono tabular-nums font-semibold text-[#0F2438]">
                              {item.quantity}x
                            </span>{' '}
                            {item.epiName}{' '}
                            <span className="text-slate-400 font-mono tabular-nums">
                              ({item.ca} · Tam. {item.size})
                            </span>
                          </li>
                        ))}
                      </ul>
                    </td>
                    <td className="py-3 px-4">
                      <RequestStatusLabel status={req.status} />
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {formatDateTimeBr(req.deliveredAt)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
