import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { STARTER_EPI_CATALOG } from '../lib/starterCatalog';
import { BLUEPRINT_LIMITS, clampString, generateSafeId, isValidBlueprintId } from '../lib/validation';
import type {
  AppMode,
  CatalogItem,
  EpiRequest,
  InviteToken,
  MemberStatus,
  Organization,
  OrganizationMember,
  RequestLineItem,
  UserProfile,
  UserRole,
} from '../types/epi';

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? (snap.data() as UserProfile) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function getOrganization(orgId: string): Promise<Organization | null> {
  const path = `organizations/${orgId}`;
  try {
    const snap = await getDoc(doc(db, 'organizations', orgId));
    return snap.exists() ? ({ ...(snap.data() as Organization), id: snap.id }) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function ensureBaseUserProfile(
  user: User,
  overrides?: { name?: string; phone?: string }
): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  const existing = await getUserProfile(user.uid);
  if (existing) {
    return existing;
  }

  const displayName = clampString(
    overrides?.name || user.displayName || user.email?.split('@')[0] || 'Usuário MEU EPI',
    BLUEPRINT_LIMITS.NAME_MAX
  );
  const safeName = displayName.length >= 2 ? displayName : 'Colaborador';

  const profilePayload = {
    uid: user.uid,
    name: safeName,
    email: clampString(user.email, BLUEPRINT_LIMITS.EMAIL_MAX),
    phone: clampString(overrides?.phone || user.phoneNumber, BLUEPRINT_LIMITS.PHONE_MAX),
    organizationId: '',
    role: 'worker' as UserRole,
    status: 'active' as MemberStatus,
    sector: '',
    mode: 'client' as AppMode,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', user.uid), profilePayload);
    const created = await getDoc(doc(db, 'users', user.uid));
    return created.data() as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

function normalizeSectorList(values: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of values) {
    const clean = clampString(raw, BLUEPRINT_LIMITS.SECTOR_MAX);
    if (clean.length < 1) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(clean);
    if (result.length >= BLUEPRINT_LIMITS.SECTORS_MAX) break;
  }
  return result;
}

export async function createClientOrganization(params: {
  user: User;
  companyName: string;
  sector: string;
  sectors?: string[];
  managerName: string;
  phone: string;
  seedStarterCatalog: boolean;
}): Promise<string> {
  const orgId = generateSafeId('org');
  const orgPath = `organizations/${orgId}`;
  const now = serverTimestamp();

  const cleanCompany = clampString(params.companyName, BLUEPRINT_LIMITS.ORG_NAME_MAX);
  const cleanSector = clampString(params.sector, BLUEPRINT_LIMITS.SECTOR_MAX);
  const cleanSectors = normalizeSectorList([cleanSector, ...(params.sectors ?? [])]);
  const cleanManager = clampString(params.managerName, BLUEPRINT_LIMITS.NAME_MAX);
  const cleanPhone = clampString(params.phone, BLUEPRINT_LIMITS.PHONE_MAX);

  try {
    await setDoc(doc(db, 'organizations', orgId), {
      id: orgId,
      name: cleanCompany,
      sector: cleanSector,
      sectors: cleanSectors.length > 0 ? cleanSectors : [cleanSector],
      ownerId: params.user.uid,
      mode: 'client',
      createdAt: now,
      updatedAt: now,
    });

    const batch = writeBatch(db);
    batch.set(doc(db, 'organizations', orgId, 'members', params.user.uid), {
      id: params.user.uid,
      organizationId: orgId,
      orgOwnerId: params.user.uid,
      linkedUid: params.user.uid,
      name: cleanManager,
      email: clampString(params.user.email, BLUEPRINT_LIMITS.EMAIL_MAX),
      phone: cleanPhone,
      sector: cleanSector,
      role: 'manager',
      status: 'active',
      mode: 'client',
      createdAt: now,
      updatedAt: now,
    });

    const userRef = doc(db, 'users', params.user.uid);
    const userSnap = await getDoc(userRef);

    if (userSnap.exists()) {
      batch.update(userRef, {
        name: cleanManager,
        phone: cleanPhone,
        organizationId: orgId,
        role: 'manager',
        status: 'active',
        sector: cleanSector,
        mode: 'client',
        updatedAt: now,
      });
    } else {
      batch.set(userRef, {
        uid: params.user.uid,
        name: cleanManager,
        email: clampString(params.user.email, BLUEPRINT_LIMITS.EMAIL_MAX),
        phone: cleanPhone,
        organizationId: orgId,
        role: 'manager',
        status: 'active',
        sector: cleanSector,
        mode: 'client',
        createdAt: now,
        updatedAt: now,
      });
    }

    if (params.seedStarterCatalog) {
      for (const seed of STARTER_EPI_CATALOG) {
        const epiId = generateSafeId(seed.id);
        batch.set(doc(db, 'organizations', orgId, 'catalog', epiId), {
          id: epiId,
          organizationId: orgId,
          orgOwnerId: params.user.uid,
          name: clampString(seed.name, BLUEPRINT_LIMITS.NAME_MAX),
          category: clampString(seed.category, BLUEPRINT_LIMITS.CATEGORY_MAX),
          ca: clampString(seed.ca, BLUEPRINT_LIMITS.CA_MAX),
          sizes: seed.sizes.slice(0, BLUEPRINT_LIMITS.SIZES_MAX),
          maxQuantity: seed.maxQuantity,
          recommendedForPowderCoating: seed.recommendedForPowderCoating,
          description: clampString(seed.description, BLUEPRINT_LIMITS.DESCRIPTION_MAX),
          imageUrl: clampString(seed.imageUrl, BLUEPRINT_LIMITS.IMAGE_URL_MAX),
          active: true,
          mode: 'client',
          createdAt: now,
          updatedAt: now,
        });
      }
    }

    await batch.commit();
    return orgId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, orgPath);
  }
}

export async function getOwnedOrganizations(uid: string): Promise<Organization[]> {
  const path = 'organizations';
  try {
    const q = query(collection(db, 'organizations'), where('ownerId', '==', uid));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ ...(d.data() as Organization), id: d.id }))
      .sort((a, b) => {
        const ta = a.updatedAt?.toMillis?.() ?? a.createdAt?.toMillis?.() ?? 0;
        const tb = b.updatedAt?.toMillis?.() ?? b.createdAt?.toMillis?.() ?? 0;
        return tb - ta;
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function switchOrganization(user: User, org: Organization): Promise<void> {
  const path = `users/${user.uid}`;
  try {
    await updateDoc(doc(db, 'users', user.uid), {
      organizationId: org.id,
      role: 'manager',
      status: 'active',
      sector: clampString(org.sector, BLUEPRINT_LIMITS.SECTOR_MAX),
      mode: 'client',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function leaveCurrentOrganization(user: User): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', user.uid), {
      organizationId: '',
      mode: 'client',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${user.uid}`);
  }
}

export async function deleteOwnedOrganization(params: {
  user: User;
  targetOrg: Organization;
  isCurrentOrg: boolean;
  fallbackOrgs: Organization[];
}): Promise<void> {
  const orgPath = `organizations/${params.targetOrg.id}`;
  const isDemoOrg = (params.targetOrg.mode as string) === 'demo';
  if (params.targetOrg.ownerId === params.user.uid) {
    try {
      await deleteDoc(doc(db, 'organizations', params.targetOrg.id));
    } catch (error) {
      if (!isDemoOrg) {
        handleFirestoreError(error, OperationType.DELETE, orgPath);
      }
    }
  } else if (!isDemoOrg) {
    throw new Error('Sem permissão para remover este setor.');
  }

  try {
    const invSnap = await getDocs(
      query(
        collection(db, 'invites'),
        where('organizationId', '==', params.targetOrg.id),
        where('orgOwnerId', '==', params.user.uid)
      )
    );
    for (const invDoc of invSnap.docs) {
      await deleteDoc(doc(db, 'invites', invDoc.id));
    }
  } catch {
    // Ignore invite cleanup errors
  }

  if (params.isCurrentOrg) {
    const nextOrg = params.fallbackOrgs.find((o) => o.id !== params.targetOrg.id);
    if (nextOrg) {
      await switchOrganization(params.user, nextOrg);
    } else {
      await leaveCurrentOrganization(params.user);
    }
  }
}

export async function addOrganizationSector(org: Organization, sectorName: string): Promise<string[]> {
  const cleanNew = clampString(sectorName, BLUEPRINT_LIMITS.SECTOR_MAX);
  if (cleanNew.length < 2) {
    throw new Error('Informe um nome de posto com pelo menos 2 caracteres.');
  }
  const current = org.sectors && org.sectors.length > 0 ? org.sectors : [org.sector];
  const nextSectors = normalizeSectorList([...current, cleanNew]);
  const path = `organizations/${org.id}`;
  try {
    await updateDoc(doc(db, 'organizations', org.id), {
      sectors: nextSectors,
      updatedAt: serverTimestamp(),
    });
    return nextSectors;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function renameOrganizationSector(params: {
  org: Organization;
  oldName: string;
  newName: string;
  isMainSector?: boolean;
  members: OrganizationMember[];
  invites: InviteToken[];
}): Promise<string> {
  const cleanNew = clampString(params.newName, BLUEPRINT_LIMITS.SECTOR_MAX);
  if (cleanNew.length < 2) {
    throw new Error('O nome do setor precisa ter pelo menos 2 caracteres.');
  }
  const oldClean = params.oldName.trim();
  const oldLower = oldClean.toLowerCase();
  const shouldUpdateMain =
    Boolean(params.isMainSector) ||
    params.org.sector.trim().toLowerCase() === oldLower ||
    params.org.name.trim().toLowerCase() === oldLower;

  const oldNamesLower = new Set<string>([oldLower]);
  if (shouldUpdateMain) {
    if (params.org.sector.trim()) {
      oldNamesLower.add(params.org.sector.trim().toLowerCase());
    }
    if (params.org.name.trim()) {
      oldNamesLower.add(params.org.name.trim().toLowerCase());
    }
  }

  const currentSectors =
    params.org.sectors && params.org.sectors.length > 0 ? params.org.sectors : [params.org.sector];

  const replacedSectors = currentSectors.map((sec) =>
    oldNamesLower.has(sec.trim().toLowerCase()) ? cleanNew : sec
  );
  if (!replacedSectors.some((s) => s.trim().toLowerCase() === cleanNew.toLowerCase())) {
    replacedSectors.push(cleanNew);
  }
  const nextSectors = normalizeSectorList(replacedSectors);

  const orgPath = `organizations/${params.org.id}`;
  const orgPayload: Record<string, unknown> = {
    sectors: nextSectors,
    updatedAt: serverTimestamp(),
  };
  if (shouldUpdateMain) {
    orgPayload.name = clampString(cleanNew, BLUEPRINT_LIMITS.ORG_NAME_MAX);
    orgPayload.sector = cleanNew;
  }

  try {
    await updateDoc(doc(db, 'organizations', params.org.id), orgPayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, orgPath);
  }

  for (const member of params.members) {
    if (oldNamesLower.has(member.sector.trim().toLowerCase())) {
      const memberPath = `organizations/${params.org.id}/members/${member.id}`;
      try {
        await updateDoc(doc(db, 'organizations', params.org.id, 'members', member.id), {
          sector: cleanNew,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        if (!msg.includes('NOT_FOUND') && !msg.includes('No document to update')) {
          handleFirestoreError(error, OperationType.UPDATE, memberPath);
        }
      }
    }
  }

  for (const inv of params.invites) {
    const sectorMatch = oldNamesLower.has(inv.sector.trim().toLowerCase());
    if (sectorMatch || shouldUpdateMain) {
      const invUpdates: Record<string, unknown> = {};
      if (sectorMatch) {
        invUpdates.sector = cleanNew;
      }
      if (shouldUpdateMain) {
        invUpdates.organizationName = clampString(cleanNew, BLUEPRINT_LIMITS.ORG_NAME_MAX);
      }
      if (Object.keys(invUpdates).length > 0) {
        const invPath = `invites/${inv.id}`;
        try {
          await updateDoc(doc(db, 'invites', inv.id), invUpdates);
        } catch (error) {
          const msg = error instanceof Error ? error.message : String(error);
          if (!msg.includes('NOT_FOUND') && !msg.includes('No document to update')) {
            handleFirestoreError(error, OperationType.UPDATE, invPath);
          }
        }
      }
    }
  }

  const currentUid = auth.currentUser?.uid;
  if (currentUid && shouldUpdateMain) {
    const userPath = `users/${currentUid}`;
    try {
      const userRef = doc(db, 'users', currentUid);
      const userSnap = await getDoc(userRef);
      if (userSnap.exists()) {
        await updateDoc(userRef, {
          sector: cleanNew,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, userPath);
    }
  }

  return cleanNew;
}

export async function saveOrganizationSpreadsheetLinks(
  orgId: string,
  updates: {
    googleSheetId?: string;
    googleSheetName?: string;
    excelItemId?: string;
    excelFileName?: string;
  }
): Promise<void> {
  const path = `organizations/${orgId}`;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (updates.googleSheetId !== undefined) {
    payload.googleSheetId = clampString(updates.googleSheetId, 200);
  }
  if (updates.googleSheetName !== undefined) {
    payload.googleSheetName = clampString(updates.googleSheetName, 200);
  }
  if (updates.excelItemId !== undefined) {
    payload.excelItemId = clampString(updates.excelItemId, 200);
  }
  if (updates.excelFileName !== undefined) {
    payload.excelFileName = clampString(updates.excelFileName, 200);
  }
  try {
    await updateDoc(doc(db, 'organizations', orgId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function getInviteById(inviteId: string): Promise<InviteToken | null> {
  if (!isValidBlueprintId(inviteId)) return null;
  const path = `invites/${inviteId}`;
  try {
    const snap = await getDoc(doc(db, 'invites', inviteId));
    return snap.exists() ? (snap.data() as InviteToken) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function redeemInviteToken(params: {
  user: User;
  invite: InviteToken;
  name: string;
  phone: string;
}): Promise<void> {
  const { user, invite } = params;
  const now = serverTimestamp();
  const cleanName = clampString(params.name, BLUEPRINT_LIMITS.NAME_MAX);
  const cleanPhone = clampString(params.phone, BLUEPRINT_LIMITS.PHONE_MAX);

  try {
    const batch = writeBatch(db);

    const memberRef = doc(db, 'organizations', invite.organizationId, 'members', user.uid);
    const memberSnap = await getDoc(memberRef);

    if (memberSnap.exists()) {
      const existingMember = memberSnap.data() as OrganizationMember;
      if (existingMember.status === 'terminated') {
        throw new Error('Seu vínculo nesta organização foi encerrado. Procure o Responsável.');
      }
      batch.update(memberRef, {
        inviteId: invite.id,
        name: cleanName,
        email: clampString(user.email, BLUEPRINT_LIMITS.EMAIL_MAX),
        phone: cleanPhone,
        sector: clampString(invite.sector, BLUEPRINT_LIMITS.SECTOR_MAX),
        role: invite.role,
        updatedAt: now,
      });
    } else {
      batch.set(memberRef, {
        id: user.uid,
        organizationId: invite.organizationId,
        orgOwnerId: invite.orgOwnerId,
        linkedUid: user.uid,
        inviteId: invite.id,
        name: cleanName,
        email: clampString(user.email, BLUEPRINT_LIMITS.EMAIL_MAX),
        phone: cleanPhone,
        sector: clampString(invite.sector, BLUEPRINT_LIMITS.SECTOR_MAX),
        role: invite.role,
        status: 'active',
        mode: invite.mode,
        createdAt: now,
        updatedAt: now,
      });
    }

    const userRef = doc(db, 'users', user.uid);
    const userSnap = await getDoc(userRef);

    if (userSnap.exists()) {
      batch.update(userRef, {
        name: cleanName,
        phone: cleanPhone,
        organizationId: invite.organizationId,
        role: invite.role,
        status: 'active',
        sector: clampString(invite.sector, BLUEPRINT_LIMITS.SECTOR_MAX),
        mode: invite.mode,
        updatedAt: now,
      });
    } else {
      batch.set(userRef, {
        uid: user.uid,
        name: cleanName,
        email: clampString(user.email, BLUEPRINT_LIMITS.EMAIL_MAX),
        phone: cleanPhone,
        organizationId: invite.organizationId,
        role: invite.role,
        status: 'active',
        sector: clampString(invite.sector, BLUEPRINT_LIMITS.SECTOR_MAX),
        mode: invite.mode,
        createdAt: now,
        updatedAt: now,
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `organizations/${invite.organizationId}/members/${user.uid}`);
  }
}

export async function createInviteToken(params: {
  org: Organization;
  createdBy: string;
  sector: string;
  role: UserRole;
}): Promise<string> {
  const inviteId = generateSafeId('convite');
  const path = `invites/${inviteId}`;
  try {
    await setDoc(doc(db, 'invites', inviteId), {
      id: inviteId,
      organizationId: params.org.id,
      organizationName: clampString(params.org.name, BLUEPRINT_LIMITS.ORG_NAME_MAX),
      orgOwnerId: params.org.ownerId,
      sector: clampString(params.sector, BLUEPRINT_LIMITS.SECTOR_MAX),
      role: params.role,
      createdBy: params.createdBy,
      used: false,
      mode: params.org.mode,
      createdAt: serverTimestamp(),
    });
    return inviteId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function revokeInviteToken(inviteId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'invites', inviteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `invites/${inviteId}`);
  }
}

export async function replaceInviteToken(params: {
  oldInviteId: string;
  org: Organization;
  createdBy: string;
  sector: string;
  role: UserRole;
}): Promise<string> {
  const newInviteId = generateSafeId('convite');
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'invites', params.oldInviteId));
    batch.set(doc(db, 'invites', newInviteId), {
      id: newInviteId,
      organizationId: params.org.id,
      organizationName: clampString(params.org.name, BLUEPRINT_LIMITS.ORG_NAME_MAX),
      orgOwnerId: params.org.ownerId,
      sector: clampString(params.sector, BLUEPRINT_LIMITS.SECTOR_MAX),
      role: params.role,
      createdBy: params.createdBy,
      used: false,
      mode: params.org.mode,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    return newInviteId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `invites/${newInviteId}`);
  }
}

export async function createDirectMember(params: {
  org: Organization;
  name: string;
  sector: string;
  phone: string;
  email: string;
  role: UserRole;
}): Promise<string> {
  const memberId = generateSafeId('col');
  const path = `organizations/${params.org.id}/members/${memberId}`;
  const now = serverTimestamp();

  try {
    await setDoc(doc(db, 'organizations', params.org.id, 'members', memberId), {
      id: memberId,
      organizationId: params.org.id,
      orgOwnerId: params.org.ownerId,
      linkedUid: '',
      name: clampString(params.name, BLUEPRINT_LIMITS.NAME_MAX),
      email: clampString(params.email, BLUEPRINT_LIMITS.EMAIL_MAX),
      phone: clampString(params.phone, BLUEPRINT_LIMITS.PHONE_MAX),
      sector: clampString(params.sector, BLUEPRINT_LIMITS.SECTOR_MAX),
      role: params.role,
      status: 'active',
      mode: params.org.mode,
      createdAt: now,
      updatedAt: now,
    });
    return memberId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateMemberStatus(
  orgId: string,
  memberId: string,
  status: MemberStatus
): Promise<void> {
  const path = `organizations/${orgId}/members/${memberId}`;
  try {
    await updateDoc(doc(db, 'organizations', orgId, 'members', memberId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteMember(orgId: string, memberId: string): Promise<void> {
  const path = `organizations/${orgId}/members/${memberId}`;
  try {
    await deleteDoc(doc(db, 'organizations', orgId, 'members', memberId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function updateMemberDetails(params: {
  orgId: string;
  memberId: string;
  linkedUid?: string;
  isOwnerMember?: boolean;
  name: string;
  sector: string;
  phone: string;
  email: string;
  role: UserRole;
  status: MemberStatus;
}): Promise<void> {
  const cleanName = clampString(params.name, BLUEPRINT_LIMITS.NAME_MAX);
  if (cleanName.length < BLUEPRINT_LIMITS.NAME_MIN) {
    throw new Error('O nome do colaborador precisa ter pelo menos 2 caracteres.');
  }
  const cleanSector = clampString(params.sector, BLUEPRINT_LIMITS.SECTOR_MAX);
  if (cleanSector.length < BLUEPRINT_LIMITS.SECTOR_MIN) {
    throw new Error('Selecione um posto válido para o colaborador.');
  }
  const cleanPhone = clampString(params.phone, BLUEPRINT_LIMITS.PHONE_MAX);
  const cleanEmail = clampString(params.email, BLUEPRINT_LIMITS.EMAIL_MAX);
  const safeRole: UserRole = params.isOwnerMember ? 'manager' : params.role;
  const safeStatus: MemberStatus = params.isOwnerMember ? 'active' : params.status;

  const path = `organizations/${params.orgId}/members/${params.memberId}`;
  const now = serverTimestamp();

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'organizations', params.orgId, 'members', params.memberId), {
      name: cleanName,
      sector: cleanSector,
      phone: cleanPhone,
      email: cleanEmail,
      role: safeRole,
      status: safeStatus,
      updatedAt: now,
    });

    const currentUid = auth.currentUser?.uid;
    if (currentUid && (params.linkedUid === currentUid || params.memberId === currentUid)) {
      batch.update(doc(db, 'users', currentUid), {
        name: cleanName,
        sector: cleanSector,
        phone: cleanPhone,
        updatedAt: now,
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateOwnContactPhone(
  orgId: string,
  uid: string,
  phone: string
): Promise<void> {
  const cleanPhone = clampString(phone, BLUEPRINT_LIMITS.PHONE_MAX);
  const now = serverTimestamp();
  const path = `organizations/${orgId}/members/${uid}`;
  try {
    const batch = writeBatch(db);
    const memberRef = doc(db, 'organizations', orgId, 'members', uid);
    const memberSnap = await getDoc(memberRef);
    if (memberSnap.exists()) {
      batch.update(memberRef, {
        phone: cleanPhone,
        updatedAt: now,
      });
    }
    batch.update(doc(db, 'users', uid), {
      phone: cleanPhone,
      updatedAt: now,
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

function clampStockValue(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(BLUEPRINT_LIMITS.STOCK_MAX, Math.max(BLUEPRINT_LIMITS.STOCK_MIN, Math.round(value)));
}

export async function saveCatalogItem(params: {
  org: Organization;
  existingId?: string;
  name: string;
  category: string;
  ca: string;
  sizes: string[];
  maxQuantity: number;
  recommendedForPowderCoating: boolean;
  description: string;
  imageUrl: string;
  stockQuantity?: number;
  minStockAlert?: number;
  active: boolean;
}): Promise<string> {
  const epiId = params.existingId || generateSafeId('epi');
  const path = `organizations/${params.org.id}/catalog/${epiId}`;
  const cleanSizes = params.sizes
    .map((s) => clampString(s, 20))
    .filter(Boolean)
    .slice(0, BLUEPRINT_LIMITS.SIZES_MAX);
  const safeSizes = cleanSizes.length > 0 ? cleanSizes : ['Único'];
  const clampedQty = Math.min(
    BLUEPRINT_LIMITS.MAX_QUANTITY_MAX,
    Math.max(BLUEPRINT_LIMITS.MAX_QUANTITY_MIN, Math.round(params.maxQuantity))
  );
  const hasStock = typeof params.stockQuantity === 'number' && Number.isFinite(params.stockQuantity);
  const hasMinAlert =
    typeof params.minStockAlert === 'number' && Number.isFinite(params.minStockAlert);

  try {
    if (params.existingId) {
      const updatePayload: Record<string, unknown> = {
        name: clampString(params.name, BLUEPRINT_LIMITS.ORG_NAME_MAX),
        category: clampString(params.category, BLUEPRINT_LIMITS.CATEGORY_MAX),
        ca: clampString(params.ca, BLUEPRINT_LIMITS.CA_MAX),
        sizes: safeSizes,
        maxQuantity: clampedQty,
        recommendedForPowderCoating: params.recommendedForPowderCoating,
        description: clampString(params.description, BLUEPRINT_LIMITS.DESCRIPTION_MAX),
        imageUrl: clampString(params.imageUrl, BLUEPRINT_LIMITS.IMAGE_URL_MAX),
        active: params.active,
        updatedAt: serverTimestamp(),
      };
      if (hasStock) {
        updatePayload.stockQuantity = clampStockValue(params.stockQuantity!);
      }
      if (hasMinAlert) {
        updatePayload.minStockAlert = clampStockValue(params.minStockAlert!);
      }
      await updateDoc(doc(db, 'organizations', params.org.id, 'catalog', epiId), updatePayload);
    } else {
      const now = serverTimestamp();
      const createPayload: Record<string, unknown> = {
        id: epiId,
        organizationId: params.org.id,
        orgOwnerId: params.org.ownerId,
        name: clampString(params.name, BLUEPRINT_LIMITS.ORG_NAME_MAX),
        category: clampString(params.category, BLUEPRINT_LIMITS.CATEGORY_MAX),
        ca: clampString(params.ca, BLUEPRINT_LIMITS.CA_MAX),
        sizes: safeSizes,
        maxQuantity: clampedQty,
        recommendedForPowderCoating: params.recommendedForPowderCoating,
        description: clampString(params.description, BLUEPRINT_LIMITS.DESCRIPTION_MAX),
        imageUrl: clampString(params.imageUrl, BLUEPRINT_LIMITS.IMAGE_URL_MAX),
        active: params.active,
        mode: params.org.mode,
        createdAt: now,
        updatedAt: now,
      };
      if (hasStock) {
        createPayload.stockQuantity = clampStockValue(params.stockQuantity!);
      }
      if (hasMinAlert) {
        createPayload.minStockAlert = clampStockValue(params.minStockAlert!);
      }
      await setDoc(doc(db, 'organizations', params.org.id, 'catalog', epiId), createPayload);
    }
    return epiId;
  } catch (error) {
    handleFirestoreError(error, params.existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function updateCatalogStock(params: {
  orgId: string;
  epiId: string;
  stockQuantity: number;
  minStockAlert: number;
}): Promise<void> {
  const path = `organizations/${params.orgId}/catalog/${params.epiId}`;
  try {
    await updateDoc(doc(db, 'organizations', params.orgId, 'catalog', params.epiId), {
      stockQuantity: clampStockValue(params.stockQuantity),
      minStockAlert: clampStockValue(params.minStockAlert),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adjustCatalogStock(params: {
  orgId: string;
  epiId: string;
  currentStock: number;
  delta: number;
  minStockAlert?: number;
}): Promise<number> {
  const path = `organizations/${params.orgId}/catalog/${params.epiId}`;
  const nextStock = clampStockValue((params.currentStock || 0) + params.delta);
  const payload: Record<string, unknown> = {
    stockQuantity: nextStock,
    updatedAt: serverTimestamp(),
  };
  if (typeof params.minStockAlert === 'number' && Number.isFinite(params.minStockAlert)) {
    payload.minStockAlert = clampStockValue(params.minStockAlert);
  }
  try {
    await updateDoc(doc(db, 'organizations', params.orgId, 'catalog', params.epiId), payload);
    return nextStock;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCatalogItem(orgId: string, epiId: string): Promise<void> {
  const path = `organizations/${orgId}/catalog/${epiId}`;
  try {
    await deleteDoc(doc(db, 'organizations', orgId, 'catalog', epiId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function submitEpiRequest(params: {
  org: Organization;
  requesterId: string;
  requesterName: string;
  requesterPhone?: string;
  sector: string;
  items: RequestLineItem[];
  workerNotes?: string;
}): Promise<string> {
  const requestId = generateSafeId('req');
  const path = `organizations/${params.org.id}/requests/${requestId}`;
  const now = serverTimestamp();

  try {
    await setDoc(doc(db, 'organizations', params.org.id, 'requests', requestId), {
      id: requestId,
      organizationId: params.org.id,
      orgOwnerId: params.org.ownerId,
      requesterId: params.requesterId,
      requesterName: clampString(params.requesterName, BLUEPRINT_LIMITS.NAME_MAX),
      requesterPhone: clampString(params.requesterPhone, BLUEPRINT_LIMITS.PHONE_MAX),
      sector: clampString(params.sector || params.org.sector, BLUEPRINT_LIMITS.SECTOR_MAX),
      items: params.items.slice(0, BLUEPRINT_LIMITS.ITEMS_MAX),
      status: 'pending',
      workerNotes: clampString(params.workerNotes, BLUEPRINT_LIMITS.NOTES_MAX),
      mode: params.org.mode,
      createdAt: now,
      updatedAt: now,
    });
    return requestId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function reviewEpiRequest(params: {
  orgId: string;
  requestId: string;
  reviewerUid: string;
  decision: 'approved' | 'rejected';
  managerNotes: string;
}): Promise<void> {
  const path = `organizations/${params.orgId}/requests/${params.requestId}`;
  const now = serverTimestamp();
  try {
    await updateDoc(doc(db, 'organizations', params.orgId, 'requests', params.requestId), {
      status: params.decision,
      managerNotes: clampString(params.managerNotes, BLUEPRINT_LIMITS.NOTES_MAX),
      reviewedBy: params.reviewerUid,
      reviewedAt: now,
      updatedAt: now,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function confirmRequestDelivery(params: {
  orgId: string;
  requestId: string;
  managerNotes?: string;
}): Promise<void> {
  const path = `organizations/${params.orgId}/requests/${params.requestId}`;
  const reqRef = doc(db, 'organizations', params.orgId, 'requests', params.requestId);
  const now = serverTimestamp();
  try {
    const reqSnap = await getDoc(reqRef);
    if (!reqSnap.exists()) return;
    const reqData = reqSnap.data() as EpiRequest;
    if (reqData.status === 'delivered') return;

    const batch = writeBatch(db);
    const payload: Record<string, unknown> = {
      status: 'delivered',
      deliveredAt: now,
      updatedAt: now,
    };
    if (params.managerNotes !== undefined) {
      payload.managerNotes = clampString(params.managerNotes, BLUEPRINT_LIMITS.NOTES_MAX);
    }
    batch.update(reqRef, payload);

    const qtyByEpi = new Map<string, number>();
    for (const item of reqData.items || []) {
      if (item.epiId && isValidBlueprintId(item.epiId) && item.quantity > 0) {
        qtyByEpi.set(item.epiId, (qtyByEpi.get(item.epiId) ?? 0) + Math.round(item.quantity));
      }
    }

    for (const [epiId, deliveredQty] of qtyByEpi.entries()) {
      const epiRef = doc(db, 'organizations', params.orgId, 'catalog', epiId);
      const epiSnap = await getDoc(epiRef);
      if (epiSnap.exists()) {
        const epiData = epiSnap.data() as CatalogItem;
        if (typeof epiData.stockQuantity === 'number' && Number.isFinite(epiData.stockQuantity)) {
          const nextStock = clampStockValue(epiData.stockQuantity - deliveredQty);
          batch.update(epiRef, {
            stockQuantity: nextStock,
            updatedAt: now,
          });
        }
      }
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateManagerObservation(params: {
  orgId: string;
  requestId: string;
  managerNotes: string;
}): Promise<void> {
  const path = `organizations/${params.orgId}/requests/${params.requestId}`;
  try {
    await updateDoc(doc(db, 'organizations', params.orgId, 'requests', params.requestId), {
      managerNotes: clampString(params.managerNotes, BLUEPRINT_LIMITS.NOTES_MAX),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeOrganization(
  orgId: string,
  onData: (org: Organization) => void
): Unsubscribe {
  const path = `organizations/${orgId}`;
  return onSnapshot(
    doc(db, 'organizations', orgId),
    (snapshot) => {
      if (snapshot.exists()) {
        onData({ ...(snapshot.data() as Organization), id: snapshot.id });
      }
    },
    (error) => handleFirestoreError(error, OperationType.GET, path)
  );
}

export function subscribeCatalog(
  org: Organization,
  onData: (items: CatalogItem[]) => void
): Unsubscribe {
  const path = `organizations/${org.id}/catalog`;
  const q = query(
    collection(db, 'organizations', org.id, 'catalog'),
    where('organizationId', '==', org.id)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs
        .map((d) => d.data() as CatalogItem)
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
      onData(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export function subscribeMembers(
  org: Organization,
  user: User,
  role: UserRole,
  onData: (members: OrganizationMember[]) => void
): Unsubscribe {
  const path = `organizations/${org.id}/members`;
  const baseRef = collection(db, 'organizations', org.id, 'members');
  const q =
    role === 'manager'
      ? query(baseRef, where('orgOwnerId', '==', org.ownerId))
      : query(baseRef, where('linkedUid', '==', user.uid));

  return onSnapshot(
    q,
    (snapshot) => {
      const members = snapshot.docs
        .map((d) => d.data() as OrganizationMember)
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
      onData(members);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export function subscribeManagerContacts(
  org: Organization,
  onData: (managers: OrganizationMember[]) => void
): Unsubscribe {
  const path = `organizations/${org.id}/members/${org.ownerId}`;
  return onSnapshot(
    doc(db, 'organizations', org.id, 'members', org.ownerId),
    (snapshot) => {
      if (snapshot.exists()) {
        onData([snapshot.data() as OrganizationMember]);
      } else {
        onData([]);
      }
    },
    (error) => handleFirestoreError(error, OperationType.GET, path)
  );
}

export function subscribeRequests(
  org: Organization,
  user: User,
  role: UserRole,
  onData: (requests: EpiRequest[]) => void
): Unsubscribe {
  const path = `organizations/${org.id}/requests`;
  const baseRef = collection(db, 'organizations', org.id, 'requests');
  const q =
    role === 'manager'
      ? query(baseRef, where('orgOwnerId', '==', org.ownerId))
      : query(baseRef, where('requesterId', '==', user.uid));

  return onSnapshot(
    q,
    (snapshot) => {
      const requests = snapshot.docs
        .map((d) => d.data() as EpiRequest)
        .sort((a, b) => {
          const ta = a.createdAt?.toMillis?.() ?? 0;
          const tb = b.createdAt?.toMillis?.() ?? 0;
          return tb - ta;
        });
      onData(requests);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export function subscribeOrgInvites(
  org: Organization,
  onData: (invites: InviteToken[]) => void
): Unsubscribe {
  const path = 'invites';
  const q = query(
    collection(db, 'invites'),
    where('organizationId', '==', org.id),
    where('orgOwnerId', '==', org.ownerId)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const invites = snapshot.docs
        .map((d) => d.data() as InviteToken)
        .sort((a, b) => {
          const ta = a.createdAt?.toMillis?.() ?? 0;
          const tb = b.createdAt?.toMillis?.() ?? 0;
          return tb - ta;
        });
      onData(invites);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}


