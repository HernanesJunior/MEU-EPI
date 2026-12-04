import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  HardHat,
  Minus,
  Paintbrush,
  Plus,
  Search,
  Send,
  Settings,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { EpiArtwork } from '../EpiArtwork';
import { submitEpiRequest } from '../../services/epiService';
import { BLUEPRINT_LIMITS } from '../../lib/validation';
import type {
  CatalogItem,
  MemberStatus,
  Organization,
  RequestLineItem,
  UserProfile,
} from '../../types/epi';

interface SolicitarEpiViewProps {
  user: User;
  profile: UserProfile;
  org: Organization;
  catalog: CatalogItem[];
  memberStatus: MemberStatus;
  onRequestCreated: () => void;
  searchTerm?: string;
  onSearchTermChange?: (value: string) => void;
  onCartCountChange?: (units: number) => void;
  mobileCartOpen?: boolean;
  onCloseMobileCart?: () => void;
}

export function SolicitarEpiView({
  user,
  profile,
  org,
  catalog,
  memberStatus,
  onRequestCreated,
  searchTerm: externalSearchTerm,
  onSearchTermChange,
  onCartCountChange,
  mobileCartOpen = false,
  onCloseMobileCart,
}: SolicitarEpiViewProps) {
  const [internalSearchTerm, setInternalSearchTerm] = useState('');
  const searchTerm = externalSearchTerm !== undefined ? externalSearchTerm : internalSearchTerm;
  const setSearchTerm = (val: string) => {
    if (onSearchTermChange) {
      onSearchTermChange(val);
    } else {
      setInternalSearchTerm(val);
    }
  };
  const [selectedCategory, setSelectedCategory] = useState<string>('Todos');
  const [onlyPowderCoating, setOnlyPowderCoating] = useState(false);

  const [selectedSizes, setSelectedSizes] = useState<Record<string, string>>({});
  const [selectedQuantities, setSelectedQuantities] = useState<Record<string, number>>({});
  const [cart, setCart] = useState<RequestLineItem[]>([]);
  const [workerNotes, setWorkerNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const activeCatalog = useMemo(() => catalog.filter((item) => item.active), [catalog]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const item of activeCatalog) {
      set.add(item.category);
    }
    return ['Todos', ...Array.from(set)];
  }, [activeCatalog]);

  const filteredCatalog = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return activeCatalog.filter((item) => {
      if (onlyPowderCoating && !item.recommendedForPowderCoating) return false;
      if (selectedCategory !== 'Todos' && item.category !== selectedCategory) return false;
      if (term) {
        const match =
          item.name.toLowerCase().includes(term) ||
          item.ca.toLowerCase().includes(term) ||
          item.category.toLowerCase().includes(term);
        if (!match) return false;
      }
      return true;
    });
  }, [activeCatalog, onlyPowderCoating, selectedCategory, searchTerm]);

  const powderCoatingCount = useMemo(
    () => activeCatalog.filter((c) => c.recommendedForPowderCoating).length,
    [activeCatalog]
  );

  function getItemSize(item: CatalogItem): string {
    return selectedSizes[item.id] || item.sizes[0] || 'Único';
  }

  function getItemQty(item: CatalogItem): number {
    const raw = selectedQuantities[item.id] ?? 1;
    return Math.min(item.maxQuantity, Math.max(1, raw));
  }

  function addToCart(item: CatalogItem) {
    setFeedback(null);
    const size = getItemSize(item);
    const qty = getItemQty(item);

    setCart((prev) => {
      const existingIdx = prev.findIndex((c) => c.epiId === item.id && c.size === size);
      if (existingIdx >= 0) {
        const updated = [...prev];
        const nextQty = Math.min(item.maxQuantity, updated[existingIdx].quantity + qty);
        updated[existingIdx] = { ...updated[existingIdx], quantity: nextQty };
        return updated;
      }
      if (prev.length >= BLUEPRINT_LIMITS.ITEMS_MAX) {
        setFeedback({
          type: 'error',
          text: `Máximo de ${BLUEPRINT_LIMITS.ITEMS_MAX} itens diferentes por solicitação.`,
        });
        return prev;
      }
      return [
        ...prev,
        {
          epiId: item.id,
          epiName: item.name,
          ca: item.ca,
          category: item.category,
          size,
          quantity: qty,
        },
      ];
    });
  }

  function updateCartQty(epiId: string, size: string, delta: number) {
    const catalogRef = activeCatalog.find((c) => c.id === epiId);
    const maxQty = catalogRef?.maxQuantity ?? 10;
    setCart((prev) =>
      prev
        .map((line) => {
          if (line.epiId === epiId && line.size === size) {
            const next = line.quantity + delta;
            if (next <= 0) return null;
            return { ...line, quantity: Math.min(maxQty, next) };
          }
          return line;
        })
        .filter((x): x is RequestLineItem => x !== null)
    );
  }

  function removeFromCart(epiId: string, size: string) {
    setCart((prev) => prev.filter((line) => !(line.epiId === epiId && line.size === size)));
  }

  async function handleSubmitRequest(e: React.FormEvent) {
    e.preventDefault();
    if (memberStatus === 'terminated') {
      setFeedback({
        type: 'error',
        text: 'Seu acesso está encerrado nesta organização. Procure o Responsável para regularização.',
      });
      return;
    }
    if (cart.length === 0) {
      setFeedback({
        type: 'error',
        text: 'Adicione pelo menos um EPI ao pedido antes de enviar.',
      });
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    try {
      await submitEpiRequest({
        org,
        requesterId: user.uid,
        requesterName: profile.name,
        requesterPhone: profile.phone,
        sector: profile.sector || org.sector,
        items: cart,
        workerNotes,
      });
      setCart([]);
      setWorkerNotes('');
      onCloseMobileCart?.();
      setFeedback({
        type: 'success',
        text: 'Solicitação enviada com sucesso e marcada como Pendente para análise do Responsável.',
      });
      onRequestCreated();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao enviar solicitação.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  const totalUnits = cart.reduce((acc, item) => acc + item.quantity, 0);

  useEffect(() => {
    onCartCountChange?.(totalUnits);
  }, [totalUnits, onCartCountChange]);

  return (
    <div className="space-y-6">
      {memberStatus === 'terminated' && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
          <div className="text-sm text-red-900">
            <p className="font-semibold">Acesso encerrado pelo responsável</p>
            <p className="text-xs text-red-800 mt-0.5">
              Você ainda pode consultar seu histórico anterior, mas novas solicitações estão bloqueadas.
            </p>
          </div>
        </div>
      )}

      {memberStatus === 'away' && (
        <div className="p-4 rounded-2xl bg-[#FDF0EB] border border-[#F8D6C9] flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-[#EC734E] shrink-0 mt-0.5" />
          <div className="text-sm text-[#0F2438]">
            <p className="font-semibold">Cadastro marcado como Afastado</p>
            <p className="text-xs text-slate-600 mt-0.5">
              Caso precise retirar algum equipamento para retorno às atividades, informe nas observações do pedido.
            </p>
          </div>
        </div>
      )}

      {/* Mobile Hero Banner (visible only on mobile) */}
      <section className="md:hidden rounded-2xl overflow-hidden bg-[#043C5B] text-white relative">
        <img
          src="/src/assets/images/epi_workshop_hero_1795905178276.jpg"
          alt="Equipamentos de Proteção Individual no setor"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-35"
        />
        <div className="absolute inset-0 bg-gradient-to-br from-[#04344F]/95 via-[#066294]/88 to-[#066294]/65" />

        <div className="relative z-10 p-5 space-y-4">
          <div className="inline-block bg-[#EC734E] text-white text-[11px] font-bold tracking-wide px-3.5 py-1 rounded-full">
            MEU EPI · {(profile.sector || org.sector).toUpperCase()}
          </div>

          <div className="flex items-stretch gap-3">
            <span className="w-1 bg-[#DCEEF8] rounded-full shrink-0" aria-hidden="true" />
            <h2 className="text-lg font-bold leading-snug text-white">
              Solicite seus EPIs com rapidez e segurança!
            </h2>
          </div>

          <ul className="space-y-2.5 text-xs text-sky-50">
            <li className="flex items-center gap-2.5">
              <span className="w-6 h-6 rounded-full bg-white/15 text-[#DCEEF8] flex items-center justify-center shrink-0">
                <ShieldCheck className="w-3.5 h-3.5" />
              </span>
              <span>Mais segurança para sua equipe</span>
            </li>
            <li className="flex items-center gap-2.5">
              <span className="w-6 h-6 rounded-full bg-white/15 text-[#DCEEF8] flex items-center justify-center shrink-0">
                <Settings className="w-3.5 h-3.5" />
              </span>
              <span>Escolha tamanho e quantidade direto no app</span>
            </li>
            <li className="flex items-center gap-2.5">
              <span className="w-6 h-6 rounded-full bg-white/15 text-[#DCEEF8] flex items-center justify-center shrink-0">
                <HardHat className="w-3.5 h-3.5" />
              </span>
              <span>EPIs recomendados para Pintura a Pó ({powderCoatingCount})</span>
            </li>
          </ul>

          <div className="pt-1 flex justify-center">
            <button
              type="button"
              onClick={() => {
                setOnlyPowderCoating((prev) => !prev);
                document.getElementById('mobile-catalog-list')?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="inline-flex items-center justify-center gap-2 px-6 py-2.5 text-sm font-bold text-white bg-[#EC734E] hover:bg-[#DA623D] rounded-full transition-colors min-h-[44px]"
            >
              <span>{onlyPowderCoating ? 'Ver catálogo completo' : 'Confira Pintura a Pó'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

      {/* Mobile Category Chips */}
      <div id="mobile-catalog-list" className="md:hidden flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => setOnlyPowderCoating((prev) => !prev)}
          className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border transition-colors whitespace-nowrap min-h-[40px] ${
            onlyPowderCoating
              ? 'bg-[#EC734E] text-white border-[#EC734E]'
              : 'bg-[#FDF0EB] text-[#C85634] border-[#F8D6C9]'
          }`}
        >
          <Paintbrush className="w-3.5 h-3.5" />
          Pintura a Pó ({powderCoatingCount})
        </button>
        {categories.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setSelectedCategory(cat)}
            className={`px-3 py-2 text-xs font-medium rounded-xl transition-colors whitespace-nowrap min-h-[40px] ${
              selectedCategory === cat
                ? 'bg-[#066294] text-white'
                : 'bg-white border border-[#E6EEF5] text-[#0F2438]'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Desktop Powder Coating Recommendation Highlight + Filters */}
      <div className="hidden md:block bg-white border border-[#E6EEF5] rounded-2xl p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-bold text-[#0F2438]">
              Catálogo de EPIs disponíveis
            </h2>
            <p className="text-xs text-slate-500">
              Selecione o tamanho e a quantidade de cada item para montar uma única solicitação.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setOnlyPowderCoating((prev) => !prev)}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-xl border transition-colors whitespace-nowrap shrink-0 ${
              onlyPowderCoating
                ? 'bg-[#EC734E] text-white border-[#EC734E]'
                : 'bg-[#FDF0EB] text-[#C85634] border-[#F8D6C9] hover:bg-[#FCE5DC]'
            }`}
          >
            <Paintbrush className="w-3.5 h-3.5" />
            Recomendados para Pintura a Pó ({powderCoatingCount})
          </button>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar por nome do EPI, categoria ou número do CA..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-[#F4F8FB] border border-[#DCEEF8] rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#066294]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-2 text-xs font-medium rounded-xl transition-colors whitespace-nowrap shrink-0 ${
                  selectedCategory === cat
                    ? 'bg-[#066294] text-white'
                    : 'bg-[#F4F8FB] text-slate-600 hover:bg-[#EAF4FA] hover:text-[#066294]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-4 rounded-xl border text-sm flex items-center gap-2.5 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          ) : (
            <ShieldAlert className="w-4 h-4 text-red-700 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Catalog Grid */}
        <div className="xl:col-span-8">
          {filteredCatalog.length === 0 ? (
            <div className="bg-white border border-[#E6EEF5] rounded-2xl p-6 sm:p-10 text-center space-y-2">
              <p className="text-sm font-semibold text-[#0F2438]">
                Nenhum EPI encontrado para este filtro
              </p>
              <p className="text-xs text-slate-500">
                Ajuste a busca ou desative o filtro de categoria para visualizar todos os equipamentos.
              </p>
            </div>
          ) : (
            <>
              {/* Mobile Featured Split Catalog Cards */}
              <div className="md:hidden space-y-3">
                {filteredCatalog.map((item) => {
                  const chosenSize = getItemSize(item);
                  const chosenQty = getItemQty(item);
                  return (
                    <article
                      key={`mob_${item.id}`}
                      className="bg-white border border-[#E6EEF5] rounded-2xl p-3.5 sm:p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-stretch gap-2.5 min-w-0 flex-1">
                          <span className="w-1 bg-[#066294] rounded-full shrink-0" aria-hidden="true" />
                          <div className="min-w-0 space-y-1">
                            <h3 className="text-sm sm:text-base font-bold text-[#0F2438] leading-snug">
                              {item.name}
                            </h3>
                            <p className="text-xs text-slate-500 truncate">
                              {item.category} · Máx. {item.maxQuantity}
                            </p>
                            <p className="text-xs sm:text-sm font-extrabold font-mono tabular-nums text-[#066294]">
                              {item.ca || 'CA a definir'}
                            </p>
                            {item.recommendedForPowderCoating && (
                              <p className="text-[11px] font-semibold text-[#EC734E] inline-flex items-center gap-1">
                                <Paintbrush className="w-3 h-3 shrink-0" />
                                Pintura a Pó
                              </p>
                            )}
                          </div>
                        </div>

                        <EpiArtwork
                          imageUrl={item.imageUrl}
                          category={item.category}
                          name={item.name}
                          className="w-22 h-22 sm:w-28 sm:h-28 rounded-xl border border-[#E6EEF5] bg-[#F4F8FB] shrink-0"
                        />
                      </div>

                      <div className="grid grid-cols-12 gap-1.5 pt-1">
                        <div className="col-span-4">
                          <select
                            aria-label={`Tamanho de ${item.name}`}
                            value={chosenSize}
                            onChange={(e) =>
                              setSelectedSizes((prev) => ({ ...prev, [item.id]: e.target.value }))
                            }
                            className="w-full min-h-[44px] px-2 text-xs font-medium bg-[#F4F8FB] border border-[#DCEEF8] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#066294]"
                          >
                            {item.sizes.map((s) => (
                              <option key={s} value={s}>
                                {s}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="col-span-4 flex items-center min-h-[44px] border border-[#DCEEF8] rounded-xl bg-[#F4F8FB]">
                          <button
                            type="button"
                            aria-label="Diminuir quantidade"
                            onClick={() =>
                              setSelectedQuantities((prev) => ({
                                ...prev,
                                [item.id]: Math.max(1, chosenQty - 1),
                              }))
                            }
                            className="px-2 h-full text-slate-700"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="flex-1 text-center text-xs font-mono tabular-nums font-bold text-[#0F2438]">
                            {chosenQty}
                          </span>
                          <button
                            type="button"
                            aria-label="Aumentar quantidade"
                            onClick={() =>
                              setSelectedQuantities((prev) => ({
                                ...prev,
                                [item.id]: Math.min(item.maxQuantity, chosenQty + 1),
                              }))
                            }
                            className="px-2 h-full text-slate-700"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <button
                          type="button"
                          disabled={memberStatus === 'terminated'}
                          onClick={() => addToCart(item)}
                          className="col-span-4 min-h-[44px] inline-flex items-center justify-center gap-1 px-2 text-xs font-bold text-white bg-[#066294] hover:bg-[#05527C] disabled:opacity-50 rounded-xl transition-colors whitespace-nowrap"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Pedir
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>

              {/* Desktop Grid */}
              <div className="hidden md:grid md:grid-cols-2 gap-4">
                {filteredCatalog.map((item) => {
                  const chosenSize = getItemSize(item);
                  const chosenQty = getItemQty(item);
                  return (
                    <article
                      key={item.id}
                      className="bg-white border border-[#E6EEF5] rounded-2xl overflow-hidden flex flex-col"
                    >
                      <EpiArtwork
                        imageUrl={item.imageUrl}
                        category={item.category}
                        name={item.name}
                        className="h-44 w-full border-b border-[#E6EEF5]"
                      />

                      <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                            <span className="font-mono tabular-nums font-semibold text-[#066294]">
                              {item.ca}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="truncate">{item.category}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums whitespace-nowrap">
                              Máx. {item.maxQuantity}
                            </span>
                          </div>

                          <h3 className="text-base font-bold text-[#0F2438] leading-snug">
                            {item.name}
                          </h3>

                          {item.recommendedForPowderCoating && (
                            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#EC734E]">
                              <Paintbrush className="w-3.5 h-3.5" />
                              Recomendado para Pintura a Pó
                            </p>
                          )}

                          {item.description && (
                            <p className="text-xs text-slate-500 leading-relaxed line-clamp-2">
                              {item.description}
                            </p>
                          )}
                        </div>

                        <div className="pt-3 border-t border-[#EEF3F8] space-y-3">
                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                                Tamanho
                              </label>
                              <select
                                value={chosenSize}
                                onChange={(e) =>
                                  setSelectedSizes((prev) => ({ ...prev, [item.id]: e.target.value }))
                                }
                                className="w-full px-2.5 py-1.5 text-xs font-medium bg-[#F4F8FB] border border-[#DCEEF8] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#066294]"
                              >
                                {item.sizes.map((s) => (
                                  <option key={s} value={s}>
                                    {s}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div>
                              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                                Quantidade
                              </label>
                              <div className="flex items-center border border-[#DCEEF8] rounded-xl bg-[#F4F8FB]">
                                <button
                                  type="button"
                                  aria-label="Diminuir quantidade"
                                  onClick={() =>
                                    setSelectedQuantities((prev) => ({
                                      ...prev,
                                      [item.id]: Math.max(1, chosenQty - 1),
                                    }))
                                  }
                                  className="p-1.5 text-slate-600 hover:text-[#0F2438]"
                                >
                                  <Minus className="w-3.5 h-3.5" />
                                </button>
                                <span className="flex-1 text-center text-xs font-mono tabular-nums font-semibold text-[#0F2438]">
                                  {chosenQty}
                                </span>
                                <button
                                  type="button"
                                  aria-label="Aumentar quantidade"
                                  onClick={() =>
                                    setSelectedQuantities((prev) => ({
                                      ...prev,
                                      [item.id]: Math.min(item.maxQuantity, chosenQty + 1),
                                    }))
                                  }
                                  className="p-1.5 text-slate-600 hover:text-[#0F2438]"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={memberStatus === 'terminated'}
                            onClick={() => addToCart(item)}
                            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#066294] hover:bg-[#05527C] disabled:opacity-50 rounded-xl transition-colors whitespace-nowrap"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            Adicionar ao Pedido
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* Multi-Item Request Cart */}
        <aside className="xl:col-span-4 bg-white border border-[#E6EEF5] rounded-2xl p-5 space-y-4 xl:sticky xl:top-20">
          <div className="flex items-center justify-between border-b border-[#EEF3F8] pb-3">
            <div className="flex items-center gap-2">
              <ShoppingBag className="w-4 h-4 text-[#EC734E]" />
              <h3 className="text-sm font-bold text-[#0F2438]">Resumo da Solicitação</h3>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {cart.length} {cart.length === 1 ? 'item' : 'itens'} · {totalUnits} un.
            </span>
          </div>

          {cart.length === 0 ? (
            <div className="py-8 text-center space-y-1">
              <p className="text-xs font-semibold text-[#0F2438]">Seu pedido está vazio</p>
              <p className="text-xs text-slate-500">
                Adicione um ou mais EPIs do catálogo ao lado para enviar tudo de uma vez.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmitRequest} className="space-y-4">
              <ul className="divide-y divide-[#EEF3F8] max-h-72 overflow-y-auto pr-1">
                {cart.map((line) => (
                  <li
                    key={`${line.epiId}_${line.size}`}
                    className="py-3 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-xs font-semibold text-[#0F2438] truncate">
                        {line.epiName}
                      </p>
                      <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                        {line.ca} · Tam. {line.size}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => updateCartQty(line.epiId, line.size, -1)}
                        className="p-1 rounded-lg border border-[#DCEEF8] text-slate-600 hover:bg-[#EAF4FA]"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="w-5 text-center text-xs font-mono tabular-nums font-semibold">
                        {line.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateCartQty(line.epiId, line.size, 1)}
                        className="p-1 rounded-lg border border-[#DCEEF8] text-slate-600 hover:bg-[#EAF4FA]"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        aria-label="Remover item"
                        onClick={() => removeFromCart(line.epiId, line.size)}
                        className="p-1 text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Motivo ou observação (opcional)
                </label>
                <textarea
                  rows={2}
                  maxLength={BLUEPRINT_LIMITS.NOTES_MAX}
                  value={workerNotes}
                  onChange={(e) => setWorkerNotes(e.target.value)}
                  placeholder="Ex: Substituição por desgaste na cabine de pintura..."
                  className="w-full px-3 py-2 text-xs bg-[#F4F8FB] border border-[#DCEEF8] rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#066294]"
                />
              </div>

              <button
                type="submit"
                disabled={submitting || memberStatus === 'terminated'}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#EC734E] hover:bg-[#DA623D] disabled:opacity-60 rounded-xl transition-colors"
              >
                <Send className="w-4 h-4" />
                {submitting ? 'Enviando pedido...' : 'Enviar Solicitação'}
              </button>
            </form>
          )}
        </aside>
      </div>

      {/* Mobile Cart Bottom Sheet Drawer */}
      {mobileCartOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex flex-col justify-end">
          <div
            className="fixed inset-0 bg-[#0F2438]/45 backdrop-blur-sm"
            onClick={() => onCloseMobileCart?.()}
          />
          <div className="relative z-10 bg-white rounded-t-3xl p-5 max-h-[85vh] overflow-y-auto space-y-4">
            <div className="w-10 h-1.5 bg-[#DCEEF8] rounded-full mx-auto" />
            <div className="flex items-center justify-between border-b border-[#EEF3F8] pb-3">
              <div className="flex items-center gap-2">
                <ShoppingBag className="w-4 h-4 text-[#EC734E]" />
                <h3 className="text-sm font-bold text-[#0F2438]">
                  Resumo da Solicitação ({totalUnits} un.)
                </h3>
              </div>
              <button
                type="button"
                aria-label="Fechar resumo"
                onClick={() => onCloseMobileCart?.()}
                className="p-2 text-slate-500 hover:text-[#0F2438]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {cart.length === 0 ? (
              <div className="py-8 text-center space-y-1">
                <p className="text-sm font-medium text-[#0F2438]">Seu pedido está vazio</p>
                <p className="text-xs text-slate-500">
                  Toque em &ldquo;Pedir&rdquo; em um ou mais EPIs para enviar sua solicitação.
                </p>
              </div>
            ) : (
              <form onSubmit={handleSubmitRequest} className="space-y-4">
                <ul className="divide-y divide-[#EEF3F8] max-h-60 overflow-y-auto">
                  {cart.map((line) => (
                    <li
                      key={`sheet_${line.epiId}_${line.size}`}
                      className="py-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-xs font-semibold text-[#0F2438] truncate">
                          {line.epiName}
                        </p>
                        <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                          {line.ca} · Tam. {line.size}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => updateCartQty(line.epiId, line.size, -1)}
                          className="p-1.5 rounded-lg border border-[#DCEEF8] text-slate-600"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-5 text-center text-xs font-mono tabular-nums font-semibold">
                          {line.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateCartQty(line.epiId, line.size, 1)}
                          className="p-1.5 rounded-lg border border-[#DCEEF8] text-slate-600"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label="Remover item"
                          onClick={() => removeFromCart(line.epiId, line.size)}
                          className="p-1.5 text-slate-400 hover:text-red-600"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Motivo ou observação (opcional)
                  </label>
                  <textarea
                    rows={2}
                    maxLength={BLUEPRINT_LIMITS.NOTES_MAX}
                    value={workerNotes}
                    onChange={(e) => setWorkerNotes(e.target.value)}
                    placeholder="Ex: Substituição por desgaste na cabine de pintura..."
                    className="w-full px-3 py-2 text-xs bg-[#F4F8FB] border border-[#DCEEF8] rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#066294]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting || memberStatus === 'terminated'}
                  className="w-full h-12 inline-flex items-center justify-center gap-2 px-4 text-sm font-bold text-white bg-[#EC734E] hover:bg-[#DA623D] disabled:opacity-60 rounded-xl transition-colors"
                >
                  <Send className="w-4 h-4" />
                  {submitting ? 'Enviando pedido...' : 'Enviar Solicitação'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
