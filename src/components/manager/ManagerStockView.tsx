import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Boxes,
  Check,
  Copy,
  PackageCheck,
  PackagePlus,
  Pencil,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { EpiArtwork } from '../EpiArtwork';
import { adjustCatalogStock, updateCatalogStock } from '../../services/epiService';
import { BLUEPRINT_LIMITS } from '../../lib/validation';
import type { CatalogItem, Organization } from '../../types/epi';

interface ManagerStockViewProps {
  org: Organization;
  catalog: CatalogItem[];
  onOpenCatalog?: () => void;
}

type StockFilter = 'all' | 'reorder' | 'ok' | 'untracked';
type StockLevel = 'ok' | 'low' | 'empty' | 'untracked';

function getItemStockLevel(item: CatalogItem): StockLevel {
  if (typeof item.stockQuantity !== 'number') return 'untracked';
  if (item.stockQuantity <= 0) return 'empty';
  const minAlert = typeof item.minStockAlert === 'number' ? item.minStockAlert : 10;
  if (item.stockQuantity <= minAlert) return 'low';
  return 'ok';
}

function StockStatusTag({ level }: { level: StockLevel }) {
  switch (level) {
    case 'ok':
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg whitespace-nowrap">
          <PackageCheck className="w-3 h-3" />
          Estoque OK
        </span>
      );
    case 'low':
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-[#FDF0EB] text-[#C44D27] border border-[#F5C5B3] rounded-lg whitespace-nowrap">
          <AlertTriangle className="w-3 h-3" />
          Hora de repor
        </span>
      );
    case 'empty':
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-red-50 text-red-700 border border-red-200 rounded-lg whitespace-nowrap">
          <AlertTriangle className="w-3 h-3" />
          Sem estoque
        </span>
      );
    case 'untracked':
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-slate-100 text-slate-600 border border-slate-200 rounded-lg whitespace-nowrap">
          Sem controle
        </span>
      );
  }
}

