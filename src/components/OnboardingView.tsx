import { useEffect, useState } from 'react';
import { signOut, type User } from 'firebase/auth';
import { ArrowRight, Layers, Link2, LogOut, ShieldCheck, UserCheck } from 'lucide-react';
import { auth } from '../lib/firebase';
import {
  createClientOrganization,
  getInviteById,
  getOwnedOrganizations,
  redeemInviteToken,
  switchOrganization,
} from '../services/epiService';
import type { InviteToken, Organization } from '../types/epi';

interface OnboardingViewProps {
  user: User;
  pendingInviteId: string | null;
  onWorkspaceReady: (orgId: string) => void;
  onClearInvite: () => void;
  onBackToWorkspace?: () => void;
}

export function OnboardingView({
  user,
  pendingInviteId,
  onWorkspaceReady,
  onClearInvite,
  onBackToWorkspace,
}: OnboardingViewProps) {
  const [selectedTab, setSelectedTab] = useState<'client' | 'invite'>(
    pendingInviteId ? 'invite' : 'client'
  );

  // Sector creation form
  const [sector, setSector] = useState('');
  const [managerName, setManagerName] = useState(user.displayName || '');
  const [phone, setPhone] = useState(user.phoneNumber || '');
  const [seedCatalog, setSeedCatalog] = useState(true);

  // Permanent Sector Link state
  const [inviteCodeInput, setInviteCodeInput] = useState(pendingInviteId || '');
  const [loadedInvite, setLoadedInvite] = useState<InviteToken | null>(null);
  const [inviteLookupError, setInviteLookupError] = useState<string | null>(null);
  const [workerName, setWorkerName] = useState(user.displayName || '');
  const [workerPhone, setWorkerPhone] = useState(user.phoneNumber || '');

  const [ownedOrgs, setOwnedOrgs] = useState<Organization[]>([]);
  const [shortcutOpen, setShortcutOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void getOwnedOrganizations(user.uid)
      .then((list) => {
        if (active) setOwnedOrgs(list);
      })
      .catch(() => {
        if (active) setOwnedOrgs([]);
      });
    return () => {
      active = false;
    };
  }, [user.uid]);

  useEffect(() => {
    if (pendingInviteId) {
      setSelectedTab('invite');
      setInviteCodeInput(pendingInviteId);
      void lookupInvite(pendingInviteId);
    }
  }, [pendingInviteId]);

  async function lookupInvite(rawCode: string) {
    setInviteLookupError(null);
    setLoadedInvite(null);
    const cleaned = rawCode.trim().replace(/^.*invite=/, '').split('&')[0];
    if (!cleaned) {
      setInviteLookupError('Informe o código ou link do setor.');
      return;
    }
    const found = await getInviteById(cleaned);
    if (!found) {
      setInviteLookupError('Link de acesso não encontrado ou foi removido pelo responsável.');
      return;
    }
    setLoadedInvite(found);
  }

  async function handleCreateOrg(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    const cleanSector = sector.trim();
    if (cleanSector.length < 2) {
      setFormError('Informe o nome do setor.');
      return;
    }

    setSubmitting(true);
    try {
      const orgId = await createClientOrganization({
        user,
        companyName: cleanSector,
        sector: cleanSector,
        sectors: [cleanSector],
        managerName: managerName.trim() || user.displayName || 'Responsável',
        phone,
        seedStarterCatalog: seedCatalog,
      });
      onWorkspaceReady(orgId);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Erro ao cadastrar setor.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAcceptInvite(e: React.FormEvent) {
    e.preventDefault();
    if (!loadedInvite) return;
    setFormError(null);
    setSubmitting(true);
    try {
      await redeemInviteToken({
        user,
        invite: loadedInvite,
        name: workerName.trim() || user.displayName || 'Colaborador',
        phone: workerPhone,
      });
      onClearInvite();
      onWorkspaceReady(loadedInvite.organizationId);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Não foi possível validar o link. Tente novamente.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F4F8FB] text-[#0F2438] flex flex-col">
      <header className="bg-white border-b border-[#E6EEF5]">
        <div className="max-w-5xl mx-auto px-6 py-4 flex items-center justify-between gap-6">
          <span className="inline-flex items-center gap-2 text-lg font-bold tracking-tight text-[#0F2438] font-display whitespace-nowrap shrink-0">
            <ShieldCheck className="w-5 h-5 text-[#066294]" />
            MEU EPI
          </span>
          <div className="flex items-center gap-4 text-xs text-slate-600">
            <span className="hidden sm:inline truncate max-w-[220px]">
              {user.email || user.phoneNumber || user.uid}
            </span>
            <button
              type="button"
              onClick={() => signOut(auth)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-[#F4F8FB] border border-[#E6EEF5] hover:bg-[#EAF4FA] hover:text-[#066294] rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sair
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-6 py-10 space-y-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-[0.06em] text-[#066294]">
              Conectado como {user.displayName || user.email || user.phoneNumber}
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#0F2438]">
              Cadastrar setor ou entrar por link
            </h1>
            <p className="text-sm text-slate-500 max-w-2xl">
              Crie um novo setor como Responsável ou acesse diretamente pelo link de convite recebido.
            </p>
          </div>

          {onBackToWorkspace && (
            <button
              type="button"
              onClick={onBackToWorkspace}
              className="px-4 py-2 text-xs font-semibold text-[#066294] bg-white border border-[#BFDFF2] hover:bg-[#EAF4FA] rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              Voltar ao painel
            </button>
          )}
        </div>

        {ownedOrgs.length > 0 && (
          <section className="bg-white border border-[#BFDFF2] rounded-2xl p-4 sm:p-5 space-y-3 shadow-[0_2px_12px_-4px_rgba(6,98,148,0.06)]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-[#0F2438]">
                  Atalho para quem já é cadastrado em algum setor
                </h2>
                <p className="text-xs text-slate-500">
                  Entre direto em um dos seus setores sem precisar preencher novo cadastro.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShortcutOpen((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#066294] hover:bg-[#05527C] rounded-xl transition-colors whitespace-nowrap shrink-0"
              >
                {shortcutOpen ? 'Ocultar atalho' : `Acessar setor (${ownedOrgs.length})`}
                <ArrowRight className={`w-3.5 h-3.5 transition-transform ${shortcutOpen ? 'rotate-90' : ''}`} />
              </button>
            </div>

            {shortcutOpen && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-2 border-t border-[#EEF4F8]">
                {ownedOrgs.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    disabled={submitting}
                    onClick={async () => {
                      setFormError(null);
                      setSubmitting(true);
                      try {
                        await switchOrganization(user, item);
                        onWorkspaceReady(item.id);
                      } catch (err) {
                        setFormError(
                          err instanceof Error ? err.message : 'Não foi possível abrir o setor.'
                        );
                      } finally {
                        setSubmitting(false);
                      }
                    }}
                    className="flex items-center justify-between gap-3 px-3.5 py-3 rounded-xl bg-[#EAF4FA] hover:bg-[#DCEEF8] border border-[#BFDFF2] text-left transition-colors"
                  >
                    <p className="text-sm font-semibold text-[#0F2438] truncate">
                      {item.name || item.sector}
                    </p>
                    <ArrowRight className="w-4 h-4 text-[#066294] shrink-0" />
                  </button>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Mode Selector Tabs */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <button
            type="button"
            onClick={() => {
              setSelectedTab('client');
              setFormError(null);
            }}
            className={`text-left p-5 rounded-2xl border transition-all ${
              selectedTab === 'client'
                ? 'bg-white border-[#066294] ring-1 ring-[#066294] shadow-[0_2px_12px_-4px_rgba(6,98,148,0.12)]'
                : 'bg-white border-[#E6EEF5] hover:border-[#BFDFF2]'
            }`}
          >
            <div className="w-10 h-10 rounded-full bg-[#EAF4FA] text-[#066294] flex items-center justify-center mb-3">
              <Layers className="w-5 h-5" />
            </div>
            <p className="text-sm font-semibold text-[#0F2438]">Cadastrar Novo Setor</p>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              Crie o setor como Responsável com catálogo, equipe e solicitações isolados.
            </p>
          </button>

          <button
            type="button"
            onClick={() => {
              setSelectedTab('invite');
              setFormError(null);
            }}
            className={`text-left p-5 rounded-2xl border transition-all ${
              selectedTab === 'invite'
                ? 'bg-white border-[#EC734E] ring-1 ring-[#EC734E] shadow-[0_2px_12px_-4px_rgba(236,115,78,0.12)]'
                : 'bg-white border-[#E6EEF5] hover:border-[#F8D6C9]'
            }`}
          >
            <div className="w-10 h-10 rounded-full bg-[#FDF0EB] text-[#EC734E] flex items-center justify-center mb-3">
              <Link2 className="w-5 h-5" />
            </div>
            <p className="text-sm font-semibold text-[#0F2438]">Entrar por Link do Setor</p>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              Recebeu um link ou QR Code do setor pelo Responsável? Vincule-se diretamente em um passo.
            </p>
          </button>
        </div>

        {formError && (
          <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-sm text-red-800">
            {formError}
          </div>
        )}

        {/* Selected Mode Content */}
        {selectedTab === 'client' && (
          <form
            onSubmit={handleCreateOrg}
            className="bg-white border border-[#E6EEF5] rounded-2xl p-6 sm:p-8 space-y-5 shadow-[0_2px_12px_-4px_rgba(15,36,56,0.03)]"
          >
            <div>
              <h2 className="text-lg font-semibold text-[#0F2438]">
                Cadastrar novo setor
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Você será registrado como Responsável do setor com controle completo de equipe, catálogo e entregas.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nome do Setor *
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={sector}
                  onChange={(e) => setSector(e.target.value)}
                  placeholder="Ex: Pintura Eletrostática a Pó"
                  className="w-full px-3 py-2 text-sm border border-[#D8E5F0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#066294]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nome do Responsável *
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={100}
                  value={managerName}
                  onChange={(e) => setManagerName(e.target.value)}
                  placeholder="Seu nome completo"
                  className="w-full px-3 py-2 text-sm border border-[#D8E5F0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#066294]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Telefone / WhatsApp
                </label>
                <input
                  type="tel"
                  maxLength={32}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="(11) 99999-9999"
                  className="w-full px-3 py-2 text-sm font-mono border border-[#D8E5F0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#066294]"
                />
              </div>
            </div>

            <label className="flex items-start gap-3 p-3.5 rounded-xl bg-[#EAF4FA]/70 border border-[#BFDFF2] cursor-pointer">
              <input
                type="checkbox"
                checked={seedCatalog}
                onChange={(e) => setSeedCatalog(e.target.checked)}
                className="mt-0.5 rounded border-[#BFDFF2] text-[#066294] focus:ring-[#066294]"
              />
              <span className="text-xs text-slate-700 leading-relaxed">
                <strong className="text-[#0F2438]">Importar catálogo base de EPIs</strong> (Respirador P2 para pintura a pó, Macacão antiestático, Luva tátil, Capacete com visor, Botina composite e Protetor auditivo — editável depois).
              </span>
            </label>

            <div className="pt-2">
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#066294] hover:bg-[#05527C] disabled:opacity-60 rounded-xl transition-colors"
              >
                <ShieldCheck className="w-4 h-4" />
                {submitting ? 'Cadastrando setor...' : 'Cadastrar setor e acessar painel'}
              </button>
            </div>
          </form>
        )}

        {selectedTab === 'invite' && (
          <div className="bg-white border border-[#E6EEF5] rounded-2xl p-6 sm:p-8 space-y-5 shadow-[0_2px_12px_-4px_rgba(15,36,56,0.03)]">
            <div>
              <h2 className="text-lg font-semibold text-[#0F2438]">Entrar pelo link de convite ou QR Code do setor</h2>
              <p className="text-xs text-slate-500 mt-1">
                Ao abrir o link ou ler o QR Code com a câmera do celular, você entra diretamente no setor correspondente para solicitar seus EPIs.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                value={inviteCodeInput}
                onChange={(e) => setInviteCodeInput(e.target.value)}
                placeholder="Cole o link ou código do setor (ex: convite_abc123)"
                className="flex-1 px-3 py-2 text-sm font-mono border border-[#D8E5F0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#066294]"
              />
              <button
                type="button"
                onClick={() => void lookupInvite(inviteCodeInput)}
                className="px-4 py-2 text-sm font-semibold text-white bg-[#066294] hover:bg-[#05527C] rounded-xl transition-colors whitespace-nowrap shrink-0"
              >
                Verificar link
              </button>
            </div>

            {inviteLookupError && (
              <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">
                {inviteLookupError}
              </div>
            )}

            {loadedInvite && (
              <form
                onSubmit={handleAcceptInvite}
                className="pt-4 border-t border-[#EEF4F8] space-y-4"
              >
                <div className="p-4 rounded-xl bg-[#DCEEF8] border border-[#BFDFF2] text-sm text-[#0F2438]">
                  <p className="font-semibold">{loadedInvite.organizationName}</p>
                  <p className="text-xs text-[#066294] mt-1 font-medium">
                    Setor: {loadedInvite.sector} · Perfil:{' '}
                    {loadedInvite.role === 'manager' ? 'Responsável' : 'Colaborador'}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Seu nome completo *
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={100}
                      value={workerName}
                      onChange={(e) => setWorkerName(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#D8E5F0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#066294]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      WhatsApp para avisos de entrega
                    </label>
                    <input
                      type="tel"
                      maxLength={32}
                      value={workerPhone}
                      onChange={(e) => setWorkerPhone(e.target.value)}
                      placeholder="(11) 99999-9999"
                      className="w-full px-3 py-2 text-sm font-mono border border-[#D8E5F0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#066294]"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#EC734E] hover:bg-[#DA623D] disabled:opacity-60 rounded-xl transition-colors"
                >
                  <UserCheck className="w-4 h-4" />
                  {submitting ? 'Entrando no setor...' : 'Entrar no setor'}
                </button>
              </form>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
