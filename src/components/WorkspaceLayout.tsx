import { useEffect, useMemo, useState } from 'react';
import { signOut, type User } from 'firebase/auth';
import {
  Archive,
  ArrowLeftRight,
  Boxes,
  ClipboardList,
  FileSpreadsheet,
  HardHat,
  History,
  LayoutGrid,
  LogOut,
  Menu,
  MessageCircle,
  Package,
  Phone,
  PlusSquare,
  Search,
  Shield,
  ShieldCheck,
  ShoppingCart,
  Trash2,
  UserRound,
  Users,
  X,
} from 'lucide-react';
import { auth } from '../lib/firebase';
import { buildWhatsAppUrl } from '../lib/validation';
import {
  deleteOwnedOrganization,
  getOwnedOrganizations,
  subscribeCatalog,
  subscribeManagerContacts,
  subscribeMembers,
  subscribeOrgInvites,
  subscribeOrganization,
  subscribeRequests,
  switchOrganization,
  updateOwnContactPhone,
} from '../services/epiService';
import { WorkerHomeView } from './worker/WorkerHomeView';
import { SolicitarEpiView } from './worker/SolicitarEpiView';
import { WorkerRequestsView } from './worker/WorkerRequestsView';
import { ManagerRequestsView } from './manager/ManagerRequestsView';
import { ManagerTeamView } from './manager/ManagerTeamView';
import { PWAInstallButton } from './PWAInstallButton';
import { ManagerCatalogView } from './manager/ManagerCatalogView';
import { ManagerHistoryView } from './manager/ManagerHistoryView';
import { ManagerSpreadsheetsView } from './manager/ManagerSpreadsheetsView';
import { ManagerStockView } from './manager/ManagerStockView';
import type {
  CatalogItem,
  EpiRequest,
  InviteToken,
  MemberStatus,
  Organization,
  OrganizationMember,
  UserProfile,
  UserRole,
} from '../types/epi';

interface WorkspaceLayoutProps {
  user: User;
  profile: UserProfile;
  org: Organization;
  onOpenNewSector: () => void;
  onProfileReload: () => Promise<void>;
}

type WorkerScreen = 'inicio' | 'solicitar' | 'pedidos';
type ManagerScreen =
  | 'solicitacoes'
  | 'colaboradores'
  | 'catalogo'
  | 'estoque'
  | 'historico'
  | 'planilhas';

