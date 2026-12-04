import {
  GoogleAuthProvider,
  linkWithPopup,
  onAuthStateChanged,
  reauthenticateWithPopup,
} from 'firebase/auth';
import { auth } from '../lib/firebase';
import type { SpreadsheetPayload } from '../lib/spreadsheetData';

export const GOOGLE_WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/drive.metadata.readonly',
] as const;

export interface GoogleSheetSummary {
  id: string;
  name: string;
  modifiedTime?: string;
  webViewLink?: string;
}

export interface GoogleSyncResult {
  spreadsheetId: string;
  title: string;
  url: string;
}

// Strict in-memory cache (never stored in localStorage or sessionStorage)
let cachedAccessToken: string | null = null;
let cachedGoogleEmail: string | null = null;
let cachedHasDriveScope = false;

onAuthStateChanged(auth, (user) => {
  if (!user) {
    cachedAccessToken = null;
    cachedGoogleEmail = null;
    cachedHasDriveScope = false;
  }
});

function createSheetsProvider(): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  for (const scope of GOOGLE_WORKSPACE_SCOPES) {
    provider.addScope(scope);
  }
  provider.setCustomParameters({
    prompt: 'select_account consent',
    include_granted_scopes: 'true',
  });
  return provider;
}

export function getGoogleWorkspaceToken(): string | null {
  return cachedAccessToken;
}

export function getConnectedGoogleEmail(): string | null {
  return cachedGoogleEmail;
}

export function hasGoogleDriveListScope(): boolean {
  return cachedHasDriveScope;
}

export function clearGoogleWorkspaceToken(): void {
  cachedAccessToken = null;
  cachedGoogleEmail = null;
  cachedHasDriveScope = false;
}

async function inspectTokenScopes(accessToken: string): Promise<{
  checked: boolean;
  hasSheets: boolean;
  hasDrive: boolean;
}> {
  try {
    const res = await fetch(
      `https://www.googleapis.com/oauth2/v3/tokeninfo?access_token=${encodeURIComponent(accessToken)}`
    );
    if (!res.ok) {
      return { checked: false, hasSheets: true, hasDrive: true };
    }
    const data = (await res.json().catch(() => ({}))) as { scope?: string };
    if (typeof data.scope !== 'string') {
      return { checked: false, hasSheets: true, hasDrive: true };
    }
    const scopes = new Set(data.scope.split(/\s+/).filter(Boolean));
    return {
      checked: true,
      hasSheets: scopes.has('https://www.googleapis.com/auth/spreadsheets'),
      hasDrive:
        scopes.has('https://www.googleapis.com/auth/drive.metadata.readonly') ||
        scopes.has('https://www.googleapis.com/auth/drive.readonly') ||
        scopes.has('https://www.googleapis.com/auth/drive'),
    };
  } catch {
    return { checked: false, hasSheets: true, hasDrive: true };
  }
}

export async function connectGoogleWorkspace(): Promise<{
  accessToken: string;
  email: string | null;
  hasDriveScope: boolean;
}> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Faça login no sistema antes de conectar o Google Planilhas.');
  }

  const provider = createSheetsProvider();
  const hasGoogleLinked = currentUser.providerData.some((p) => p.providerId === 'google.com');

  let result;
  try {
    result = hasGoogleLinked
      ? await reauthenticateWithPopup(currentUser, provider)
      : await linkWithPopup(currentUser, provider);
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    if (code === 'auth/credential-already-in-use') {
      throw new Error(
        'Essa conta Google já está vinculada a outro login. Entre usando "Continuar com Google" na tela inicial ou selecione outra conta Google.'
      );
    }
    if (code === 'auth/user-mismatch') {
      throw new Error(
        'Selecione a mesma conta Google vinculada ao seu login atual para autorizar o Google Planilhas.'
      );
    }
    if (code === 'auth/popup-closed-by-user') {
      throw new Error('A janela de autorização do Google foi fechada antes da conclusão.');
    }
    if (code === 'auth/provider-already-linked') {
      result = await reauthenticateWithPopup(currentUser, provider);
    } else {
      throw err;
    }
  }

  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    throw new Error('Não foi possível obter a permissão de acesso ao Google Planilhas.');
  }

  const scopeStatus = await inspectTokenScopes(credential.accessToken);
  if (scopeStatus.checked && !scopeStatus.hasSheets) {
    clearGoogleWorkspaceToken();
    throw new Error(
      'O Google não recebeu permissão para acessar planilhas. Ao clicar em "Sign in with Google", marque todas as caixas de seleção (Planilhas Google e Google Drive — ou "Selecionar tudo") antes de clicar em "Continuar".'
    );
  }

  cachedAccessToken = credential.accessToken;
  cachedGoogleEmail = result.user.email || currentUser.email || null;
  cachedHasDriveScope = scopeStatus.hasDrive;
  return {
    accessToken: cachedAccessToken,
    email: cachedGoogleEmail,
    hasDriveScope: cachedHasDriveScope,
  };
}