export function ManagerStockView({ org, catalog, onOpenCatalog }: ManagerStockViewProps) {
  const [filter, setFilter] = useState<StockFilter>('all');
  const [search, setSearch] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [copiedRestock, setCopiedRestock] = useState(false);

  // Restock (+) modal state
  const [restockItem, setRestockItem] = useState<CatalogItem | null>(null);
  const [restockAmount, setRestockAmount] = useState<number>(50);
  const [savingRestock, setSavingRestock] = useState(false);

  // Edit exact stock + min alert modal state
  const [editItem, setEditItem] = useState<CatalogItem | null>(null);
  const [editStockQty, setEditStockQty] = useState<string>('0');
  const [editMinAlert, setEditMinAlert] = useState<string>('10');
  const [savingEdit, setSavingEdit] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const summary = useMemo(() => {
    let totalUnits = 0;
    let okCount = 0;
    let lowCount = 0;
    let emptyCount = 0;
    let untrackedCount = 0;

    for (const item of catalog) {
      const level = getItemStockLevel(item);
      if (typeof item.stockQuantity === 'number') {
        totalUnits += item.stockQuantity;
      }
      if (level === 'ok') okCount += 1;
      else if (level === 'low') lowCount += 1;
      else if (level === 'empty') emptyCount += 1;
      else untrackedCount += 1;
    }

    return {
      totalUnits,
      okCount,
      lowCount,
      emptyCount,
      untrackedCount,
      reorderCount: lowCount + emptyCount,
    };
  }, [catalog]);

  const reorderItems = useMemo(
    () =>
      catalog.filter((item) => {
        const level = getItemStockLevel(item);
        return level === 'low' || level === 'empty';
      }),
    [catalog]
  );

  const filteredCatalog = useMemo(() => {
    const term = search.trim().toLowerCase();
    return catalog
      .filter((item) => {
        const level = getItemStockLevel(item);
        if (filter === 'reorder' && level !== 'low' && level !== 'empty') return false;
        if (filter === 'ok' && level !== 'ok') return false;
        if (filter === 'untracked' && level !== 'untracked') return false;

        if (term) {
          const hit =
            item.name.toLowerCase().includes(term) ||
            item.category.toLowerCase().includes(term) ||
            (item.ca || '').toLowerCase().includes(term);
          if (!hit) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const rank: Record<StockLevel, number> = { empty: 0, low: 1, untracked: 2, ok: 3 };
        const diff = rank[getItemStockLevel(a)] - rank[getItemStockLevel(b)];
        if (diff !== 0) return diff;
        return a.name.localeCompare(b.name, 'pt-BR');
      });
  }, [catalog, filter, search]);

  function openRestockModal(item: CatalogItem) {
    setModalError(null);
    setRestockItem(item);
    setRestockAmount(50);
  }

  function openEditModal(item: CatalogItem) {
    setModalError(null);
    setEditItem(item);
    setEditStockQty(typeof item.stockQuantity === 'number' ? String(item.stockQuantity) : '0');
    setEditMinAlert(typeof item.minStockAlert === 'number' ? String(item.minStockAlert) : '10');
  }

  async function handleConfirmRestock(e: React.FormEvent) {
    e.preventDefault();
    if (!restockItem) return;
    if (!Number.isFinite(restockAmount) || restockAmount < 1) {
      setModalError('Informe uma quantidade de entrada válida (mínimo 1).');
      return;
    }
    setModalError(null);
    setSavingRestock(true);
    try {
      const current = typeof restockItem.stockQuantity === 'number' ? restockItem.stockQuantity : 0;
      const minAlert =
        typeof restockItem.minStockAlert === 'number' ? restockItem.minStockAlert : 10;
      const next = await adjustCatalogStock({
        orgId: org.id,
        epiId: restockItem.id,
        currentStock: current,
        delta: Math.round(restockAmount),
        minStockAlert:
          typeof restockItem.minStockAlert === 'number' ? undefined : minAlert,
      });
      setFeedback(
        `Entrada registrada: +${Math.round(restockAmount)} un. de "${restockItem.name}". Saldo atual: ${next} un.`
      );
      setRestockItem(null);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Não foi possível atualizar o estoque.');
    } finally {
      setSavingRestock(false);
    }
  }

  async function handleConfirmEditStock(e: React.FormEvent) {
    e.preventDefault();
    if (!editItem) return;
    const parsedStock = Number(editStockQty);
    const parsedMin = Number(editMinAlert);
    if (!Number.isFinite(parsedStock) || parsedStock < 0 || parsedStock > BLUEPRINT_LIMITS.STOCK_MAX) {
      setModalError(`Informe uma quantidade entre 0 e ${BLUEPRINT_LIMITS.STOCK_MAX}.`);
      return;
    }
    if (!Number.isFinite(parsedMin) || parsedMin < 0 || parsedMin > BLUEPRINT_LIMITS.STOCK_MAX) {
      setModalError(`Informe um estoque mínimo entre 0 e ${BLUEPRINT_LIMITS.STOCK_MAX}.`);
      return;
    }

    setModalError(null);
    setSavingEdit(true);
    try {
      await updateCatalogStock({
        orgId: org.id,
        epiId: editItem.id,
        stockQuantity: Math.round(parsedStock),
        minStockAlert: Math.round(parsedMin),
      });
      setFeedback(
        `Estoque de "${editItem.name}" atualizado para ${Math.round(parsedStock)} un. (alerta com ${Math.round(parsedMin)} un.).`
      );
      setEditItem(null);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Não foi possível salvar o estoque.');
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleCopyRestockList() {
    if (reorderItems.length === 0) return;
    const lines = reorderItems.map((item) => {
      const current = item.stockQuantity ?? 0;
      const min = item.minStockAlert ?? 10;
      const caPart = item.ca ? ` (${item.ca})` : '';
      return `- ${item.name}${caPart}: atual ${current} un. | mínimo ${min} un.`;
    });
    const text = `Lista de reposição de EPIs — ${org.name}:\n${lines.join('\n')}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedRestock(true);
      setTimeout(() => setCopiedRestock(false), 2500);
    } catch {
      // ignore clipboard errors in restricted frames
    }
  }

  return (
    <div className="space-y-4 sm:space-y-6">
      {feedback && (
        <div className="p-3.5 rounded-2xl bg-[#DCEEF8] border border-[#BFDFF2] text-xs text-[#0F2438] font-medium">
          {feedback}
        </div>
      )}

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
        <div className="bg-white border border-[#E6EEF5] rounded-2xl p-3.5 sm:p-4 flex flex-col justify-between gap-1.5 shadow-[0_2px_12px_-4px_rgba(15,36,56,0.03)]">
          <p className="text-xs text-slate-500 leading-snug">Total em estoque</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#0F2438]">
            {summary.totalUnits} <span className="text-xs font-normal text-slate-500">un.</span>
          </p>
        </div>
        <div className="bg-white border border-[#E6EEF5] rounded-2xl p-3.5 sm:p-4 flex flex-col justify-between gap-1.5 shadow-[0_2px_12px_-4px_rgba(15,36,56,0.03)]">
          <p className="text-xs text-slate-500 leading-snug">Nível normal</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-emerald-700">
            {summary.okCount}
          </p>
        </div>
        <div className="bg-white border border-[#E6EEF5] rounded-2xl p-3.5 sm:p-4 flex flex-col justify-between gap-1.5 shadow-[0_2px_12px_-4px_rgba(15,36,56,0.03)]">
          <p className="text-xs text-slate-500 leading-snug">Hora de repor</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#EC734E]">
            {summary.lowCount}
          </p>
        </div>
        <div className="bg-white border border-[#E6EEF5] rounded-2xl p-3.5 sm:p-4 flex flex-col justify-between gap-1.5 shadow-[0_2px_12px_-4px_rgba(15,36,56,0.03)]">
          <p className="text-xs text-slate-500 leading-snug">Sem estoque (0 un.)</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-red-700">
            {summary.emptyCount}
          </p>
        </div>
      </div>

      {/* Low Stock Alert Banner */}
      {summary.reorderCount > 0 && (
        <div className="bg-[#FDF0EB] border border-[#F5C5B3] rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="w-9 h-9 rounded-xl bg-white border border-[#F5C5B3] text-[#EC734E] flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-[#0F2438]">
                {summary.reorderCount === 1
                  ? '1 EPI atingiu o limite mínimo para reposição'
                  : `${summary.reorderCount} EPIs atingiram o limite mínimo para reposição`}
              </h2>
              <p className="text-xs text-slate-700 mt-0.5 leading-relaxed">
                Solicite compra ou reposição antes que acabe. A cada entrega confirmada, o sistema desconta automaticamente do saldo.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2 shrink-0 w-full md:w-auto">
            <button
              type="button"
              onClick={() => setFilter('reorder')}
              className="w-full sm:w-auto min-h-[40px] px-3.5 py-2 text-xs font-semibold text-white bg-[#EC734E] hover:bg-[#DA623D] rounded-xl transition-colors whitespace-nowrap"
            >
              Ver itens para repor
            </button>
            <button
              type="button"
              onClick={() => void handleCopyRestockList()}
              className="w-full sm:w-auto min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0F2438] bg-white hover:bg-[#F4F8FB] border border-[#E6EEF5] rounded-xl transition-colors whitespace-nowrap"
            >
              {copiedRestock ? (
                <Check className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              {copiedRestock ? 'Lista copiada!' : 'Copiar lista de compra'}
            </button>
          </div>
        </div>
      )}

      {/* Untracked Reminder */}
      {summary.untrackedCount > 0 && summary.reorderCount === 0 && (
        <div className="bg-white border border-[#E6EEF5] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="w-8 h-8 rounded-xl bg-[#EAF4FA] text-[#066294] flex items-center justify-center shrink-0">
              <Boxes className="w-4 h-4" />
            </span>
            <div>
              <p className="text-xs font-semibold text-[#0F2438]">
                {summary.untrackedCount}{' '}
                {summary.untrackedCount === 1
                  ? 'EPI ainda está sem quantidade inicial definida'
                  : 'EPIs ainda estão sem quantidade inicial definida'}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Clique em <strong>Ajustar</strong> no equipamento para informar quantas unidades existem hoje e o alerta mínimo.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1.5 bg-white border border-[#E6EEF5] rounded-2xl w-full lg:w-auto">
          {(
            [
              { id: 'all', label: `Todos (${catalog.length})` },
              { id: 'reorder', label: `Precisa repor (${summary.reorderCount})` },
              { id: 'ok', label: `Normal (${summary.okCount})` },
              { id: 'untracked', label: `Sem controle (${summary.untrackedCount})` },
            ] as { id: StockFilter; label: string }[]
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
            placeholder="Buscar EPI ou CA..."
            className="w-full h-10 pl-9 pr-3 text-xs bg-white border border-[#E6EEF5] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#066294]"
          />
        </div>
      </div>

      {catalog.length === 0 ? (
        <div className="bg-white border border-[#E6EEF5] rounded-2xl p-6 sm:p-10 text-center space-y-3">
          <p className="text-sm font-semibold text-[#0F2438]">Nenhum EPI cadastrado no catálogo</p>
          <p className="text-xs text-slate-500">
            Cadastre os equipamentos no catálogo para controlar as quantidades em estoque.
          </p>
          {onOpenCatalog && (
            <button
              type="button"
              onClick={onOpenCatalog}
              className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#066294] hover:bg-[#05527C] rounded-xl transition-colors"
            >
              Ir para Catálogo de EPIs
            </button>
          )}
        </div>
      ) : filteredCatalog.length === 0 ? (
        <div className="bg-white border border-[#E6EEF5] rounded-2xl p-6 sm:p-10 text-center space-y-1.5">
          <p className="text-sm font-semibold text-[#0F2438]">
            Nenhum equipamento encontrado neste filtro
          </p>
          <p className="text-xs text-slate-500">
            Altere o filtro acima ou limpe o campo de busca.
          </p>
        </div>
      ) : (
        <>
          {/* Mobile Stock Cards */}
          <div className="block md:hidden space-y-3">
            {filteredCatalog.map((item) => {
              const level = getItemStockLevel(item);
              const hasStock = typeof item.stockQuantity === 'number';
              const minAlert = typeof item.minStockAlert === 'number' ? item.minStockAlert : 10;
              const barPct = hasStock
                ? Math.min(100, Math.round(((item.stockQuantity ?? 0) / Math.max(minAlert * 2, 1)) * 100))
                : 0;

              return (
                <article
                  key={item.id}
                  className="bg-white border border-[#E6EEF5] rounded-2xl p-4 space-y-3 shadow-[0_2px_10px_-4px_rgba(15,36,56,0.04)]"
                >
                  <div className="flex items-start gap-3">
                    <EpiArtwork
                      imageUrl={item.imageUrl}
                      category={item.category}
                      name={item.name}
                      className="w-12 h-12 rounded-xl border border-[#E6EEF5] shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-bold text-[#0F2438] leading-snug">
                          {item.name}
                        </h3>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                        {item.category} · {item.ca || 'CA a definir'}
                      </p>
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-[#F4F8FB] border border-[#E6EEF5] space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-[11px] text-slate-500">Disponível</p>
                        <p className="text-lg font-bold font-mono tabular-nums text-[#0F2438]">
                          {hasStock ? `${item.stockQuantity} un.` : '—'}
                        </p>
                      </div>
                      <StockStatusTag level={level} />
                    </div>

                    {hasStock && (
                      <>
                        <div className="w-full h-1.5 bg-[#E6EEF5] rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${
                              level === 'empty'
                                ? 'bg-red-600'
                                : level === 'low'
                                  ? 'bg-[#EC734E]'
                                  : 'bg-emerald-600'
                            }`}
                            style={{ width: `${Math.max(level === 'empty' ? 0 : 8, barPct)}%` }}
                          />
                        </div>
                        <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                          Alerta de reposição: a partir de {minAlert} un.
                        </p>
                      </>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openRestockModal(item)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#066294] hover:bg-[#05527C] rounded-xl transition-colors"
                    >
                      <PackagePlus className="w-3.5 h-3.5" />
                      Entrada (+)
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditModal(item)}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#066294] bg-[#EAF4FA] hover:bg-[#DCEEF8] rounded-xl transition-colors"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      Ajustar
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Desktop Stock Table */}
          <div className="hidden md:block bg-white border border-[#E6EEF5] rounded-2xl overflow-hidden shadow-[0_2px_12px_-4px_rgba(15,36,56,0.03)]">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F4F8FB] text-slate-500 border-b border-[#E6EEF5]">
                  <tr>
                    <th className="py-3 px-4 font-medium">Equipamento (EPI)</th>
                    <th className="py-3 px-4 font-medium">Em estoque</th>
                    <th className="py-3 px-4 font-medium">Alerta mínimo</th>
                    <th className="py-3 px-4 font-medium">Situação</th>
                    <th className="py-3 px-4 font-medium text-right">Movimentação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F6FA]">
                  {filteredCatalog.map((item) => {
                    const level = getItemStockLevel(item);
                    const hasStock = typeof item.stockQuantity === 'number';
                    const minAlert = typeof item.minStockAlert === 'number' ? item.minStockAlert : 10;
                    const barPct = hasStock
                      ? Math.min(
                          100,
                          Math.round(((item.stockQuantity ?? 0) / Math.max(minAlert * 2, 1)) * 100)
                        )
                      : 0;

                    return (
                      <tr key={item.id} className="hover:bg-[#F4F8FB]/70">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            <EpiArtwork
                              imageUrl={item.imageUrl}
                              category={item.category}
                              name={item.name}
                              className="w-10 h-10 rounded-xl border border-[#E6EEF5] shrink-0"
                            />
                            <div className="min-w-0">
                              <p className="font-semibold text-[#0F2438] truncate max-w-xs">
                                {item.name}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {item.category} · {item.ca || 'CA a definir'}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          {hasStock ? (
                            <div className="space-y-1.5 min-w-[120px]">
                              <span className="text-sm font-bold font-mono tabular-nums text-[#0F2438]">
                                {item.stockQuantity} un.
                              </span>
                              <div className="w-28 h-1.5 bg-[#E6EEF5] rounded-full overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${
                                    level === 'empty'
                                      ? 'bg-red-600'
                                      : level === 'low'
                                        ? 'bg-[#EC734E]'
                                        : 'bg-emerald-600'
                                  }`}
                                  style={{ width: `${Math.max(level === 'empty' ? 0 : 8, barPct)}%` }}
                                />
                              </div>
                            </div>
                          ) : (
                            <span className="text-slate-400 italic">Não informado</span>
                          )}
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-slate-600">
                          {hasStock ? `${minAlert} un.` : '—'}
                        </td>
                        <td className="py-3 px-4">
                          <StockStatusTag level={level} />
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => openRestockModal(item)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#066294] hover:bg-[#05527C] rounded-xl transition-colors whitespace-nowrap"
                            >
                              <PackagePlus className="w-3.5 h-3.5" />
                              Entrada (+)
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditModal(item)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#066294] bg-[#EAF4FA] hover:bg-[#DCEEF8] rounded-xl transition-colors whitespace-nowrap"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              Ajustar
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Restock Modal (+) */}
      {restockItem && (
        <div
          className="fixed inset-0 z-50 bg-[#0F2438]/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="restock-modal-title"
        >
          <form
            onSubmit={handleConfirmRestock}
            className="bg-white border border-[#E6EEF5] rounded-2xl max-w-md w-full p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#EEF4F8] pb-3">
              <div>
                <h3 id="restock-modal-title" className="text-sm font-bold text-[#0F2438]">
                  Registrar entrada no estoque
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">{restockItem.name}</p>
              </div>
              <button
                type="button"
                aria-label="Fechar"
                disabled={savingRestock}
                onClick={() => setRestockItem(null)}
                className="p-1 text-slate-400 hover:text-[#0F2438]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {modalError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">
                {modalError}
              </div>
            )}

            <div className="p-3 rounded-xl bg-[#F4F8FB] border border-[#E6EEF5] flex items-center justify-between text-xs">
              <span className="text-slate-600">Saldo atual:</span>
              <span className="font-bold font-mono tabular-nums text-[#0F2438]">
                {typeof restockItem.stockQuantity === 'number'
                  ? `${restockItem.stockQuantity} un.`
                  : '0 un.'}
              </span>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-700">
                Quantidade recebida (+) *
              </label>
              <div className="flex flex-wrap gap-1.5">
                {[10, 25, 50, 100].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setRestockAmount(preset)}
                    className={`px-3 py-1.5 text-xs font-mono font-semibold rounded-lg border transition-colors ${
                      restockAmount === preset
                        ? 'bg-[#066294] text-white border-[#066294]'
                        : 'bg-[#F4F8FB] text-[#0F2438] border-[#D8E5F0] hover:bg-[#EAF4FA]'
                    }`}
                  >
                    +{preset}
                  </button>
                ))}
              </div>
              <input
                type="number"
                required
                min={1}
                max={BLUEPRINT_LIMITS.STOCK_MAX}
                value={restockAmount}
                onChange={(e) => setRestockAmount(Number(e.target.value) || 0)}
                className="w-full px-3 py-2 text-xs font-mono tabular-nums border border-[#D8E5F0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#066294]"
              />
              <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                Novo saldo após entrada:{' '}
                <strong className="text-[#066294]">
                  {(typeof restockItem.stockQuantity === 'number' ? restockItem.stockQuantity : 0) +
                    Math.max(0, Math.round(restockAmount || 0))}{' '}
                  un.
                </strong>
              </p>
            </div>

            <div className="pt-2 border-t border-[#EEF4F8] flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={savingRestock}
                onClick={() => setRestockItem(null)}
                className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-[#0F2438] rounded-xl"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingRestock}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#066294] hover:bg-[#05527C] disabled:opacity-60 rounded-xl transition-colors"
              >
                <PackagePlus className="w-3.5 h-3.5" />
                {savingRestock ? 'Salvando...' : 'Confirmar entrada'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Exact Stock & Min Alert Modal */}
      {editItem && (
        <div
          className="fixed inset-0 z-50 bg-[#0F2438]/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-stock-modal-title"
        >
          <form
            onSubmit={handleConfirmEditStock}
            className="bg-white border border-[#E6EEF5] rounded-2xl max-w-md w-full p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#EEF4F8] pb-3">
              <div>
                <h3 id="edit-stock-modal-title" className="text-sm font-bold text-[#0F2438]">
                  Ajustar estoque e alerta
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">{editItem.name}</p>
              </div>
              <button
                type="button"
                aria-label="Fechar"
                disabled={savingEdit}
                onClick={() => setEditItem(null)}
                className="p-1 text-slate-400 hover:text-[#0F2438]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {modalError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">
                {modalError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Quantidade atual em estoque *
                </label>
                <input
                  type="number"
                  required
                  min={0}
                  max={BLUEPRINT_LIMITS.STOCK_MAX}
                  value={editStockQty}
                  onChange={(e) => setEditStockQty(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono tabular-nums border border-[#D8E5F0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#066294]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Alertar quando chegar em *
                </label>
                <input
                  type="number"
                  required
                  min={0}
                  max={BLUEPRINT_LIMITS.STOCK_MAX}
                  value={editMinAlert}
                  onChange={(e) => setEditMinAlert(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono tabular-nums border border-[#D8E5F0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#066294]"
                />
              </div>
            </div>

            <p className="text-[11px] text-slate-500 leading-relaxed">
              Exemplo: se você tem <strong>100</strong> unidades e quer saber quando restar <strong>50</strong> para pedir mais, informe <strong>100</strong> em quantidade atual e <strong>50</strong> no alerta.
            </p>

            <div className="pt-2 border-t border-[#EEF4F8] flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={savingEdit}
                onClick={() => setEditItem(null)}
                className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-[#0F2438] rounded-xl"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#066294] hover:bg-[#05527C] disabled:opacity-60 rounded-xl transition-colors"
              >
                {savingEdit ? 'Salvando...' : 'Salvar estoque'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
