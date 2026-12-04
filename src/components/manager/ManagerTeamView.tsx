import { useMemo, useState } from 'react';
import {
  Building2,
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  Link2,
  MessageCircle,
  Pencil,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { InviteQrModal } from './InviteQrModal';
import { MemberStatusLabel } from '../StatusBadge';
import {
  addOrganizationSector,
  createDirectMember,
  createInviteToken,
  deleteMember,
  deleteOwnedOrganization,
  renameOrganizationSector,
  replaceInviteToken,
  revokeInviteToken,
  updateMemberDetails,
  updateMemberStatus,
} from '../../services/epiService';
import { buildWhatsAppUrl, formatDateTimeBr } from '../../lib/validation';
import type {
  InviteToken,
  MemberStatus,
  Organization,
  OrganizationMember,
  UserRole,
} from '../../types/epi';

interface ManagerTeamViewProps {
  user: User;
  org: Organization;
  ownedOrgs?: Organization[];
  members: OrganizationMember[];
  invites: InviteToken[];
  onOwnProfileUpdated?: () => Promise<void>;
}

function getMemberStatusLabelPt(status: MemberStatus): string {
  switch (status) {
    case 'active':
      return 'Ativo';
    case 'away':
      return 'Afastado';
    case 'terminated':
      return 'Encerrado';
  }
}

function parseTeamError(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : fallback;
  try {
    const parsed = JSON.parse(raw) as { error?: string; path?: string };
    if (parsed.error) {
      if (
        parsed.error.includes('Missing or insufficient permissions') ||
        parsed.error.includes('PERMISSION_DENIED')
      ) {
        const p = parsed.path || '';
        const area = p.includes('/members/')
          ? 'cadastro de colaborador'
          : p.startsWith('invites/')
            ? 'link de convite'
            : p.startsWith('users/')
              ? 'perfil do usuário'
              : p.startsWith('organizations/')
                ? 'setor principal'
                : 'registro';
        return `Sem permissão para atualizar o ${area}. Recarregue a página e tente novamente.`;
      }
      if (parsed.error.includes('Quota exceeded')) {
        return 'Limite diário de uso do banco de dados atingido. Tente novamente mais tarde.';
      }
      if (parsed.error.includes('offline') || parsed.error.includes('NOT_FOUND')) {
        return 'Não foi possível conectar ao banco de dados. Verifique sua conexão e tente novamente.';
      }
      return fallback;
    }
  } catch {
    // non-JSON validation message
  }
  return raw || fallback;
}

export function ManagerTeamView({
  user,
  org,
  ownedOrgs = [],
  members,
  invites,
  onOwnProfileUpdated,
}: ManagerTeamViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | MemberStatus>('all');
  const [expandedMemberIds, setExpandedMemberIds] = useState<Record<string, boolean>>({});
  const [mobileSectorsOpen, setMobileSectorsOpen] = useState(false);
  const [mobileDirectAddOpen, setMobileDirectAddOpen] = useState(false);
  const [mobileInviteOpen, setMobileInviteOpen] = useState(false);

  function toggleMemberExpanded(id: string) {
    setExpandedMemberIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  // Sector registration, rename & delete state
  const [newSectorName, setNewSectorName] = useState('');
  const [savingSector, setSavingSector] = useState(false);
  const [renamingTarget, setRenamingTarget] = useState<{
    oldName: string;
    isMainSector: boolean;
  } | null>(null);
  const [renameInput, setRenameInput] = useState('');
  const [savingRename, setSavingRename] = useState(false);
  const [renameError, setRenameError] = useState<string | null>(null);
  const [removingCurrentOrg, setRemovingCurrentOrg] = useState(false);
  const [deletingCurrentOrg, setDeletingCurrentOrg] = useState(false);
  const [deleteCurrentOrgError, setDeleteCurrentOrgError] = useState<string | null>(null);

  // Direct registration state
  const [name, setName] = useState('');
  const [sector, setSector] = useState(org.sector);
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<UserRole>('worker');
  const [savingMember, setSavingMember] = useState(false);

  // Edit existing collaborator modal state
  const [editingMember, setEditingMember] = useState<OrganizationMember | null>(null);
  const [editName, setEditName] = useState('');
  const [editSector, setEditSector] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editRole, setEditRole] = useState<UserRole>('worker');
  const [editStatus, setEditStatus] = useState<MemberStatus>('active');
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Delete terminated collaborator modal state
  const [removingMember, setRemovingMember] = useState<OrganizationMember | null>(null);
  const [deletingMember, setDeletingMember] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Permanent sector link creation state
  const [inviteSector, setInviteSector] = useState(org.sector);
  const [inviteRole, setInviteRole] = useState<UserRole>('worker');
  const [creatingInvite, setCreatingInvite] = useState(false);
  const [busyInviteId, setBusyInviteId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [activeInvite, setActiveInvite] = useState<InviteToken | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const availableSectors = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    const candidates = [
      org.sector,
      ...(org.sectors ?? []),
      ...members.map((m) => m.sector),
    ];
    for (const raw of candidates) {
      const clean = (raw || '').trim();
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      list.push(clean);
    }
    return list;
  }, [org.sector, org.sectors, members]);

  const filteredMembers = useMemo(() => {
    const term = search.trim().toLowerCase();
    return members.filter((m) => {
      if (statusFilter !== 'all' && m.status !== statusFilter) return false;
      if (term) {
        const hit =
          m.name.toLowerCase().includes(term) ||
          m.sector.toLowerCase().includes(term) ||
          (m.phone || '').toLowerCase().includes(term) ||
          (m.email || '').toLowerCase().includes(term);
        if (!hit) return false;
      }
      return true;
    });
  }, [members, statusFilter, search]);

  async function handleDirectAdd(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setSavingMember(true);
    try {
      await createDirectMember({
        org,
        name,
        sector: sector.trim() || org.sector,
        phone,
        email,
        role,
      });
      setName('');
      setPhone('');
      setEmail('');
      setFeedback('Colaborador cadastrado na organização.');
    } finally {
      setSavingMember(false);
    }
  }

  async function handleCreateInvite(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setCreatingInvite(true);
    try {
      const targetSector = inviteSector.trim() || org.sector;
      const inviteId = await createInviteToken({
        org,
        createdBy: user.uid,
        sector: targetSector,
        role: inviteRole,
      });
      const newInvite: InviteToken = {
        id: inviteId,
        organizationId: org.id,
        organizationName: org.name,
        orgOwnerId: org.ownerId,
        sector: targetSector,
        role: inviteRole,
        createdBy: user.uid,
        used: false,
        mode: org.mode,
        createdAt: new Date() as any,
      };
      setActiveInvite(newInvite);
      setFeedback(`Link de convite do posto "${targetSector}" criado. Você pode copiar e enviar para vários colaboradores.`);
    } finally {
      setCreatingInvite(false);
    }
  }

  async function handleRegenerateInvite(inv: InviteToken) {
    setFeedback(null);
    setBusyInviteId(inv.id);
    try {
      const newInviteId = await replaceInviteToken({
        oldInviteId: inv.id,
        org,
        createdBy: user.uid,
        sector: inv.sector,
        role: inv.role,
      });
      setFeedback(`Link anterior apagado e novo link de convite gerado para o posto "${inv.sector}".`);
      if (activeInvite?.id === inv.id) {
        setActiveInvite({
          ...inv,
          id: newInviteId,
        });
      }
    } finally {
      setBusyInviteId(null);
    }
  }

  async function handleDeleteInvite(inv: InviteToken) {
    setFeedback(null);
    setBusyInviteId(inv.id);
    try {
      await revokeInviteToken(inv.id);
      if (activeInvite?.id === inv.id) {
        setActiveInvite(null);
      }
      setFeedback(`Link de convite do posto "${inv.sector}" apagado. O link anterior não funciona mais.`);
    } finally {
      setBusyInviteId(null);
    }
  }

  function getInviteUrl(inviteId: string): string {
    return `${window.location.origin}/?invite=${encodeURIComponent(inviteId)}`;
  }

  async function handleCopyInvite(inviteId: string) {
    try {
      await navigator.clipboard.writeText(getInviteUrl(inviteId));
      setCopiedId(inviteId);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // ignore clipboard errors in restricted frames
    }
  }

  async function handleAddSector(e: React.FormEvent) {
    e.preventDefault();
    const clean = newSectorName.trim();
    if (clean.length < 2) return;
    setFeedback(null);
    setSavingSector(true);
    try {
      await addOrganizationSector(org, clean);
      setSector(clean);
      setInviteSector(clean);
      setNewSectorName('');
      setFeedback(`Novo posto "${clean}" cadastrado.`);
    } finally {
      setSavingSector(false);
    }
  }

  function openRenameModal(oldName: string, isMainSector: boolean) {
    setRenamingTarget({ oldName, isMainSector });
    setRenameInput(oldName);
    setRenameError(null);
  }

  async function handleConfirmRenameSector(e: React.FormEvent) {
    e.preventDefault();
    if (!renamingTarget) return;
    setRenameError(null);
    setSavingRename(true);
    try {
      const updatedName = await renameOrganizationSector({
        org,
        oldName: renamingTarget.oldName,
        newName: renameInput,
        isMainSector: renamingTarget.isMainSector,
        members,
        invites,
      });
      const oldLower = renamingTarget.oldName.trim().toLowerCase();
      const updatedMain =
        renamingTarget.isMainSector ||
        oldLower === org.sector.trim().toLowerCase() ||
        oldLower === org.name.trim().toLowerCase();
      if (sector.trim().toLowerCase() === oldLower) {
        setSector(updatedName);
      }
      if (inviteSector.trim().toLowerCase() === oldLower) {
        setInviteSector(updatedName);
      }
      if (updatedMain && onOwnProfileUpdated) {
        await onOwnProfileUpdated();
      }
      setFeedback(`Nome alterado de "${renamingTarget.oldName}" para "${updatedName}".`);
      setRenamingTarget(null);
    } catch (err) {
      const baseMsg = parseTeamError(err, 'Não foi possível alterar o nome do setor.');
      if ((org.mode as string) === 'demo' && baseMsg.includes('setor principal')) {
        setRenameError(
          'Este é o ambiente de teste antigo (demonstração). Para usar um setor definitivo com o nome desejado, cadastre um setor próprio em "Trocar setor > Cadastrar novo setor".'
        );
      } else if (org.ownerId && org.ownerId !== user.uid && baseMsg.includes('setor principal')) {
        setRenameError(
          'Este setor principal foi criado por outra conta. Entre com a conta criadora para renomear o setor principal.'
        );
      } else {
        setRenameError(baseMsg);
      }
    } finally {
      setSavingRename(false);
    }
  }

  async function handleStatusChange(memberId: string, nextStatus: MemberStatus) {
    await updateMemberStatus(org.id, memberId, nextStatus);
  }

  function openEditModal(member: OrganizationMember) {
    setEditingMember(member);
    setEditName(member.name);
    setEditSector(member.sector || org.sector);
    setEditPhone(member.phone || '');
    setEditEmail(member.email || '');
    setEditRole(member.role);
    setEditStatus(member.status);
    setEditError(null);
  }

  async function handleSaveMemberEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingMember) return;
    setEditError(null);
    setSavingEdit(true);
    const isOwnerMember = editingMember.linkedUid === org.ownerId;
    try {
      await updateMemberDetails({
        orgId: org.id,
        memberId: editingMember.id,
        linkedUid: editingMember.linkedUid,
        isOwnerMember,
        name: editName,
        sector: editSector,
        phone: editPhone,
        email: editEmail,
        role: editRole,
        status: editStatus,
      });
      if (
        onOwnProfileUpdated &&
        (editingMember.linkedUid === user.uid || editingMember.id === user.uid)
      ) {
        await onOwnProfileUpdated();
      }
      setFeedback(`Cadastro de "${editName.trim()}" atualizado com sucesso.`);
      setEditingMember(null);
    } catch (err) {
      setEditError(parseTeamError(err, 'Não foi possível salvar as alterações.'));
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleConfirmDeleteMember() {
    if (!removingMember) return;
    setDeleteError(null);
    setDeletingMember(true);
    try {
      await deleteMember(org.id, removingMember.id);
      setFeedback(`Colaborador "${removingMember.name}" removido da lista.`);
      setRemovingMember(null);
    } catch (err) {
      setDeleteError(parseTeamError(err, 'Não foi possível remover o colaborador.'));
    } finally {
      setDeletingMember(false);
    }
  }

  async function handleConfirmDeleteCurrentOrg() {
    setDeleteCurrentOrgError(null);
    setDeletingCurrentOrg(true);
    try {
      await deleteOwnedOrganization({
        user,
        targetOrg: org,
        isCurrentOrg: true,
        fallbackOrgs: ownedOrgs,
      });
      setRemovingCurrentOrg(false);
      if (onOwnProfileUpdated) {
        await onOwnProfileUpdated();
      }
    } catch (err) {
      setDeleteCurrentOrgError(
        parseTeamError(err, 'Não foi possível remover este setor. Verifique sua permissão e tente novamente.')
      );
    } finally {
      setDeletingCurrentOrg(false);
    }
  }

  return (
    <div className="space-y-6">
      {feedback && (
        <div className="p-3.5 rounded-2xl bg-[#DCEEF8] border border-[#BFDFF2] text-xs text-[#0F2438] font-medium">
          {feedback}
        </div>
      )}

      {/* Registered Posts Bar */}
      <form
        onSubmit={handleAddSector}
        className="bg-white border border-[#E6EEF5] rounded-2xl p-4 sm:p-5 shadow-[0_2px_12px_-4px_rgba(15,36,56,0.03)]"
      >
        <button
          type="button"
          aria-expanded={mobileSectorsOpen}
          onClick={() => setMobileSectorsOpen((prev) => !prev)}
          className="md:hidden w-full flex items-center justify-between gap-3 text-left"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-full bg-[#EAF4FA] text-[#066294] flex items-center justify-center shrink-0">
              <Building2 className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-[#0F2438]">Postos cadastrados</h2>
              <p className="text-[11px] text-slate-500 truncate">
                {availableSectors.length} {availableSectors.length === 1 ? 'posto' : 'postos'}
              </p>
            </div>
          </div>
          <ChevronDown
            className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${
              mobileSectorsOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        <div
          className={`${
            mobileSectorsOpen ? 'flex mt-3 pt-3 border-t border-[#EEF4F8]' : 'hidden'
          } md:flex md:mt-0 md:pt-0 md:border-t-0 flex-col lg:flex-row lg:items-center justify-between gap-4`}
        >
          <div className="min-w-0 space-y-2">
            <div className="hidden md:flex items-center gap-2 flex-wrap">
              <span className="w-7 h-7 rounded-full bg-[#EAF4FA] text-[#066294] flex items-center justify-center shrink-0">
                <Building2 className="w-4 h-4" />
              </span>
              <h2 className="text-sm font-semibold text-[#0F2438]">Setor e postos cadastrados</h2>
              <span className="text-slate-300" aria-hidden="true">
                ·
              </span>
              <span className="text-xs font-medium text-[#066294]">{org.name}</span>
              <button
                type="button"
                onClick={() => openRenameModal(org.name, true)}
                className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold text-[#066294] bg-[#EAF4FA] hover:bg-[#DCEEF8] rounded-lg transition-colors"
                title="Editar nome do setor principal"
              >
                <Pencil className="w-3 h-3" />
                Editar nome do setor
              </button>
              {(org.ownerId === user.uid || (org.mode as string) === 'demo') && (
                <button
                  type="button"
                  onClick={() => {
                    setDeleteCurrentOrgError(null);
                    setRemovingCurrentOrg(true);
                  }}
                  className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold text-red-700 bg-red-50 hover:bg-red-100 rounded-lg transition-colors"
                  title="Remover este setor da sua lista"
                >
                  <Trash2 className="w-3 h-3" />
                  Remover setor
                </button>
              )}
            </div>

            <div className="md:hidden flex items-center justify-between gap-2 pb-1">
              <div className="min-w-0">
                <p className="text-[11px] text-slate-500">Nome do setor principal</p>
                <p className="text-xs font-semibold text-[#0F2438] truncate">{org.name}</p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => openRenameModal(org.name, true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-[#066294] bg-[#EAF4FA] hover:bg-[#DCEEF8] rounded-xl shrink-0"
                >
                  <Pencil className="w-3 h-3" />
                  Editar
                </button>
                {(org.ownerId === user.uid || (org.mode as string) === 'demo') && (
                  <button
                    type="button"
                    aria-label="Remover setor"
                    onClick={() => {
                      setDeleteCurrentOrgError(null);
                      setRemovingCurrentOrg(true);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-red-700 bg-red-50 hover:bg-red-100 rounded-xl shrink-0"
                  >
                    <Trash2 className="w-3 h-3" />
                    Remover
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 md:pl-9">
              {availableSectors.map((sec) => {
                const secLower = sec.trim().toLowerCase();
                const isMain =
                  secLower === org.sector.trim().toLowerCase() ||
                  secLower === org.name.trim().toLowerCase();
                return (
                  <span
                    key={sec}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs text-[#0F2438] bg-[#F4F8FB] border border-[#E6EEF5] rounded-xl"
                  >
                    <span>{sec}</span>
                    <button
                      type="button"
                      onClick={() => openRenameModal(sec, isMain)}
                      aria-label={`Editar nome de ${sec}`}
                      title={`Editar nome de ${sec}`}
                      className="p-0.5 text-slate-400 hover:text-[#066294] transition-colors"
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                  </span>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2 shrink-0 lg:w-[380px]">
            <input
              type="text"
              maxLength={80}
              value={newSectorName}
              onChange={(e) => setNewSectorName(e.target.value)}
              placeholder="Novo posto"
              className="flex-1 px-3 py-2 text-xs border border-[#D8E5F0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#066294]"
            />
            <button
              type="submit"
              disabled={savingSector || newSectorName.trim().length < 2}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#066294] hover:bg-[#05527C] disabled:opacity-50 rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              {savingSector ? 'Cadastrando...' : 'Cadastrar posto'}
            </button>
          </div>
        </div>
      </form>

      {/* Two-Column Creation Grid: Direct Add + Exclusive Invite Link */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-6 items-start">
        <form
          onSubmit={handleDirectAdd}
          className="bg-white border border-[#E6EEF5] rounded-2xl p-4 sm:p-5 shadow-[0_2px_12px_-4px_rgba(15,36,56,0.03)]"
        >
          <button
            type="button"
            aria-expanded={mobileDirectAddOpen}
            onClick={() => setMobileDirectAddOpen((prev) => !prev)}
            className="md:hidden w-full flex items-center justify-between gap-3 text-left"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-full bg-[#EAF4FA] text-[#066294] flex items-center justify-center shrink-0">
                <UserPlus className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-[#0F2438]">
                  Cadastro direto de colaborador
                </h2>
                <p className="text-[11px] text-slate-500">Toque para preencher o cadastro</p>
              </div>
            </div>
            <ChevronDown
              className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${
                mobileDirectAddOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          <div className="hidden md:flex items-center gap-2.5 border-b border-[#EEF4F8] pb-3">
            <span className="w-7 h-7 rounded-full bg-[#EAF4FA] text-[#066294] flex items-center justify-center shrink-0">
              <UserPlus className="w-4 h-4" />
            </span>
            <h2 className="text-sm font-semibold text-[#0F2438]">
              Cadastro direto de colaborador
            </h2>
          </div>

          <div
            className={`${
              mobileDirectAddOpen ? 'block mt-4 pt-4 border-t border-[#EEF4F8]' : 'hidden'
            } md:block md:mt-4 md:pt-0 md:border-t-0 space-y-4`}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nome completo *
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={100}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex: João Pedro Ferreira"
                  className="w-full px-3 py-2 text-xs border border-[#D8E5F0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#066294]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Posto *</label>
                <select
                  required
                  value={sector}
                  onChange={(e) => setSector(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-[#D8E5F0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#066294]"
                >
                  {availableSectors.map((sec) => (
                    <option key={sec} value={sec}>
                      {sec}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  WhatsApp / Celular
                </label>
                <input
                  type="tel"
                  maxLength={32}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="(11) 99999-9999"
                  className="w-full px-3 py-2 text-xs font-mono border border-[#D8E5F0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#066294]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">E-mail</label>
                <input
                  type="email"
                  maxLength={160}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="colaborador@empresa.com"
                  className="w-full px-3 py-2 text-xs border border-[#D8E5F0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#066294]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Perfil</label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as UserRole)}
                  className="w-full px-3 py-2 text-xs bg-white border border-[#D8E5F0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#066294]"
                >
                  <option value="worker">Colaborador</option>
                  <option value="manager">Responsável</option>
                </select>
              </div>
            </div>

            <button
              type="submit"
              disabled={savingMember}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#066294] hover:bg-[#05527C] disabled:opacity-60 rounded-xl transition-colors"
            >
              <UserPlus className="w-3.5 h-3.5" />
              {savingMember ? 'Salvando...' : 'Cadastrar colaborador'}
            </button>
          </div>
        </form>

        {/* Link de convite */}
        <div className="bg-white border border-[#E6EEF5] rounded-2xl p-4 sm:p-5 shadow-[0_2px_12px_-4px_rgba(15,36,56,0.03)]">
          <button
            type="button"
            aria-expanded={mobileInviteOpen}
            onClick={() => setMobileInviteOpen((prev) => !prev)}
            className="md:hidden w-full flex items-center justify-between gap-3 text-left"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-full bg-[#FDF0EB] text-[#EC734E] flex items-center justify-center shrink-0">
                <Link2 className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-[#0F2438]">Link de convite</h2>
                <p className="text-[11px] text-slate-500">
                  {invites.length === 0
                    ? 'Toque para gerar link ou QR Code'
                    : `${invites.length} ${invites.length === 1 ? 'link ativo' : 'links ativos'}`}
                </p>
              </div>
            </div>
            <ChevronDown
              className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${
                mobileInviteOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          <div className="hidden md:flex items-start gap-2.5 border-b border-[#EEF4F8] pb-3">
            <span className="w-7 h-7 rounded-full bg-[#FDF0EB] text-[#EC734E] flex items-center justify-center shrink-0 mt-0.5">
              <Link2 className="w-4 h-4" />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-[#0F2438]">
                Link de convite
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                Um link fixo que você pode copiar e enviar para vários colaboradores ao mesmo tempo entrarem diretamente no posto sem expirar.
              </p>
            </div>
          </div>

          <div
            className={`${
              mobileInviteOpen ? 'block mt-4 pt-4 border-t border-[#EEF4F8]' : 'hidden'
            } md:block md:mt-4 md:pt-0 md:border-t-0 space-y-4`}
          >
            <p className="md:hidden text-[11px] text-slate-500 leading-relaxed">
              Um link fixo que você pode copiar e enviar para vários colaboradores ao mesmo tempo entrarem diretamente no posto sem expirar.
            </p>

            <form onSubmit={handleCreateInvite} className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Posto</label>
              <select
                required
                value={inviteSector}
                onChange={(e) => setInviteSector(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-[#D8E5F0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#066294]"
              >
                {availableSectors.map((sec) => (
                  <option key={sec} value={sec}>
                    {sec}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Perfil</label>
              <select
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value as UserRole)}
                className="w-full px-3 py-2 text-xs bg-white border border-[#D8E5F0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#066294]"
              >
                <option value="worker">Colaborador</option>
                <option value="manager">Responsável</option>
              </select>
            </div>
            <button
              type="submit"
              disabled={creatingInvite}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#EC734E] hover:bg-[#DA623D] disabled:opacity-50 rounded-xl transition-colors whitespace-nowrap"
            >
              {creatingInvite ? 'Gerando...' : 'Gerar Link + QR'}
            </button>
          </form>

          <div className="space-y-2.5 max-h-72 overflow-y-auto pt-1">
            {invites.length === 0 ? (
              <p className="text-xs text-slate-500 py-3">
                Nenhum link de convite ativo no momento. Selecione o posto acima e clique em Gerar Link + QR.
              </p>
            ) : (
              invites.map((inv) => {
                const url = getInviteUrl(inv.id);
                const isBusy = busyInviteId === inv.id;
                return (
                  <div
                    key={inv.id}
                    className="p-3.5 rounded-xl bg-[#F4F8FB] border border-[#E6EEF5] space-y-2.5 text-xs"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#0F2438]">
                          {inv.sector} · {inv.role === 'manager' ? 'Responsável' : 'Colaborador'}
                        </p>
                        <p className="text-[11px] text-emerald-700 font-medium">
                          Link de convite ativo · Sem validade · Vários colaboradores
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setActiveInvite(inv)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-[#066294] bg-white border border-[#D8E5F0] rounded-lg hover:bg-[#EAF4FA]"
                          title="Abrir QR Code do posto"
                        >
                          <QrCode className="w-3 h-3 text-[#EC734E]" />
                          QR Code
                        </button>
                        <a
                          href={`https://wa.me/?text=${encodeURIComponent(
                            `Acesse o posto ${inv.sector} (${org.name}) no MEU EPI para solicitar seus EPIs: ${url}`
                          )}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100"
                          title="Compartilhar no WhatsApp"
                        >
                          <MessageCircle className="w-3 h-3" />
                          WhatsApp
                        </a>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleRegenerateInvite(inv)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-[#066294] bg-white border border-[#D8E5F0] rounded-lg hover:bg-[#EAF4FA] disabled:opacity-50"
                          title="Apagar link atual e gerar outro novo"
                        >
                          <RefreshCw className={`w-3 h-3 ${isBusy ? 'animate-spin' : ''}`} />
                          Gerar outro
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDeleteInvite(inv)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-red-700 bg-white border border-red-200 rounded-lg hover:bg-red-50 disabled:opacity-50"
                          title="Apagar este link permanentemente"
                        >
                          <Trash2 className="w-3 h-3" />
                          Apagar
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        readOnly
                        value={url}
                        className="flex-1 min-w-0 px-3 py-1.5 text-[11px] font-mono bg-white border border-[#D8E5F0] rounded-lg text-slate-600 select-all focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => void handleCopyInvite(inv.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-[11px] font-semibold text-[#0F2438] bg-white border border-[#D8E5F0] rounded-lg hover:bg-[#EAF4FA] shrink-0"
                      >
                        {copiedId === inv.id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        {copiedId === inv.id ? 'Copiado!' : 'Copiar'}
                      </button>
                    </div>
                  </div>
                );
              })
            )}
            </div>
          </div>
        </div>
      </div>

      {/* Collaborators Directory Header + Filter */}
      <div className="space-y-2.5">
        <div className="bg-white border border-[#E6EEF5] rounded-2xl p-3.5 sm:p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-[0_2px_12px_-4px_rgba(15,36,56,0.03)]">
          <div className="flex flex-wrap items-center gap-1 p-1.5 bg-[#F4F8FB] border border-[#E6EEF5] rounded-xl w-full md:w-auto">
            {(
              [
                { id: 'all', label: `Todos (${members.length})` },
                { id: 'active', label: 'Ativos' },
                { id: 'away', label: 'Afastados' },
                { id: 'terminated', label: 'Acesso encerrado' },
              ] as { id: 'all' | MemberStatus; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`flex-1 sm:flex-initial min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap text-center ${
                  statusFilter === tab.id
                    ? 'bg-[#EAF4FA] text-[#066294] font-semibold'
                    : 'text-slate-600 hover:text-[#0F2438]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filtrar colaborador..."
              className="w-full h-10 pl-9 pr-3 text-xs bg-[#F4F8FB] border border-[#E6EEF5] rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#066294]"
            />
          </div>
        </div>

        {/* Mobile Stacked Expandable Cards */}
        <div className="block md:hidden space-y-2.5">
          {filteredMembers.length === 0 ? (
            <div className="bg-white border border-[#E6EEF5] rounded-2xl py-10 px-4 text-center text-xs text-slate-500">
              Nenhum colaborador encontrado neste filtro.
            </div>
          ) : (
            filteredMembers.map((member) => {
              const waUrl = buildWhatsAppUrl(
                member.phone,
                `Olá ${member.name}, aqui é o Responsável da ${org.name}.`
              );
              const isSelfOwner = member.linkedUid === org.ownerId;
              const isExpanded = Boolean(expandedMemberIds[member.id]);
              return (
                <div
                  key={member.id}
                  className="bg-white border border-[#E6EEF5] rounded-2xl overflow-hidden shadow-[0_2px_10px_-4px_rgba(15,36,56,0.04)]"
                >
                  <button
                    type="button"
                    onClick={() => toggleMemberExpanded(member.id)}
                    className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#0F2438] truncate">{member.name}</p>
                      <p className="text-xs text-slate-500 mt-0.5 truncate">
                        {member.sector} ·{' '}
                        {member.role === 'manager' ? 'Responsável' : 'Colaborador'} ·{' '}
                        {getMemberStatusLabelPt(member.status)}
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
                        <span className="text-[11px] text-slate-400 font-mono tabular-nums">
                          Desde {formatDateTimeBr(member.createdAt)}
                        </span>
                        <MemberStatusLabel status={member.status} />
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-[#EEF4F8]">
                        <div className="text-xs min-w-0">
                          {waUrl ? (
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 text-emerald-700 hover:text-emerald-800 font-medium"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span className="font-mono tabular-nums">{member.phone}</span>
                            </a>
                          ) : (
                            <span className="text-slate-400">{member.email || 'Sem contato'}</span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => openEditModal(member)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-[#066294] bg-[#EAF4FA] hover:bg-[#DCEEF8] rounded-xl transition-colors"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            Editar
                          </button>

                          {member.status === 'terminated' && !isSelfOwner && (
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteError(null);
                                setRemovingMember(member);
                              }}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-xl transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Remover
                            </button>
                          )}

                          <select
                            disabled={isSelfOwner}
                            value={member.status}
                            onChange={(e) =>
                              void handleStatusChange(member.id, e.target.value as MemberStatus)
                            }
                            className="px-2.5 py-1.5 text-xs bg-white border border-[#D8E5F0] rounded-xl disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-[#066294]"
                          >
                            <option value="active">Ativo</option>
                            <option value="away">Afastado</option>
                            <option value="terminated">Encerrado</option>
                          </select>
                        </div>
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
                <th className="py-3 px-4 font-medium">Colaborador</th>
                <th className="py-3 px-4 font-medium">Posto / Perfil</th>
                <th className="py-3 px-4 font-medium">Contato</th>
                <th className="py-3 px-4 font-medium">Situação</th>
                <th className="py-3 px-4 font-medium text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F6FA]">
              {filteredMembers.map((member) => {
                const waUrl = buildWhatsAppUrl(
                  member.phone,
                  `Olá ${member.name}, aqui é o Responsável da ${org.name}.`
                );
                const isSelfOwner = member.linkedUid === org.ownerId;
                return (
                  <tr key={member.id} className="hover:bg-[#F4F8FB]/70">
                    <td className="py-3 px-4">
                      <p className="font-semibold text-[#0F2438]">{member.name}</p>
                      <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                        Desde {formatDateTimeBr(member.createdAt)}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-slate-700">
                      <p>{member.sector}</p>
                      <p className="text-[11px] text-slate-500">
                        {member.role === 'manager' ? 'Responsável' : 'Colaborador'}
                      </p>
                    </td>
                    <td className="py-3 px-4">
                      {waUrl ? (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-emerald-700 hover:text-emerald-800 font-medium"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span className="font-mono tabular-nums">{member.phone}</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      ) : (
                        <span className="text-slate-400">{member.email || 'Sem telefone'}</span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <MemberStatusLabel status={member.status} />
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => openEditModal(member)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-[#066294] bg-[#EAF4FA] hover:bg-[#DCEEF8] rounded-xl transition-colors"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          Editar
                        </button>

                        {member.status === 'terminated' && !isSelfOwner && (
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteError(null);
                              setRemovingMember(member);
                            }}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-xl transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Remover
                          </button>
                        )}

                        <select
                          disabled={isSelfOwner}
                          value={member.status}
                          onChange={(e) =>
                            void handleStatusChange(member.id, e.target.value as MemberStatus)
                          }
                          className="px-2.5 py-1.5 text-xs bg-white border border-[#D8E5F0] rounded-xl disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-[#066294]"
                        >
                          <option value="active">Ativo</option>
                          <option value="away">Afastado</option>
                          <option value="terminated">Acesso encerrado</option>
                        </select>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          </div>
        </div>
      </div>

      {editingMember && (
        <div
          className="fixed inset-0 z-50 bg-[#0F2438]/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-member-title"
        >
          <form
            onSubmit={handleSaveMemberEdit}
            className="bg-white border border-[#E6EEF5] rounded-2xl max-w-lg w-full p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#EEF4F8] pb-3">
              <div>
                <h3 id="edit-member-title" className="text-sm font-bold text-[#0F2438]">
                  Editar colaborador
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Atualize os dados cadastrais, posto ou perfil de acesso.
                </p>
              </div>
              <button
                type="button"
                aria-label="Fechar"
                disabled={savingEdit}
                onClick={() => setEditingMember(null)}
                className="p-1 text-slate-400 hover:text-[#0F2438]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {editError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">
                {editError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nome completo *
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={100}
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-[#D8E5F0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#066294]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Posto *</label>
                <select
                  required
                  value={editSector}
                  onChange={(e) => setEditSector(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-[#D8E5F0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#066294]"
                >
                  {availableSectors.map((sec) => (
                    <option key={sec} value={sec}>
                      {sec}
                    </option>
                  ))}
                  {editSector && !availableSectors.includes(editSector) && (
                    <option value={editSector}>{editSector}</option>
                  )}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  WhatsApp / Celular
                </label>
                <input
                  type="tel"
                  maxLength={32}
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  placeholder="(11) 99999-9999"
                  className="w-full px-3 py-2 text-xs font-mono border border-[#D8E5F0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#066294]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">E-mail</label>
                <input
                  type="email"
                  maxLength={160}
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                  placeholder="colaborador@empresa.com"
                  className="w-full px-3 py-2 text-xs border border-[#D8E5F0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#066294]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Perfil</label>
                <select
                  disabled={editingMember.linkedUid === org.ownerId}
                  value={editRole}
                  onChange={(e) => setEditRole(e.target.value as UserRole)}
                  className="w-full px-3 py-2 text-xs bg-white border border-[#D8E5F0] rounded-xl disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-[#066294]"
                >
                  <option value="worker">Colaborador</option>
                  <option value="manager">Responsável</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">Situação</label>
                <select
                  disabled={editingMember.linkedUid === org.ownerId}
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as MemberStatus)}
                  className="w-full px-3 py-2 text-xs bg-white border border-[#D8E5F0] rounded-xl disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-[#066294]"
                >
                  <option value="active">Ativo</option>
                  <option value="away">Afastado</option>
                  <option value="terminated">Acesso encerrado</option>
                </select>
                {editingMember.linkedUid === org.ownerId && (
                  <p className="text-[11px] text-slate-500 mt-1">
                    O responsável principal da organização mantém o perfil e acesso ativos.
                  </p>
                )}
              </div>
            </div>

            <div className="pt-3 border-t border-[#EEF4F8] flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={savingEdit}
                onClick={() => setEditingMember(null)}
                className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-[#0F2438] rounded-xl"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#066294] hover:bg-[#05527C] disabled:opacity-60 rounded-xl transition-colors"
              >
                {savingEdit ? 'Salvando...' : 'Salvar alterações'}
              </button>
            </div>
          </form>
        </div>
      )}

      {renamingTarget && (
        <div
          className="fixed inset-0 z-50 bg-[#0F2438]/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="rename-sector-title"
        >
          <form
            onSubmit={handleConfirmRenameSector}
            className="bg-white border border-[#E6EEF5] rounded-2xl max-w-md w-full p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#EEF4F8] pb-3">
              <div>
                <h3 id="rename-sector-title" className="text-sm font-bold text-[#0F2438]">
                  {renamingTarget.isMainSector ? 'Editar nome do setor' : 'Editar nome do posto'}
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  O novo nome será atualizado automaticamente para os colaboradores e links vinculados.
                </p>
              </div>
              <button
                type="button"
                aria-label="Fechar"
                disabled={savingRename}
                onClick={() => setRenamingTarget(null)}
                className="p-1 text-slate-400 hover:text-[#0F2438]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {renameError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">
                {renameError}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {renamingTarget.isMainSector ? 'Nome do setor *' : 'Nome do posto *'}
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={80}
                value={renameInput}
                onChange={(e) => setRenameInput(e.target.value)}
                placeholder="Digite o novo nome"
                className="w-full px-3 py-2 text-xs border border-[#D8E5F0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#066294]"
              />
            </div>

            <div className="pt-2 border-t border-[#EEF4F8] flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={savingRename}
                onClick={() => setRenamingTarget(null)}
                className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-[#0F2438] rounded-xl"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingRename || renameInput.trim().length < 2}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#066294] hover:bg-[#05527C] disabled:opacity-60 rounded-xl transition-colors"
              >
                {savingRename ? 'Salvando...' : 'Salvar nome'}
              </button>
            </div>
          </form>
        </div>
      )}

      {removingMember && (
        <div
          className="fixed inset-0 z-50 bg-[#0F2438]/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="remove-member-title"
        >
          <div className="bg-white border border-[#E6EEF5] rounded-2xl max-w-md w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#EEF4F8] pb-3">
              <div>
                <h3 id="remove-member-title" className="text-sm font-bold text-[#0F2438]">
                  Remover colaborador da lista
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Esta ação remove o cadastro da aba Colaboradores.
                </p>
              </div>
              <button
                type="button"
                aria-label="Fechar"
                disabled={deletingMember}
                onClick={() => setRemovingMember(null)}
                className="p-1 text-slate-400 hover:text-[#0F2438]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {deleteError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">
                {deleteError}
              </div>
            )}

            <p className="text-xs text-slate-600 leading-relaxed">
              Deseja remover <strong className="text-[#0F2438]">{removingMember.name}</strong> da lista de colaboradores? Os registros antigos de entregas já feitas continuam salvos em <strong>Histórico Geral</strong>.
            </p>

            <div className="pt-2 border-t border-[#EEF4F8] flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={deletingMember}
                onClick={() => setRemovingMember(null)}
                className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-[#0F2438] rounded-xl"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deletingMember}
                onClick={() => void handleConfirmDeleteMember()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-60 rounded-xl transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {deletingMember ? 'Removendo...' : 'Remover'}
              </button>
            </div>
          </div>
        </div>
      )}

      {removingCurrentOrg && (
        <div
          className="fixed inset-0 z-50 bg-[#0F2438]/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="remove-org-title"
        >
          <div className="bg-white border border-[#E6EEF5] rounded-2xl max-w-md w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#EEF4F8] pb-3">
              <div>
                <h3 id="remove-org-title" className="text-sm font-bold text-[#0F2438]">
                  Remover setor
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Esta ação exclui o setor da sua lista de acessos.
                </p>
              </div>
              <button
                type="button"
                aria-label="Fechar"
                disabled={deletingCurrentOrg}
                onClick={() => setRemovingCurrentOrg(false)}
                className="p-1 text-slate-400 hover:text-[#0F2438]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {deleteCurrentOrgError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">
                {deleteCurrentOrgError}
              </div>
            )}

            <p className="text-xs text-slate-600 leading-relaxed">
              Deseja remover <strong className="text-[#0F2438]">{org.name}</strong>? Se você tiver outros setores cadastrados, o sistema abrirá o próximo automaticamente.
            </p>

            <div className="pt-2 border-t border-[#EEF4F8] flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={deletingCurrentOrg}
                onClick={() => setRemovingCurrentOrg(false)}
                className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-[#0F2438] rounded-xl"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deletingCurrentOrg}
                onClick={() => void handleConfirmDeleteCurrentOrg()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-60 rounded-xl transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {deletingCurrentOrg ? 'Removendo...' : 'Confirmar remoção'}
              </button>
            </div>
          </div>
        </div>
      )}

      {activeInvite && (
        <InviteQrModal
          invite={activeInvite}
          org={org}
          inviteUrl={getInviteUrl(activeInvite.id)}
          onClose={() => setActiveInvite(null)}
        />
      )}
    </div>
  );
}