async function googleFetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  if (!cachedAccessToken) {
    throw new Error('Conecte sua conta Google novamente para atualizar a planilha.');
  }
  const res = await fetch(url, {
    ...init,
    headers: {
      ...(init?.headers ?? {}),
      Authorization: `Bearer ${cachedAccessToken}`,
    },
  });
  if (res.status === 401) {
    clearGoogleWorkspaceToken();
    throw new Error('Sessão do Google expirada. Conecte sua conta Google novamente.');
  }
  const data = (await res.json().catch(() => ({}))) as T & {
    error?: { message?: string; status?: string };
  };
  if (!res.ok) {
    const rawMsg = data?.error?.message || '';
    if (
      res.status === 403 &&
      (rawMsg.toLowerCase().includes('insufficient authentication scopes') ||
        rawMsg.toLowerCase().includes('insufficient permission'))
    ) {
      throw new Error(
        'Permissão insuficiente na conta Google. Clique em "Desconectar", entre novamente pelo botão do Google e marque todas as caixas de seleção (Planilhas Google e Google Drive) antes de clicar em "Continuar".'
      );
    }
    throw new Error(rawMsg || `Erro na API do Google (${res.status}).`);
  }
  return data;
}

export function parseGoogleSpreadsheetId(rawInput: string): string {
  const trimmed = rawInput.trim();
  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
  if (match?.[1]) {
    return match[1];
  }
  return trimmed;
}

export async function listGoogleSpreadsheets(): Promise<GoogleSheetSummary[]> {
  const queryParams = new URLSearchParams({
    q: "mimeType='application/vnd.google-apps.spreadsheet' and trashed=false",
    fields: 'files(id,name,modifiedTime,webViewLink)',
    orderBy: 'modifiedTime desc',
    pageSize: '25',
  });
  const data = await googleFetchJson<{ files?: GoogleSheetSummary[] }>(
    `https://www.googleapis.com/drive/v3/files?${queryParams.toString()}`
  );
  return data.files ?? [];
}

const TARGET_TAB_NAMES = ['Dashboard', 'Movimentacoes', 'Catalogo_EPIs', 'Colaboradores'] as const;

interface SheetMetadataResponse {
  properties?: { title?: string };
  spreadsheetUrl?: string;
  sheets?: Array<{
    properties?: {
      sheetId?: number;
      title?: string;
    };
  }>;
}

