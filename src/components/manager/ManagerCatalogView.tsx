import { useState } from 'react';
import { Edit3, Paintbrush, Plus, Trash2, X } from 'lucide-react';
import { EpiArtwork } from '../EpiArtwork';
import { deleteCatalogItem, saveCatalogItem } from '../../services/epiService';
import { EPI_CATEGORIES, EPI_IMAGE_OPTIONS } from '../../lib/starterCatalog';
import { BLUEPRINT_LIMITS } from '../../lib/validation';
import type { CatalogItem, Organization } from '../../types/epi';

interface ManagerCatalogViewProps {
  org: Organization;
  catalog: CatalogItem[];
}

export function ManagerCatalogView({ org, catalog }: ManagerCatalogViewProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);

  const [name, setName] = useState('');
  const [category, setCategory] = useState(EPI_CATEGORIES[0]);
  const [ca, setCa] = useState('');
  const [sizesInput, setSizesInput] = useState<string[]>(['P', 'M', 'G', 'GG']);
  const [newSizeText, setNewSizeText] = useState('');
  const [maxQuantity, setMaxQuantity] = useState(2);
  const [recommendedForPowderCoating, setRecommendedForPowderCoating] = useState(false);
  const [description, setDescription] = useState('');
  const [imageOption, setImageOption] = useState(EPI_IMAGE_OPTIONS[0].url);
  const [customImageUrl, setCustomImageUrl] = useState('');
  const [stockQuantityInput, setStockQuantityInput] = useState('');
  const [minStockAlertInput, setMinStockAlertInput] = useState('10');
  const [active, setActive] = useState(true);
  const [saving, setSaving] = useState(false);

  function openNewForm() {
    setEditingId(null);
    setName('');
    setCategory(EPI_CATEGORIES[0]);
    setCa('');
    setSizesInput(['P', 'M', 'G', 'GG']);
    setMaxQuantity(2);
    setRecommendedForPowderCoating(false);
    setDescription('');
    setImageOption(EPI_IMAGE_OPTIONS[0].url);
    setCustomImageUrl('');
    setStockQuantityInput('');
    setMinStockAlertInput('10');
    setActive(true);
    setShowForm(true);
  }

  function openEditForm(item: CatalogItem) {
    setEditingId(item.id);
    setName(item.name);
    setCategory(item.category);
    setCa(item.ca);
    setSizesInput(item.sizes);
    setMaxQuantity(item.maxQuantity);
    setRecommendedForPowderCoating(item.recommendedForPowderCoating);
    setDescription(item.description || '');
    const matched = EPI_IMAGE_OPTIONS.find(
      (opt) => opt.url !== 'custom' && opt.url === (item.imageUrl || '')
    );
    if (matched) {
      setImageOption(item.imageUrl || '');
      setCustomImageUrl('');
    } else {
      setImageOption('custom');
      setCustomImageUrl(item.imageUrl || '');
    }
    setStockQuantityInput(
      typeof item.stockQuantity === 'number' ? String(item.stockQuantity) : ''
    );
    setMinStockAlertInput(
      typeof item.minStockAlert === 'number' ? String(item.minStockAlert) : '10'
    );
    setActive(item.active);
    setShowForm(true);
  }

  function handleAddSize() {
    const clean = newSizeText.trim().slice(0, 20);
    if (!clean) return;
    if (!sizesInput.includes(clean) && sizesInput.length < BLUEPRINT_LIMITS.SIZES_MAX) {
      setSizesInput((prev) => [...prev, clean]);
    }
    setNewSizeText('');
  }

  function handleRemoveSize(size: string) {
    if (sizesInput.length <= 1) return;
    setSizesInput((prev) => prev.filter((s) => s !== size));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const resolvedImageUrl = customImageUrl.trim()
      ? customImageUrl.trim()
      : imageOption === 'custom'
        ? ''
        : imageOption;
    const parsedStock =
      stockQuantityInput.trim() !== '' ? Number(stockQuantityInput.trim()) : undefined;
    const parsedMinAlert =
      minStockAlertInput.trim() !== '' ? Number(minStockAlertInput.trim()) : undefined;

    try {
      await saveCatalogItem({
        org,
        existingId: editingId || undefined,
        name,
        category,
        ca,
        sizes: sizesInput,
        maxQuantity,
        recommendedForPowderCoating,
        description,
        imageUrl: resolvedImageUrl,
        stockQuantity:
          typeof parsedStock === 'number' && Number.isFinite(parsedStock)
            ? parsedStock
            : undefined,
        minStockAlert:
          typeof parsedMinAlert === 'number' && Number.isFinite(parsedMinAlert)
            ? parsedMinAlert
            : undefined,
        active,
      });
      setShowForm(false);
      setEditingId(null);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 bg-white border border-[#E6EEF5] rounded-2xl p-4 sm:p-5 shadow-[0_2px_12px_-4px_rgba(15,36,56,0.03)]">
        <div>
          <h2 className="text-base font-semibold text-[#0F2438]">
            Catálogo de EPIs do setor
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Cadastre equipamentos, tamanhos disponíveis, quantidade máxima e indicação para pintura a pó. Defina ou atualize o CA quando necessário.
          </p>
        </div>

        <button
          type="button"
          onClick={openNewForm}
          className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#EC734E] hover:bg-[#DA623D] rounded-xl transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Cadastrar Novo EPI
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="bg-white border border-[#E6EEF5] rounded-2xl p-4 sm:p-6 space-y-5 shadow-[0_2px_12px_-4px_rgba(15,36,56,0.03)]"
        >
          <div className="flex items-center justify-between border-b border-[#EEF4F8] pb-3">
            <h3 className="text-sm font-semibold text-[#0F2438]">
              {editingId ? 'Editar EPI' : 'Novo Equipamento de Proteção Individual'}
            </h3>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="p-1 text-slate-400 hover:text-[#0F2438]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Nome do EPI *</label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={120}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex: Respirador Semifacial P2 com Filtro"
                className="w-full px-3 py-2 text-xs border border-[#D8E5F0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#066294]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Número do CA (Opcional)
              </label>
              <input
                type="text"
                maxLength={40}
                value={ca}
                onChange={(e) => setCa(e.target.value)}
                placeholder="Ex: CA 38.501 (opcional)"
                className="w-full px-3 py-2 text-xs font-mono border border-[#D8E5F0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#066294]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Categoria *</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-[#D8E5F0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#066294]"
              >
                {EPI_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Quantidade máxima por pedido *
              </label>
              <input
                type="number"
                required
                min={1}
                max={100}
                value={maxQuantity}
                onChange={(e) => setMaxQuantity(Number(e.target.value) || 1)}
                className="w-full px-3 py-2 text-xs font-mono tabular-nums border border-[#D8E5F0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#066294]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Foto ou ícone do catálogo
              </label>
              <select
                value={imageOption}
                onChange={(e) => {
                  const val = e.target.value;
                  setImageOption(val);
                  if (val !== 'custom') {
                    setCustomImageUrl('');
                  }
                }}
                className="w-full px-3 py-2 text-xs bg-white border border-[#D8E5F0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#066294]"
              >
                {EPI_IMAGE_OPTIONS.map((opt) => (
                  <option key={opt.label} value={opt.url}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Quantidade em estoque (opcional)
              </label>
              <input
                type="number"
                min={0}
                max={BLUEPRINT_LIMITS.STOCK_MAX}
                value={stockQuantityInput}
                onChange={(e) => setStockQuantityInput(e.target.value)}
                placeholder="Ex: 100"
                className="w-full px-3 py-2 text-xs font-mono tabular-nums border border-[#D8E5F0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#066294]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Alerta de estoque mínimo
              </label>
              <input
                type="number"
                min={0}
                max={BLUEPRINT_LIMITS.STOCK_MAX}
                value={minStockAlertInput}
                onChange={(e) => setMinStockAlertInput(e.target.value)}
                placeholder="Ex: 50"
                className="w-full px-3 py-2 text-xs font-mono tabular-nums border border-[#D8E5F0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#066294]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Observação do estoque
              </label>
              <p className="text-[11px] text-slate-500 py-2 leading-snug">
                O saldo é descontado a cada entrega confirmada e avisa quando atingir o mínimo.
              </p>
            </div>

            <div className="md:col-span-3 p-3.5 rounded-xl bg-[#F4F8FB] border border-[#D8E5F0] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="block text-xs font-semibold text-[#0F2438]">
                  Personalizar imagem do EPI
                </label>
                <span className="text-[11px] text-slate-500">Link direto de foto ou ilustração</span>
              </div>
              <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center">
                <input
                  type="url"
                  maxLength={300}
                  value={customImageUrl}
                  onChange={(e) => {
                    const val = e.target.value;
                    setCustomImageUrl(val);
                    if (val.trim()) {
                      setImageOption('custom');
                    } else if (imageOption === 'custom') {
                      setImageOption('');
                    }
                  }}
                  placeholder="Cole aqui o link ou URL da imagem (ex: https://...)"
                  className="flex-1 w-full px-3 py-2 text-xs bg-white border border-[#D8E5F0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#066294]"
                />
                {customImageUrl.trim() && (
                  <div className="w-12 h-12 rounded-xl border border-[#D8E5F0] overflow-hidden bg-white shrink-0 flex items-center justify-center shadow-xs">
                    <img
                      src={customImageUrl.trim()}
                      alt="Pré-visualização"
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        (e.target as HTMLElement).style.opacity = '0.3';
                      }}
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}
              </div>
              <p className="text-[11px] text-slate-500">
                Adicione o endereço da foto do equipamento. Se deixar em branco, será usada a opção selecionada acima ou o ícone padrão da categoria.
              </p>
            </div>

            <div className="md:col-span-3">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Tamanhos disponíveis
              </label>
              <div className="flex flex-wrap items-center gap-2 mb-2">
                {sizesInput.map((s) => (
                  <span
                    key={s}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-[#EAF4FA] text-[#066294] border border-[#BFDFF2] rounded-lg"
                  >
                    {s}
                    {sizesInput.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveSize(s)}
                        className="text-[#066294]/60 hover:text-red-600"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </span>
                ))}
              </div>
              <div className="flex items-center gap-2 w-full sm:max-w-xs">
                <input
                  type="text"
                  maxLength={20}
                  value={newSizeText}
                  onChange={(e) => setNewSizeText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddSize();
                    }
                  }}
                  placeholder="Adicionar tamanho (ex: 42, XG)"
                  className="flex-1 min-w-0 h-10 px-3 py-1.5 text-xs border border-[#D8E5F0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#066294]"
                />
                <button
                  type="button"
                  onClick={handleAddSize}
                  className="h-10 px-3.5 py-1.5 text-xs font-medium bg-[#EAF4FA] text-[#066294] hover:bg-[#DCEEF8] rounded-xl whitespace-nowrap shrink-0"
                >
                  Adicionar
                </button>
              </div>
            </div>

            <div className="md:col-span-3">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Especificação técnica
              </label>
              <textarea
                rows={2}
                maxLength={BLUEPRINT_LIMITS.DESCRIPTION_MAX}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Detalhes de proteção, filtragem ou uso indicado..."
                className="w-full px-3 py-2 text-xs border border-[#D8E5F0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#066294]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 sm:gap-6">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer min-h-[36px]">
              <input
                type="checkbox"
                checked={recommendedForPowderCoating}
                onChange={(e) => setRecommendedForPowderCoating(e.target.checked)}
                className="rounded border-[#D8E5F0] text-[#066294] focus:ring-[#066294]"
              />
              Recomendado para Pintura a Pó
            </label>

            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer min-h-[36px]">
              <input
                type="checkbox"
                checked={active}
                onChange={(e) => setActive(e.target.checked)}
                className="rounded border-[#D8E5F0] text-[#066294] focus:ring-[#066294]"
              />
              Disponível para solicitação
            </label>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-3 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="w-full sm:w-auto min-h-[42px] px-5 py-2.5 text-xs font-semibold text-white bg-[#066294] hover:bg-[#05527C] disabled:opacity-60 rounded-xl transition-colors"
            >
              {saving ? 'Salvando...' : editingId ? 'Salvar alterações' : 'Adicionar ao catálogo'}
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="w-full sm:w-auto min-h-[40px] px-4 py-2 text-xs font-medium text-slate-600 hover:text-[#0F2438]"
            >
              Cancelar
            </button>
          </div>
        </form>
      )}

      {/* Catalog Grid */}
      {catalog.length === 0 ? (
        <div className="bg-white border border-[#E6EEF5] rounded-2xl p-10 text-center space-y-2">
          <p className="text-sm font-semibold text-[#0F2438]">Catálogo vazio</p>
          <p className="text-xs text-slate-500">
            Cadastre os primeiros EPIs para que seus colaboradores possam fazer solicitações.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {catalog.map((item) => (
            <article
              key={item.id}
              className={`bg-white border border-[#E6EEF5] rounded-2xl overflow-hidden flex flex-col shadow-[0_2px_12px_-4px_rgba(15,36,56,0.03)] ${
                item.active ? '' : 'opacity-70'
              }`}
            >
              <EpiArtwork
                imageUrl={item.imageUrl}
                category={item.category}
                name={item.name}
                className="h-36 w-full border-b border-[#E6EEF5]"
              />
              <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                    {item.ca ? (
                      <>
                        <span className="font-mono tabular-nums font-semibold text-[#066294]">
                          {item.ca}
                        </span>
                        <span aria-hidden="true">·</span>
                      </>
                    ) : (
                      <span className="text-slate-400 italic">CA a definir</span>
                    )}
                    <span className="truncate">{item.category}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">Máx. {item.maxQuantity}</span>
                  </div>
                  <h3 className="text-sm font-semibold text-[#0F2438]">{item.name}</h3>
                  <p className="text-[11px] text-slate-500">
                    Tamanhos: {item.sizes.join(', ')}
                    {!item.active ? ' · Inativo' : ''}
                  </p>
                  {typeof item.stockQuantity === 'number' ? (
                    <p
                      className={`text-[11px] font-mono tabular-nums font-semibold ${
                        item.stockQuantity <= 0
                          ? 'text-red-700'
                          : item.stockQuantity <= (item.minStockAlert ?? 10)
                            ? 'text-[#EC734E]'
                            : 'text-emerald-700'
                      }`}
                    >
                      Estoque: {item.stockQuantity} un.
                      {item.stockQuantity <= 0
                        ? ' (Sem estoque)'
                        : item.stockQuantity <= (item.minStockAlert ?? 10)
                          ? ` (Repor · Mín. ${item.minStockAlert ?? 10})`
                          : ` (Mín. ${item.minStockAlert ?? 10})`}
                    </p>
                  ) : (
                    <p className="text-[11px] text-slate-400">Estoque não definido</p>
                  )}
                  {item.recommendedForPowderCoating && (
                    <p className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#EC734E]">
                      <Paintbrush className="w-3 h-3" />
                      Pintura a Pó
                    </p>
                  )}
                </div>

                <div className="pt-3 border-t border-[#EEF4F8] flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => openEditForm(item)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#066294] bg-[#EAF4FA] hover:bg-[#DCEEF8] rounded-xl transition-colors"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Editar
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteCatalogItem(org.id, item.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 rounded-xl transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Excluir
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