export function WorkspaceLayout({
  user,
  profile,
  org,
  onOpenNewSector,
  onProfileReload,
}: WorkspaceLayoutProps) {
  const [workerScreen, setWorkerScreen] = useState<WorkerScreen>('inicio');
  const [managerScreen, setManagerScreen] = useState<ManagerScreen>('solicitacoes');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileSearchTerm, setMobileSearchTerm] = useState('');
  const [mobileCartUnits, setMobileCartUnits] = useState(0);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const [mobileContactOpen, setMobileContactOpen] = useState(false);
  const [ownedOrgs, setOwnedOrgs] = useState<Organization[]>([]);
  const [sectorShortcutOpen, setSectorShortcutOpen] = useState(false);
  const [switchingOrgId, setSwitchingOrgId] = useState<string | null>(null);
  const [confirmDeleteOrg, setConfirmDeleteOrg] = useState<Organization | null>(null);
  const [deletingOrgId, setDeletingOrgId] = useState<string | null>(null);
  const [deleteOrgError, setDeleteOrgError] = useState<string | null>(null);
  const [editingPhone, setEditingPhone] = useState(false);
  const [phoneInput, setPhoneInput] = useState(profile.phone || '');
  const [savingPhone, setSavingPhone] = useState(false);

  const [liveOrg, setLiveOrg] = useState<Organization>(org);
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [members, setMembers] = useState<OrganizationMember[]>([]);
  const [managerContacts, setManagerContacts] = useState<OrganizationMember[]>([]);
  const [requests, setRequests] = useState<EpiRequest[]>([]);
  const [invites, setInvites] = useState<InviteToken[]>([]);

  useEffect(() => {
    setLiveOrg(org);
  }, [org]);

  const effectiveRole: UserRole = profile.role;

  useEffect(() => {
    const unsubs: (() => void)[] = [];
    unsubs.push(subscribeOrganization(org.id, setLiveOrg));
    unsubs.push(subscribeCatalog(org, setCatalog));
    unsubs.push(subscribeMembers(org, user, effectiveRole, setMembers));
    unsubs.push(subscribeManagerContacts(org, setManagerContacts));
    unsubs.push(subscribeRequests(org, user, effectiveRole, setRequests));
    if (effectiveRole === 'manager') {
      unsubs.push(subscribeOrgInvites(org, setInvites));
    } else {
      setInvites([]);
    }
    return () => {
      for (const unsub of unsubs) {
        unsub();
      }
    };
  }, [org, user, effectiveRole]);

  const currentMember = useMemo(
    () => members.find((m) => m.linkedUid === user.uid || m.id === user.uid),
    [members, user.uid]
  );

  const effectiveProfile: UserProfile = useMemo(
    () => ({
      ...profile,
      name: currentMember?.name || profile.name,
      sector: currentMember?.sector || profile.sector,
      phone: currentMember?.phone ?? profile.phone,
      status: currentMember?.status ?? profile.status,
    }),
    [profile, currentMember]
  );

  const currentMemberStatus: MemberStatus = effectiveProfile.status ?? 'active';

  const pendingCount = useMemo(
    () => requests.filter((r) => r.status === 'pending').length,
    [requests]
  );

  const lowStockCount = useMemo(
    () =>
      catalog.filter(
        (item) =>
          typeof item.stockQuantity === 'number' &&
          item.stockQuantity <= (typeof item.minStockAlert === 'number' ? item.minStockAlert : 10)
      ).length,
    [catalog]
  );

  const managerContact = useMemo(
    () =>
      managerContacts.find((m) => Boolean(m.phone?.trim())) ||
      members.find((m) => m.role === 'manager' && Boolean(m.phone?.trim())),
    [managerContacts, members]
  );

  useEffect(() => {
    setOwnedOrgs((prev) =>
      prev.map((item) => (item.id === liveOrg.id ? { ...item, ...liveOrg } : item))
    );
  }, [liveOrg]);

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
  }, [user.uid, org.id, liveOrg.name, liveOrg.sector, sectorShortcutOpen]);

  const activeSectorLabel = effectiveProfile.sector || liveOrg.sector;

  async function handleQuickSwitchSector(targetOrg: Organization) {
    if (targetOrg.id === liveOrg.id) {
      setSectorShortcutOpen(false);
      return;
    }
    setSwitchingOrgId(targetOrg.id);
    try {
      await switchOrganization(user, targetOrg);
      await onProfileReload();
      setSectorShortcutOpen(false);
    } finally {
      setSwitchingOrgId(null);
    }
  }

  async function handleConfirmDeleteShortcutOrg() {
    if (!confirmDeleteOrg) return;
    setDeleteOrgError(null);
    setDeletingOrgId(confirmDeleteOrg.id);
    const target = confirmDeleteOrg;
    const isCurrent = target.id === liveOrg.id;
    try {
      await deleteOwnedOrganization({
        user,
        targetOrg: target,
        isCurrentOrg: isCurrent,
        fallbackOrgs: ownedOrgs,
      });
      setOwnedOrgs((prev) => prev.filter((item) => item.id !== target.id));
      setConfirmDeleteOrg(null);
      if (isCurrent) {
        setSectorShortcutOpen(false);
        await onProfileReload();
      }
    } catch {
      setDeleteOrgError(
        'Não foi possível remover este setor. Verifique se ele pertence à sua conta e tente novamente.'
      );
    } finally {
      setDeletingOrgId(null);
    }
  }

  async function handleSaveOwnPhone(e: React.FormEvent) {
    e.preventDefault();
    setSavingPhone(true);
    try {
      await updateOwnContactPhone(liveOrg.id, user.uid, phoneInput);
      await onProfileReload();
      setEditingPhone(false);
    } finally {
      setSavingPhone(false);
    }
  }

  const currentPageTitle =
    effectiveRole === 'manager'
      ? managerScreen === 'solicitacoes'
        ? 'Solicitações'
        : managerScreen === 'colaboradores'
          ? 'Colaboradores'
          : managerScreen === 'catalogo'
            ? 'Catálogo de EPIs'
            : managerScreen === 'estoque'
              ? 'Controle de Estoque'
              : managerScreen === 'planilhas'
                ? 'Planilhas & Dashboard'
                : 'Histórico Geral'
      : workerScreen === 'inicio'
        ? 'Início'
        : workerScreen === 'solicitar'
          ? 'Solicitar EPI'
          : 'Meus EPIs';

  const navContent = (
    <div className="flex flex-col h-full justify-between px-4 py-5 bg-white">
      <div className="space-y-5">
        <div className="px-3">
          <p className="text-[11px] font-bold tracking-wider uppercase text-[#066294]">MENU</p>
          <p className="text-xs text-slate-500 mt-1 truncate" title={liveOrg.name}>
            {liveOrg.name} · {effectiveRole === 'manager' ? 'Responsável' : 'Colaborador'}
          </p>
        </div>

        <nav className="space-y-1">
          {effectiveRole === 'worker' ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setWorkerScreen('inicio');
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm rounded-xl transition-colors whitespace-nowrap ${
                  workerScreen === 'inicio'
                    ? 'bg-[#EAF4FA] text-[#066294] font-semibold'
                    : 'text-[#0F2438] font-medium hover:bg-[#F4F8FB]'
                }`}
              >
                <LayoutGrid className="w-4 h-4 shrink-0" />
                Início
              </button>
              <button
                type="button"
                onClick={() => {
                  setWorkerScreen('solicitar');
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm rounded-xl transition-colors whitespace-nowrap ${
                  workerScreen === 'solicitar'
                    ? 'bg-[#EAF4FA] text-[#066294] font-semibold'
                    : 'text-[#0F2438] font-medium hover:bg-[#F4F8FB]'
                }`}
              >
                <PlusSquare className="w-4 h-4 shrink-0" />
                Solicitar EPI
              </button>
              <button
                type="button"
                onClick={() => {
                  setWorkerScreen('pedidos');
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 text-sm rounded-xl transition-colors whitespace-nowrap ${
                  workerScreen === 'pedidos'
                    ? 'bg-[#EAF4FA] text-[#066294] font-semibold'
                    : 'text-[#0F2438] font-medium hover:bg-[#F4F8FB]'
                }`}
              >
                <span className="inline-flex items-center gap-3">
                  <Archive className="w-4 h-4 shrink-0" />
                  Meus EPIs
                </span>
                <span className="font-mono tabular-nums text-xs text-slate-500">
                  {requests.length}
                </span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  setManagerScreen('solicitacoes');
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 text-sm rounded-xl transition-colors whitespace-nowrap ${
                  managerScreen === 'solicitacoes'
                    ? 'bg-[#EAF4FA] text-[#066294] font-semibold'
                    : 'text-[#0F2438] font-medium hover:bg-[#F4F8FB]'
                }`}
              >
                <span className="inline-flex items-center gap-3">
                  <ClipboardList className="w-4 h-4 shrink-0" />
                  Solicitações
                </span>
                {pendingCount > 0 && (
                  <span className="font-mono tabular-nums text-xs font-bold text-[#EC734E]">
                    {pendingCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setManagerScreen('colaboradores');
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm rounded-xl transition-colors whitespace-nowrap ${
                  managerScreen === 'colaboradores'
                    ? 'bg-[#EAF4FA] text-[#066294] font-semibold'
                    : 'text-[#0F2438] font-medium hover:bg-[#F4F8FB]'
                }`}
              >
                <Users className="w-4 h-4 shrink-0" />
                Colaboradores
              </button>
              <button
                type="button"
                onClick={() => {
                  setManagerScreen('catalogo');
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm rounded-xl transition-colors whitespace-nowrap ${
                  managerScreen === 'catalogo'
                    ? 'bg-[#EAF4FA] text-[#066294] font-semibold'
                    : 'text-[#0F2438] font-medium hover:bg-[#F4F8FB]'
                }`}
              >
                <Package className="w-4 h-4 shrink-0" />
                Catálogo de EPIs
              </button>
              <button
                type="button"
                onClick={() => {
                  setManagerScreen('estoque');
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 text-sm rounded-xl transition-colors whitespace-nowrap ${
                  managerScreen === 'estoque'
                    ? 'bg-[#EAF4FA] text-[#066294] font-semibold'
                    : 'text-[#0F2438] font-medium hover:bg-[#F4F8FB]'
                }`}
              >
                <span className="inline-flex items-center gap-3">
                  <Boxes className="w-4 h-4 shrink-0" />
                  Estoque de EPIs
                </span>
                {lowStockCount > 0 && (
                  <span className="font-mono tabular-nums text-xs font-bold text-[#EC734E]">
                    {lowStockCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setManagerScreen('historico');
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm rounded-xl transition-colors whitespace-nowrap ${
                  managerScreen === 'historico'
                    ? 'bg-[#EAF4FA] text-[#066294] font-semibold'
                    : 'text-[#0F2438] font-medium hover:bg-[#F4F8FB]'
                }`}
              >
                <History className="w-4 h-4 shrink-0" />
                Histórico Geral
              </button>
              <button
                type="button"
                onClick={() => {
                  setManagerScreen('planilhas');
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm rounded-xl transition-colors whitespace-nowrap ${
                  managerScreen === 'planilhas'
                    ? 'bg-[#EAF4FA] text-[#066294] font-semibold'
                    : 'text-[#0F2438] font-medium hover:bg-[#F4F8FB]'
                }`}
              >
                <FileSpreadsheet className="w-4 h-4 shrink-0" />
                Planilhas & Dashboard
              </button>
            </>
          )}
        </nav>
      </div>

      <div className="pt-4 border-t border-[#E6EEF5] space-y-1.5">
        <div className="px-3 pb-1">
          <p className="text-xs font-semibold text-[#0F2438] truncate">{effectiveProfile.name}</p>
          <p className="text-[11px] text-slate-500 truncate">{activeSectorLabel}</p>
        </div>

        {ownedOrgs.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              setSectorShortcutOpen(true);
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-[#066294] hover:bg-[#EAF4FA] rounded-xl transition-colors whitespace-nowrap"
          >
            <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" />
            Trocar setor
          </button>
        )}

        <PWAInstallButton variant="sidebar" />

        <button
          type="button"
          onClick={() => signOut(auth)}
          className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-700 hover:text-red-700 hover:bg-red-50 rounded-xl transition-colors whitespace-nowrap"
        >
          <LogOut className="w-3.5 h-3.5 shrink-0" />
          Sair
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F4F8FB] flex flex-col">
      {/* Desktop Top Header spanning full width like reference */}
      <header className="hidden lg:flex bg-white border-b border-[#E6EEF5] px-6 h-14 items-center justify-between gap-4 sticky top-0 z-30">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex items-center gap-2.5">
            <Shield className="w-5 h-5 text-[#066294] shrink-0" />
            <span className="text-sm font-bold tracking-tight uppercase text-[#0F2438] font-display whitespace-nowrap">
              {liveOrg.name}
            </span>
          </div>
          <span className="text-slate-300" aria-hidden="true">
            ·
          </span>
          <h1 className="text-sm font-medium text-slate-600 truncate">{currentPageTitle}</h1>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <PWAInstallButton variant="header" />
          {effectiveRole === 'worker' && workerScreen !== 'solicitar' && (
            <button
              type="button"
              onClick={() => setWorkerScreen('solicitar')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#066294] hover:bg-[#05527C] rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              <PlusSquare className="w-3.5 h-3.5" />
              Solicitar EPI
            </button>
          )}
          {effectiveRole === 'manager' && lowStockCount > 0 && managerScreen !== 'estoque' && (
            <button
              type="button"
              onClick={() => setManagerScreen('estoque')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#C44D27] bg-[#FDF0EB] hover:bg-[#F8E2D8] border border-[#F5C5B3] rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              <Boxes className="w-3.5 h-3.5" />
              Repor estoque ({lowStockCount})
            </button>
          )}
          {effectiveRole === 'manager' && managerScreen !== 'catalogo' && (
            <button
              type="button"
              onClick={() => setManagerScreen('catalogo')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#066294] hover:bg-[#05527C] rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              Catálogo EPI
            </button>
          )}
        </div>
      </header>

      <div className="flex-1 flex min-w-0">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:block w-64 bg-white border-r border-[#E6EEF5] shrink-0 sticky top-14 h-[calc(100vh-3.5rem)]">
          {navContent}
        </aside>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div
              className="fixed inset-0 bg-[#0F2438]/40 backdrop-blur-[1px]"
              onClick={() => setMobileMenuOpen(false)}
            />
            <aside className="relative w-64 max-w-[85vw] bg-white h-full border-r border-[#E6EEF5] z-10">
              <button
                type="button"
                aria-label="Fechar menu"
                onClick={() => setMobileMenuOpen(false)}
                className="absolute right-3 top-4 p-1.5 text-slate-500 hover:text-[#0F2438]"
              >
                <X className="w-4 h-4" />
              </button>
              {navContent}
            </aside>
          </div>
        )}

        {/* Main Content Viewport */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* Mobile Top Announcement Strip + App Bar (hidden on lg+) */}
          <div className="lg:hidden">


            <header className="bg-white border-b border-[#E6EEF5] px-3.5 pt-2 pb-2.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <button
                    type="button"
                    aria-label="Abrir navegação"
                    onClick={() => setMobileMenuOpen(true)}
                    className="min-h-[44px] min-w-[40px] -ml-1 flex items-center justify-center text-[#0F2438] hover:bg-[#F4F8FB] rounded-xl shrink-0"
                  >
                    <Menu className="w-6 h-6" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      effectiveRole === 'worker'
                        ? setWorkerScreen('inicio')
                        : setManagerScreen('solicitacoes')
                    }
                    className="flex items-center gap-1 font-display tracking-tight whitespace-nowrap shrink-0"
                  >
                    <span className="text-lg font-extrabold text-[#066294]">MEU</span>
                    <span className="text-xl font-black text-[#0F2438]">EPI</span>
                    <HardHat className="w-4 h-4 text-[#EC734E] -mt-2" />
                  </button>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    aria-label={effectiveRole === 'worker' ? 'Meus EPIs' : 'Colaboradores'}
                    onClick={() => {
                      if (effectiveRole === 'worker') {
                        setWorkerScreen(workerScreen === 'pedidos' ? 'inicio' : 'pedidos');
                      } else {
                        setManagerScreen('colaboradores');
                      }
                    }}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center text-[#066294] hover:bg-[#EAF4FA] rounded-xl"
                  >
                    <UserRound className="w-5 h-5" />
                  </button>

                  <button
                    type="button"
                    aria-label="Contato do setor / Responsável"
                    onClick={() => setMobileContactOpen((prev) => !prev)}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center text-[#066294] hover:bg-[#EAF4FA] rounded-xl"
                  >
                    <Phone className="w-5 h-5" />
                  </button>

                  {effectiveRole === 'worker' && (
                    <button
                      type="button"
                      aria-label="Abrir resumo da solicitação"
                      onClick={() => {
                        setWorkerScreen('solicitar');
                        setMobileCartOpen(true);
                      }}
                      className="relative min-h-[40px] min-w-[42px] flex items-center justify-center text-[#066294] hover:bg-[#EAF4FA] rounded-xl"
                    >
                      <ShoppingCart className="w-5 h-5" />
                      <span className="absolute top-1 right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[#EC734E] text-white text-[10px] font-bold font-mono tabular-nums flex items-center justify-center">
                        {mobileCartUnits}
                      </span>
                    </button>
                  )}
                </div>
              </div>

              {mobileContactOpen && (
                <div className="p-3 rounded-xl bg-[#F4F8FB] border border-[#E6EEF5] space-y-2.5 text-xs">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold text-[#0F2438] truncate">
                        Contato do setor · {liveOrg.sector || liveOrg.name}
                      </p>
                      <p className="text-[11px] text-slate-600 truncate">
                        {managerContact?.phone
                          ? `Responsável: ${managerContact.name} · ${managerContact.phone}`
                          : 'Nenhum telefone/WhatsApp cadastrado para o responsável'}
                      </p>
                    </div>

                    {effectiveRole === 'worker' ? (
                      managerContact?.phone ? (
                        <a
                          href={
                            buildWhatsAppUrl(
                              managerContact.phone,
                              `Olá, sou ${effectiveProfile.name} do setor ${activeSectorLabel}.`
                            ) || '#'
                          }
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg whitespace-nowrap shrink-0"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          WhatsApp
                        </a>
                      ) : null
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setPhoneInput(managerContact?.phone || profile.phone || '');
                          setEditingPhone((prev) => !prev);
                        }}
                        className="px-3 py-1.5 text-[11px] font-semibold text-[#066294] bg-white border border-[#DCEEF8] rounded-lg whitespace-nowrap shrink-0"
                      >
                        {editingPhone
                          ? 'Cancelar'
                          : managerContact?.phone
                            ? 'Alterar WhatsApp'
                            : 'Cadastrar WhatsApp'}
                      </button>
                    )}
                  </div>

                  {effectiveRole === 'manager' && editingPhone && (
                    <form onSubmit={handleSaveOwnPhone} className="flex items-center gap-2">
                      <input
                        type="tel"
                        maxLength={32}
                        value={phoneInput}
                        onChange={(e) => setPhoneInput(e.target.value)}
                        placeholder="(11) 99999-9999"
                        className="flex-1 px-3 py-1.5 text-xs font-mono bg-white border border-[#D8E5F0] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#066294]"
                      />
                      <button
                        type="submit"
                        disabled={savingPhone}
                        className="px-3 py-1.5 text-xs font-semibold text-white bg-[#066294] hover:bg-[#05527C] disabled:opacity-60 rounded-lg whitespace-nowrap shrink-0"
                      >
                        {savingPhone ? 'Salvando...' : 'Salvar'}
                      </button>
                    </form>
                  )}
                </div>
              )}

              {effectiveRole === 'worker' && (
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={mobileSearchTerm}
                    onChange={(e) => {
                      setMobileSearchTerm(e.target.value);
                      if (workerScreen !== 'solicitar') {
                        setWorkerScreen('solicitar');
                      }
                    }}
                    placeholder="Pesquise aqui por EPI ou CA"
                    className="w-full pl-9 pr-3 py-2.5 text-sm bg-[#F4F8FB] border border-[#DCEEF8] rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#066294]"
                  />
                </div>
              )}


            </header>
          </div>

          <main className="flex-1 p-3.5 sm:p-6 lg:p-8 max-w-6xl w-full mx-auto">
            {/* Mobile Screen & Sector Context Strip */}
            <div className="lg:hidden mb-4 flex items-center justify-between gap-2 pb-3 border-b border-[#E6EEF5]">
              <div className="min-w-0">
                <h1 className="text-base font-bold text-[#0F2438] truncate leading-tight">
                  {currentPageTitle}
                </h1>
                <p className="text-[11px] text-slate-500 truncate mt-0.5">
                  {activeSectorLabel} · {effectiveRole === 'manager' ? 'Responsável' : 'Colaborador'}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <PWAInstallButton variant="header" />
                {effectiveRole === 'manager' && lowStockCount > 0 && managerScreen !== 'estoque' && (
                  <button
                    type="button"
                    onClick={() => setManagerScreen('estoque')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-[#C44D27] bg-[#FDF0EB] border border-[#F5C5B3] rounded-xl whitespace-nowrap"
                  >
                    <Boxes className="w-3.5 h-3.5" />
                    Repor ({lowStockCount})
                  </button>
                )}
                {ownedOrgs.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setSectorShortcutOpen(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-[#066294] bg-[#EAF4FA] border border-[#DCEEF8] rounded-xl whitespace-nowrap"
                  >
                    <ArrowLeftRight className="w-3 h-3" />
                    Setores
                  </button>
                )}
              </div>
            </div>
            {effectiveRole === 'worker' ? (
              workerScreen === 'inicio' ? (
                <WorkerHomeView
                  profile={effectiveProfile}
                  org={liveOrg}
                  requests={requests}
                  onGoToSolicitar={() => setWorkerScreen('solicitar')}
                  onGoToPedidos={() => setWorkerScreen('pedidos')}
                />
              ) : workerScreen === 'solicitar' ? (
                <SolicitarEpiView
                  user={user}
                  profile={effectiveProfile}
                  org={liveOrg}
                  catalog={catalog}
                  memberStatus={currentMemberStatus}
                  onRequestCreated={() => setWorkerScreen('pedidos')}
                  searchTerm={mobileSearchTerm}
                  onSearchTermChange={setMobileSearchTerm}
                  onCartCountChange={setMobileCartUnits}
                  mobileCartOpen={mobileCartOpen}
                  onCloseMobileCart={() => setMobileCartOpen(false)}
                />
              ) : (
                <WorkerRequestsView
                  requests={requests}
                  onGoToCatalog={() => setWorkerScreen('solicitar')}
                />
              )
            ) : managerScreen === 'solicitacoes' ? (
              <ManagerRequestsView
                user={user}
                org={liveOrg}
                requests={requests}
                members={members}
                catalog={catalog}
              />
            ) : managerScreen === 'colaboradores' ? (
              <ManagerTeamView
                user={user}
                org={liveOrg}
                ownedOrgs={ownedOrgs}
                members={members}
                invites={invites}
                onOwnProfileUpdated={onProfileReload}
              />
            ) : managerScreen === 'catalogo' ? (
              <ManagerCatalogView org={liveOrg} catalog={catalog} />
            ) : managerScreen === 'estoque' ? (
              <ManagerStockView
                org={liveOrg}
                catalog={catalog}
                onOpenCatalog={() => setManagerScreen('catalogo')}
              />
            ) : managerScreen === 'planilhas' ? (
              <ManagerSpreadsheetsView
                org={liveOrg}
                requests={requests}
                catalog={catalog}
                members={members}
              />
            ) : (
              <ManagerHistoryView
                org={liveOrg}
                requests={requests}
                onOpenSpreadsheets={() => setManagerScreen('planilhas')}
              />
            )}
          </main>
        </div>
      </div>

      {sectorShortcutOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#0F2438]/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="sector-shortcut-title"
        >
          <div className="bg-white border border-[#E6EEF5] rounded-2xl max-w-md w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#EEF4F8] pb-3">
              <div>
                <h3 id="sector-shortcut-title" className="text-sm font-semibold text-[#0F2438]">
                  Atalho de setores cadastrados
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Selecione um setor para alternar imediatamente.
                </p>
              </div>
              <button
                type="button"
                aria-label="Fechar"
                onClick={() => {
                  setSectorShortcutOpen(false);
                  setConfirmDeleteOrg(null);
                  setDeleteOrgError(null);
                }}
                className="p-1 text-slate-400 hover:text-[#0F2438]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {deleteOrgError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">
                {deleteOrgError}
              </div>
            )}

            {confirmDeleteOrg && (
              <div className="p-3.5 rounded-xl bg-red-50/80 border border-red-200 space-y-3">
                <p className="text-xs text-red-900 leading-relaxed">
                  Deseja remover o setor{' '}
                  <strong>{confirmDeleteOrg.name || confirmDeleteOrg.sector}</strong> da sua lista?
                </p>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    disabled={Boolean(deletingOrgId)}
                    onClick={() => {
                      setConfirmDeleteOrg(null);
                      setDeleteOrgError(null);
                    }}
                    className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-[#0F2438]"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(deletingOrgId)}
                    onClick={() => void handleConfirmDeleteShortcutOrg()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-60 rounded-lg"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    {deletingOrgId === confirmDeleteOrg.id ? 'Removendo...' : 'Confirmar remoção'}
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-2 max-h-72 overflow-y-auto">
              {ownedOrgs.map((item) => {
                const entry = item.id === liveOrg.id ? liveOrg : item;
                const isCurrent = entry.id === liveOrg.id;
                const isBusy = switchingOrgId === entry.id;
                return (
                  <div key={entry.id} className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={Boolean(switchingOrgId) || Boolean(deletingOrgId)}
                      onClick={() => void handleQuickSwitchSector(entry)}
                      className={`flex-1 min-w-0 flex items-center justify-between gap-3 px-3.5 py-3 rounded-xl border text-left transition-colors ${
                        isCurrent
                          ? 'bg-[#DCEEF8] border-[#066294] text-[#0F2438]'
                          : 'bg-[#F4F8FB] hover:bg-[#EAF4FA] border-[#E6EEF5] text-[#0F2438]'
                      }`}
                    >
                      <span className="text-sm font-semibold truncate">
                        {entry.name || entry.sector}
                      </span>
                      <span className="text-[11px] font-semibold text-[#066294] shrink-0">
                        {isBusy ? 'Abrindo...' : isCurrent ? 'Atual' : 'Entrar'}
                      </span>
                    </button>
                    {(entry.ownerId === user.uid || (entry.mode as string) === 'demo') && (
                      <button
                        type="button"
                        aria-label={`Remover setor ${entry.name || entry.sector}`}
                        title="Remover setor"
                        disabled={Boolean(switchingOrgId) || Boolean(deletingOrgId)}
                        onClick={() => {
                          setDeleteOrgError(null);
                          setConfirmDeleteOrg(entry);
                        }}
                        className="p-3 rounded-xl border border-[#E6EEF5] bg-[#F4F8FB] text-slate-400 hover:text-red-600 hover:bg-red-50 hover:border-red-200 disabled:opacity-50 transition-colors shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="pt-2 border-t border-[#EEF4F8] flex flex-wrap items-center justify-between gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setSectorShortcutOpen(false);
                  setConfirmDeleteOrg(null);
                  setDeleteOrgError(null);
                  onOpenNewSector();
                }}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#066294] bg-[#EAF4FA] hover:bg-[#DCEEF8] rounded-xl transition-colors"
              >
                <PlusSquare className="w-3.5 h-3.5" />
                Cadastrar novo setor
              </button>
              <button
                type="button"
                onClick={() => {
                  setSectorShortcutOpen(false);
                  setConfirmDeleteOrg(null);
                  setDeleteOrgError(null);
                }}
                className="min-h-[40px] px-3.5 py-2 text-xs font-medium text-slate-600 hover:text-[#0F2438]"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
