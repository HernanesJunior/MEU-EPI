import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { AlertTriangle, LogOut, RefreshCw } from 'lucide-react';
import { auth } from './lib/firebase';
import {
  ensureBaseUserProfile,
  getOrganization,
  getOwnedOrganizations,
  getUserProfile,
  leaveCurrentOrganization,
  switchOrganization,
} from './services/epiService';
import { AuthView } from './components/AuthView';
import { OnboardingView } from './components/OnboardingView';
import { WorkspaceLayout } from './components/WorkspaceLayout';
import { OfflineIndicator } from './components/OfflineIndicator';
import type { Organization, UserProfile } from './types/epi';

function readInviteFromUrl(): string | null {
  const params = new URLSearchParams(window.location.search);
  const invite = params.get('invite');
  return invite ? invite.trim() : null;
}

function parseWorkspaceError(err: unknown): string {
  const raw = err instanceof Error ? err.message : 'Não foi possível carregar seu acesso.';
  try {
    const parsed = JSON.parse(raw) as { error?: string };
    if (parsed.error) {
      if (parsed.error.includes('Quota exceeded')) {
        return 'Limite diário de leitura do banco de dados atingido. Tente novamente mais tarde.';
      }
      if (parsed.error.includes('offline') || parsed.error.includes('NOT_FOUND')) {
        return 'Não foi possível conectar ao banco de dados. Verifique sua conexão e tente novamente.';
      }
      return parsed.error;
    }
  } catch {
    // keep raw message
  }
  return raw;
}

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [org, setOrg] = useState<Organization | null>(null);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);
  const [pendingInviteId, setPendingInviteId] = useState<string | null>(readInviteFromUrl);
  const [creatingNewSector, setCreatingNewSector] = useState(false);

  const loadUserWorkspace = useCallback(async (currentUser: User) => {
    setLoadingWorkspace(true);
    setWorkspaceError(null);
    try {
      let userProfile =
        (await getUserProfile(currentUser.uid)) ??
        (await ensureBaseUserProfile(currentUser));

      let fetchedOrg: Organization | null = null;
      if (userProfile.organizationId) {
        try {
          fetchedOrg = await getOrganization(userProfile.organizationId);
        } catch (orgErr) {
          const msg = orgErr instanceof Error ? orgErr.message : '';
          if (
            msg.includes('Missing or insufficient permissions') ||
            msg.includes('PERMISSION_DENIED')
          ) {
            await leaveCurrentOrganization(currentUser);
            userProfile = (await getUserProfile(currentUser.uid)) ?? {
              ...userProfile,
              organizationId: '',
            };
            fetchedOrg = null;
          } else {
            throw orgErr;
          }
        }
      }

      if (!fetchedOrg && !readInviteFromUrl()) {
        const owned = await getOwnedOrganizations(currentUser.uid);
        if (owned.length > 0) {
          await switchOrganization(currentUser, owned[0]);
          userProfile = (await getUserProfile(currentUser.uid)) ?? userProfile;
          fetchedOrg = owned[0];
        }
      }

      setProfile(userProfile);
      setOrg(fetchedOrg);
    } catch (err) {
      setWorkspaceError(parseWorkspaceError(err));
    } finally {
      setLoadingWorkspace(false);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
      if (currentUser) {
        setCreatingNewSector(false);
        void loadUserWorkspace(currentUser);
      } else {
        setProfile(null);
        setOrg(null);
        setWorkspaceError(null);
        setCreatingNewSector(false);
      }
    });
    return () => unsub();
  }, [loadUserWorkspace]);

  function clearInviteParam() {
    setPendingInviteId(null);
    const url = new URL(window.location.href);
    url.searchParams.delete('invite');
    window.history.replaceState({}, '', url.pathname + url.search);
  }

  if (!authReady || (user && loadingWorkspace && !profile)) {
    return (
      <div className="min-h-screen bg-[#F4F8FB] flex items-center justify-center p-6">
        <div className="bg-white border border-[#E6EEF5] rounded-2xl p-6 w-full max-w-sm space-y-3">
          <div className="h-4 w-32 bg-[#EAF4FA] rounded animate-pulse" />
          <div className="h-3 w-full bg-[#F4F8FB] rounded animate-pulse" />
          <div className="h-3 w-2/3 bg-[#F4F8FB] rounded animate-pulse" />
        </div>
        <OfflineIndicator />
      </div>
    );
  }

  if (user && workspaceError && !profile) {
    return (
      <div className="min-h-screen bg-[#F4F8FB] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-[#E6EEF5] rounded-2xl p-6 space-y-4 shadow-[0_2px_12px_-4px_rgba(15,36,56,0.04)]">
          <div className="flex items-center gap-3 text-[#EC734E]">
            <AlertTriangle className="w-6 h-6 shrink-0" />
            <h2 className="text-base font-semibold text-[#0F2438]">
              Não foi possível abrir o painel
            </h2>
          </div>
          <p className="text-sm text-slate-600 leading-relaxed">{workspaceError}</p>
          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => void loadUserWorkspace(user)}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#066294] hover:bg-[#05527C] rounded-xl transition-colors whitespace-nowrap"
            >
              <RefreshCw className="w-4 h-4" />
              Tentar novamente
            </button>
            <button
              type="button"
              onClick={() => void signOut(auth)}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-[#F4F8FB] border border-[#E6EEF5] hover:bg-[#EAF4FA] rounded-xl transition-colors whitespace-nowrap"
            >
              <LogOut className="w-4 h-4" />
              Sair da conta
            </button>
          </div>
        </div>
        <OfflineIndicator />
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <AuthView pendingInviteId={pendingInviteId} />
        <OfflineIndicator />
      </>
    );
  }

  if (pendingInviteId || creatingNewSector || !profile?.organizationId || !org) {
    return (
      <>
        <OnboardingView
          user={user}
          pendingInviteId={pendingInviteId}
          onClearInvite={clearInviteParam}
          onBackToWorkspace={
            profile?.organizationId && org && !pendingInviteId
              ? () => setCreatingNewSector(false)
              : undefined
          }
          onWorkspaceReady={() => {
            setCreatingNewSector(false);
            void loadUserWorkspace(user);
          }}
        />
        <OfflineIndicator />
      </>
    );
  }

  return (
    <>
      <WorkspaceLayout
        user={user}
        profile={profile}
        org={org}
        onOpenNewSector={() => setCreatingNewSector(true)}
        onProfileReload={async () => {
          await loadUserWorkspace(user);
        }}
      />
      <OfflineIndicator />
    </>
  );
}