async function writePayloadToGoogleSheet(
  spreadsheetId: string,
  payload: SpreadsheetPayload
): Promise<GoogleSyncResult> {
  // 1. Inspect existing sheet metadata (never hardcode tab presence)
  const meta = await googleFetchJson<SheetMetadataResponse>(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}?fields=properties.title,spreadsheetUrl,sheets.properties(sheetId,title)`
  );

  const existingTabs = new Map<string, number>();
  for (const s of meta.sheets ?? []) {
    if (s.properties?.title !== undefined && s.properties?.sheetId !== undefined) {
      existingTabs.set(s.properties.title, s.properties.sheetId);
    }
  }

  // 2. Create any missing tabs
  const missingTabs = TARGET_TAB_NAMES.filter((name) => !existingTabs.has(name));
  if (missingTabs.length > 0) {
    const added = await googleFetchJson<{
      replies?: Array<{ addSheet?: { properties?: { sheetId?: number; title?: string } } }>;
    }>(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
        spreadsheetId
      )}:batchUpdate`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requests: missingTabs.map((title) => ({
            addSheet: { properties: { title } },
          })),
        }),
      }
    );
    for (const reply of added.replies ?? []) {
      const props = reply.addSheet?.properties;
      if (props?.title && props.sheetId !== undefined) {
        existingTabs.set(props.title, props.sheetId);
      }
    }
  }

  // 3. Clear old values in the 4 tabs
  await googleFetchJson(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values:batchClear`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ranges: TARGET_TAB_NAMES.map((name) => `${name}!A1:Z5000`),
      }),
    }
  );

  // 4. Write values & formulas with USER_ENTERED
  await googleFetchJson(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values:batchUpdate`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: TARGET_TAB_NAMES.map((name) => ({
          range: `${name}!A1`,
          majorDimension: 'ROWS',
          values: payload.sheets[name],
        })),
      }),
    }
  );

  // 5. Apply header formatting on the 4 tabs
  const styleRequests: Record<string, unknown>[] = [];
  for (const tabName of ['Movimentacoes', 'Catalogo_EPIs', 'Colaboradores'] as const) {
    const sheetId = existingTabs.get(tabName);
    if (sheetId === undefined) continue;
    styleRequests.push({
      repeatCell: {
        range: { sheetId, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 0, endColumnIndex: 10 },
        cell: {
          userEnteredFormat: {
            backgroundColor: { red: 0.024, green: 0.384, blue: 0.58 },
            textFormat: { bold: true, foregroundColor: { red: 1, green: 1, blue: 1 } },
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat)',
      },
    });
  }

  const dashSheetId = existingTabs.get('Dashboard');
  if (dashSheetId !== undefined) {
    styleRequests.push({
      repeatCell: {
        range: { sheetId: dashSheetId, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 0, endColumnIndex: 5 },
        cell: {
          userEnteredFormat: {
            textFormat: { bold: true, fontSize: 13, foregroundColor: { red: 0.059, green: 0.141, blue: 0.22 } },
          },
        },
        fields: 'userEnteredFormat(textFormat)',
      },
    });
  }

  if (styleRequests.length > 0) {
    await googleFetchJson(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
        spreadsheetId
      )}:batchUpdate`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requests: styleRequests }),
      }
    );
  }

  return {
    spreadsheetId,
    title: meta.properties?.title || 'Planilha MEU EPI',
    url: meta.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
  };
}

export async function createAndPopulateGoogleSheet(
  title: string,
  payload: SpreadsheetPayload
): Promise<GoogleSyncResult> {
  const created = await googleFetchJson<{
    spreadsheetId: string;
    properties?: { title?: string };
    spreadsheetUrl?: string;
  }>('https://sheets.googleapis.com/v4/spreadsheets', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      properties: {
        title: title.trim() || `MEU EPI — ${payload.sectorName}`,
        locale: 'en_US',
      },
      sheets: TARGET_TAB_NAMES.map((sheetTitle) => ({
        properties: { title: sheetTitle },
      })),
    }),
  });

  return writePayloadToGoogleSheet(created.spreadsheetId, payload);
}

export async function syncGoogleSheet(
  spreadsheetId: string,
  payload: SpreadsheetPayload
): Promise<GoogleSyncResult> {
  const cleanId = parseGoogleSpreadsheetId(spreadsheetId);
  if (!cleanId) {
    throw new Error('Informe o link ou ID válido da planilha Google.');
  }
  return writePayloadToGoogleSheet(cleanId, payload);
}
