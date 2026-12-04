import type { SpreadsheetPayload } from '../lib/spreadsheetData';

export interface MicrosoftConfigInfo {
  configured: boolean;
  tenantId: string;
  callbackUrl: string;
}

export interface MicrosoftAccountInfo {
  displayName: string;
  email: string;
}

export interface MicrosoftWorkbookSummary {
  id: string;
  name: string;
  webUrl?: string;
  lastModifiedDateTime?: string;
}

// Strict in-memory session token cache (never written to localStorage or sessionStorage)
let msSessionToken: string | null = null;
let msAccountCache: MicrosoftAccountInfo | null = null;

export function getMicrosoftSessionToken(): string | null {
  return msSessionToken;
}

export function getMicrosoftCachedAccount(): MicrosoftAccountInfo | null {
  return msAccountCache;
}

export function setMicrosoftSession(token: string, account: MicrosoftAccountInfo): void {
  msSessionToken = token;
  msAccountCache = account;
}

export function clearMicrosoftSession(): void {
  msSessionToken = null;
  msAccountCache = null;
}

async function msApiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const headers: Record<string, string> = {
    ...(init?.headers as Record<string, string> | undefined),
  };
  if (msSessionToken) {
    headers.Authorization = `Bearer ${msSessionToken}`;
  }
  const res = await fetch(url, { ...init, headers });
  if (res.status === 401) {
    clearMicrosoftSession();
  }
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error('Serviço Microsoft Excel indisponível neste modo de hospedagem.');
  }
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Erro ao comunicar com servidor Microsoft (${res.status}).`);
  }
  return data;
}

export async function fetchMicrosoftConfig(): Promise<MicrosoftConfigInfo> {
  return msApiFetch<MicrosoftConfigInfo>('/api/microsoft/config');
}

export async function startMicrosoftOAuthPopup(): Promise<{
  sessionId: string;
  account: MicrosoftAccountInfo;
}> {
  const { url } = await msApiFetch<{ url: string }>('/api/microsoft/auth-url', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  });

  const popup = window.open(url, 'microsoft_oauth_popup', 'width=600,height=700');
  if (!popup) {
    throw new Error(
      'O navegador bloqueou a janela de login da Microsoft. Permita pop-ups para continuar.'
    );
  }

  return new Promise((resolve, reject) => {
    let settled = false;

    const cleanup = () => {
      window.removeEventListener('message', handleMessage);
      window.clearInterval(pollTimer);
      window.clearTimeout(timeoutTimer);
    };

    const handleMessage = (event: MessageEvent) => {
      const origin = event.origin || '';
      if (
        origin !== window.location.origin &&
        !origin.endsWith('.run.app') &&
        !origin.includes('localhost')
      ) {
        return;
      }
      if (event.data?.type === 'MICROSOFT_OAUTH_SUCCESS' && event.data?.sessionId) {
        settled = true;
        cleanup();
        const account: MicrosoftAccountInfo = event.data.account || {
          displayName: 'Conta Microsoft',
          email: '',
        };
        setMicrosoftSession(event.data.sessionId, account);
        resolve({ sessionId: event.data.sessionId, account });
      } else if (event.data?.type === 'MICROSOFT_OAUTH_ERROR') {
        settled = true;
        cleanup();
        reject(new Error(event.data?.error || 'Falha ao conectar conta Microsoft.'));
      }
    };

    window.addEventListener('message', handleMessage);

    const pollTimer = window.setInterval(() => {
      if (popup.closed && !settled) {
        settled = true;
        cleanup();
        reject(new Error('A janela de login da Microsoft foi fechada antes da conclusão.'));
      }
    }, 500);

    const timeoutTimer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        cleanup();
        reject(new Error('Tempo limite excedido ao conectar com a Microsoft.'));
      }
    }, 3 * 60 * 1000);
  });
}

export async function disconnectMicrosoft(): Promise<void> {
  if (msSessionToken) {
    await msApiFetch('/api/microsoft/disconnect', { method: 'POST' }).catch(() => {});
  }
  clearMicrosoftSession();
}

export async function listMicrosoftWorkbooks(): Promise<MicrosoftWorkbookSummary[]> {
  const data = await msApiFetch<{ files?: MicrosoftWorkbookSummary[] }>('/api/microsoft/workbooks');
  return data.files ?? [];
}

export async function createMicrosoftWorkbook(
  title: string,
  payload: SpreadsheetPayload
): Promise<MicrosoftWorkbookSummary> {
  return msApiFetch<MicrosoftWorkbookSummary>('/api/microsoft/workbooks', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title, payload }),
  });
}

export async function syncMicrosoftWorkbook(
  itemId: string,
  payload: SpreadsheetPayload
): Promise<MicrosoftWorkbookSummary> {
  return msApiFetch<MicrosoftWorkbookSummary>('/api/microsoft/sync', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ itemId, payload }),
  });
}
