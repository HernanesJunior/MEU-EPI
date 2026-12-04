import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import { buildExcelBuffer } from './src/lib/excelWorkbook.ts';
import type { SpreadsheetPayload } from './src/lib/spreadsheetData.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MICROSOFT_SCOPES = 'User.Read Files.ReadWrite offline_access';

interface OAuthStateEntry {
  redirectUri: string;
  createdAt: number;
}

interface MicrosoftAccount {
  displayName: string;
  email: string;
}

interface MicrosoftSession {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  account: MicrosoftAccount;
  createdAt: number;
}

const pendingOAuthStates = new Map<string, OAuthStateEntry>();
const msSessions = new Map<string, MicrosoftSession>();

function getMsConfig() {
  const clientId = (process.env.MICROSOFT_CLIENT_ID || '').trim();
  const clientSecret = (process.env.MICROSOFT_CLIENT_SECRET || '').trim();
  const tenantId = (process.env.MICROSOFT_TENANT_ID || 'common').trim() || 'common';
  return {
    clientId,
    clientSecret,
    tenantId,
    configured: Boolean(clientId && clientSecret),
  };
}

function getAppBaseUrl(req?: Request): string {
  const envUrl = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (envUrl && envUrl !== 'MY_APP_URL' && /^https?:\/\//i.test(envUrl)) {
    return envUrl;
  }
  if (req) {
    const rawProto = req.headers['x-forwarded-proto'];
    const proto = (Array.isArray(rawProto) ? rawProto[0] : rawProto)?.split(',')[0]?.trim() || req.protocol || 'http';
    const rawHost = req.headers['x-forwarded-host'];
    const host = (Array.isArray(rawHost) ? rawHost[0] : rawHost)?.split(',')[0]?.trim() || req.get('host');
    if (host) {
      return `${proto}://${host}`;
    }
  }
  return `http://localhost:${PORT}`;
}

function pruneExpiredMaps() {
  const now = Date.now();
  for (const [key, entry] of pendingOAuthStates.entries()) {
    if (now - entry.createdAt > 10 * 60 * 1000) {
      pendingOAuthStates.delete(key);
    }
  }
  for (const [sid, session] of msSessions.entries()) {
    if (now - session.createdAt > 8 * 60 * 60 * 1000) {
      msSessions.delete(sid);
    }
  }
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function columnNumberToLetter(colNum: number): string {
  let num = colNum;
  let letters = '';
  while (num > 0) {
    const mod = (num - 1) % 26;
    letters = String.fromCharCode(65 + mod) + letters;
    num = Math.floor((num - 1) / 26);
  }
  return letters || 'A';
}

function normalizeRectangularMatrix(rows: (string | number)[][]): (string | number)[][] {
  if (!Array.isArray(rows) || rows.length === 0) {
    return [['']];
  }
  const boundedRows = rows.slice(0, 5000);
  const maxCols = Math.min(
    26,
    boundedRows.reduce((max, r) => Math.max(max, Array.isArray(r) ? r.length : 1), 1)
  );
  return boundedRows.map((row) => {
    const safeRow: (string | number)[] = [];
    for (let i = 0; i < maxCols; i++) {
      const val = Array.isArray(row) ? row[i] : undefined;
      safeRow.push(val === undefined || val === null ? '' : val);
    }
    return safeRow;
  });
}

function isValidDriveItemId(id: unknown): id is string {
  return typeof id === 'string' && id.length >= 2 && id.length <= 200 && /^[a-zA-Z0-9_!-]+$/.test(id);
}

function validateSpreadsheetPayload(body: unknown): SpreadsheetPayload {
  if (!body || typeof body !== 'object') {
    throw new Error('Dados da planilha inválidos.');
  }
  const candidate = body as Partial<SpreadsheetPayload>;
  if (!candidate.sheets || typeof candidate.sheets !== 'object') {
    throw new Error('Abas da planilha ausentes.');
  }
  const requiredTabs = ['Dashboard', 'Movimentacoes', 'Catalogo_EPIs', 'Colaboradores'] as const;
  for (const tab of requiredTabs) {
    if (!Array.isArray(candidate.sheets[tab])) {
      throw new Error(`Aba obrigatória ausente: ${tab}`);
    }
  }
  return candidate as SpreadsheetPayload;
}

async function ensureFreshMicrosoftToken(sessionId: string): Promise<MicrosoftSession> {
  const session = msSessions.get(sessionId);
  if (!session) {
    throw new Error('SESSION_NOT_FOUND');
  }
  if (Date.now() < session.expiresAt - 60_000) {
    return session;
  }
  if (!session.refreshToken) {
    msSessions.delete(sessionId);
    throw new Error('SESSION_EXPIRED');
  }

  const { clientId, clientSecret, tenantId, configured } = getMsConfig();
  if (!configured) {
    throw new Error('MICROSOFT_NOT_CONFIGURED');
  }

  const params = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    grant_type: 'refresh_token',
    refresh_token: session.refreshToken,
    scope: MICROSOFT_SCOPES,
  });

  const tokenRes = await fetch(
    `https://login.microsoftonline.com/${encodeURIComponent(tenantId)}/oauth2/v2.0/token`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString(),
    }
  );
  const tokenJson = (await tokenRes.json()) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
  };
  if (!tokenRes.ok || !tokenJson.access_token) {
    msSessions.delete(sessionId);
    throw new Error('SESSION_EXPIRED');
  }

  session.accessToken = tokenJson.access_token;
  if (tokenJson.refresh_token) {
    session.refreshToken = tokenJson.refresh_token;
  }
  session.expiresAt = Date.now() + (tokenJson.expires_in ?? 3600) * 1000;
  return session;
}

async function graphFetch<T>(
  sessionId: string,
  graphPath: string,
  init?: RequestInit
): Promise<T> {
  const session = await ensureFreshMicrosoftToken(sessionId);
  const url = graphPath.startsWith('https://')
    ? graphPath
    : `https://graph.microsoft.com/v1.0${graphPath}`;

  const res = await fetch(url, {
    ...init,
    headers: {
      ...(init?.headers ?? {}),
      Authorization: `Bearer ${session.accessToken}`,
    },
  });

  if (res.status === 204) {
    return {} as T;
  }

  const data = (await res.json().catch(() => ({}))) as T & {
    error?: { message?: string; code?: string };
  };
  if (!res.ok) {
    throw new Error(data?.error?.message || `Erro na API Microsoft Graph (${res.status}).`);
  }
  return data;
}

interface AuthedRequest extends Request {
  msSessionId?: string;
  msSession?: MicrosoftSession;
}

async function requireMsAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization || '';
  const match = authHeader.match(/^Bearer\s+([a-fA-F0-9]{32,128})$/);
  if (!match) {
    res.status(401).json({ error: 'Sessão Microsoft não autenticada.' });
    return;
  }
  const sessionId = match[1];
  try {
    const session = await ensureFreshMicrosoftToken(sessionId);
    req.msSessionId = sessionId;
    req.msSession = session;
    next();
  } catch {
    res.status(401).json({ error: 'Sessão Microsoft expirada. Conecte novamente.' });
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/microsoft/config', (req, res) => {
    const { configured, tenantId } = getMsConfig();
    const baseUrl = getAppBaseUrl(req);
    res.json({
      configured,
      tenantId,
      callbackUrl: `${baseUrl}/auth/microsoft/callback`,
    });
  });

  app.post('/api/microsoft/auth-url', (req, res) => {
    pruneExpiredMaps();
    const { clientId, configured, tenantId } = getMsConfig();
    if (!configured) {
      res.status(400).json({
        error:
          'Credenciais da Microsoft (MICROSOFT_CLIENT_ID e MICROSOFT_CLIENT_SECRET) ainda não configuradas no ambiente.',
      });
      return;
    }

    const baseUrl = getAppBaseUrl(req);
    const redirectUri = `${baseUrl}/auth/microsoft/callback`;
    const state = crypto.randomBytes(24).toString('hex');
    pendingOAuthStates.set(state, {
      redirectUri,
      createdAt: Date.now(),
    });

    const params = new URLSearchParams({
      client_id: clientId,
      response_type: 'code',
      redirect_uri: redirectUri,
      response_mode: 'query',
      scope: MICROSOFT_SCOPES,
      state,
      prompt: 'select_account',
    });

    res.json({
      url: `https://login.microsoftonline.com/${encodeURIComponent(tenantId)}/oauth2/v2.0/authorize?${params.toString()}`,
    });
  });

  const handleOAuthCallback = async (req: Request, res: Response) => {
    const code = typeof req.query.code === 'string' ? req.query.code : '';
    const state = typeof req.query.state === 'string' ? req.query.state : '';
    const errParam =
      typeof req.query.error_description === 'string'
        ? req.query.error_description
        : typeof req.query.error === 'string'
          ? req.query.error
          : '';

    const sendPopupResult = (payload: Record<string, unknown>, message: string) => {
      const jsonPayload = JSON.stringify(payload).replace(/</g, '\\u003c');
      res.status(200).send(`<!DOCTYPE html>
<html lang="pt-BR">
<head><meta charset="utf-8"><title>Conexão Microsoft</title></head>
<body style="font-family:system-ui,sans-serif;padding:24px;color:#0F2438;background:#F4F8FB;">
  <p>${escapeHtml(message)}</p>
  <script>
    if (window.opener) {
      window.opener.postMessage(${jsonPayload}, '*');
      window.close();
    }
  </script>
</body>
</html>`);
    };

    if (errParam) {
      sendPopupResult({ type: 'MICROSOFT_OAUTH_ERROR', error: errParam }, errParam);
      return;
    }

    const storedState = state ? pendingOAuthStates.get(state) : undefined;
    if (!code || !storedState) {
      sendPopupResult(
        { type: 'MICROSOFT_OAUTH_ERROR', error: 'Sessão de autenticação inválida ou expirada.' },
        'Sessão inválida ou expirada. Feche esta janela e tente novamente.'
      );
      return;
    }
    pendingOAuthStates.delete(state);

    const { clientId, clientSecret, tenantId, configured } = getMsConfig();
    if (!configured) {
      sendPopupResult(
        { type: 'MICROSOFT_OAUTH_ERROR', error: 'Credenciais Microsoft ausentes no servidor.' },
        'Credenciais da Microsoft não configuradas.'
      );
      return;
    }

    try {
      const tokenParams = new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        code,
        redirect_uri: storedState.redirectUri,
        grant_type: 'authorization_code',
        scope: MICROSOFT_SCOPES,
      });

      const tokenRes = await fetch(
        `https://login.microsoftonline.com/${encodeURIComponent(tenantId)}/oauth2/v2.0/token`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: tokenParams.toString(),
        }
      );

      const tokenJson = (await tokenRes.json()) as {
        access_token?: string;
        refresh_token?: string;
        expires_in?: number;
        error_description?: string;
      };

      if (!tokenRes.ok || !tokenJson.access_token) {
        sendPopupResult(
          {
            type: 'MICROSOFT_OAUTH_ERROR',
            error: tokenJson.error_description || 'Falha ao validar código da Microsoft.',
          },
          'Falha na autenticação Microsoft.'
        );
        return;
      }

      const meRes = await fetch('https://graph.microsoft.com/v1.0/me?$select=displayName,mail,userPrincipalName', {
        headers: { Authorization: `Bearer ${tokenJson.access_token}` },
      });
      const meJson = (await meRes.json().catch(() => ({}))) as {
        displayName?: string;
        mail?: string;
        userPrincipalName?: string;
      };

      const account: MicrosoftAccount = {
        displayName: meJson.displayName || 'Conta Microsoft',
        email: meJson.mail || meJson.userPrincipalName || '',
      };

      const sessionId = crypto.randomBytes(32).toString('hex');
      msSessions.set(sessionId, {
        accessToken: tokenJson.access_token,
        refreshToken: tokenJson.refresh_token || '',
        expiresAt: Date.now() + (tokenJson.expires_in ?? 3600) * 1000,
        account,
        createdAt: Date.now(),
      });

      sendPopupResult(
        { type: 'MICROSOFT_OAUTH_SUCCESS', sessionId, account },
        'Conta Microsoft conectada com sucesso! Você já pode fechar esta janela.'
      );
    } catch {
      sendPopupResult(
        { type: 'MICROSOFT_OAUTH_ERROR', error: 'Erro interno ao concluir login da Microsoft.' },
        'Erro ao concluir autenticação Microsoft.'
      );
    }
  };

  app.get(['/auth/microsoft/callback', '/auth/microsoft/callback/'], handleOAuthCallback);

  app.get('/api/microsoft/me', requireMsAuth, (req: AuthedRequest, res) => {
    res.json({ account: req.msSession!.account });
  });

  app.post('/api/microsoft/disconnect', requireMsAuth, (req: AuthedRequest, res) => {
    if (req.msSessionId) {
      msSessions.delete(req.msSessionId);
    }
    res.json({ ok: true });
  });

  app.get('/api/microsoft/workbooks', requireMsAuth, async (req: AuthedRequest, res) => {
    try {
      const data = await graphFetch<{
        value?: Array<{
          id: string;
          name: string;
          webUrl?: string;
          lastModifiedDateTime?: string;
        }>;
      }>(
        req.msSessionId!,
        "/me/drive/root/search(q='.xlsx')?$select=id,name,webUrl,lastModifiedDateTime&$top=25"
      );

      const files = (data.value ?? []).filter((f) => f.name?.toLowerCase().endsWith('.xlsx'));
      res.json({ files });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Erro ao listar arquivos Excel no OneDrive.',
      });
    }
  });

  app.post('/api/microsoft/workbooks', requireMsAuth, async (req: AuthedRequest, res) => {
    try {
      const rawTitle = typeof req.body?.title === 'string' ? req.body.title : 'MEU-EPI-Dashboard';
      const payload = validateSpreadsheetPayload(req.body?.payload);
      const safeSlug = rawTitle
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z0-9_-]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 60) || 'MEU-EPI-Dashboard';
      const fileName = safeSlug.toLowerCase().endsWith('.xlsx') ? safeSlug : `${safeSlug}.xlsx`;

      const buffer = await buildExcelBuffer(payload);
      const uploaded = await graphFetch<{
        id: string;
        name: string;
        webUrl?: string;
      }>(
        req.msSessionId!,
        `/me/drive/root:/${encodeURIComponent(fileName)}:/content`,
        {
          method: 'PUT',
          headers: {
            'Content-Type':
              'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          },
          body: new Uint8Array(buffer),
        }
      );

      res.json({
        id: uploaded.id,
        name: uploaded.name,
        webUrl: uploaded.webUrl || '',
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Erro ao criar arquivo Excel no OneDrive.',
      });
    }
  });

  app.post('/api/microsoft/sync', requireMsAuth, async (req: AuthedRequest, res) => {
    const itemId = req.body?.itemId;
    if (!isValidDriveItemId(itemId)) {
      res.status(400).json({ error: 'ID do arquivo Excel inválido.' });
      return;
    }

    let payload: SpreadsheetPayload;
    try {
      payload = validateSpreadsheetPayload(req.body?.payload);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Dados inválidos.' });
      return;
    }

    const sessionId = req.msSessionId!;
    let workbookSessionId: string | null = null;

    try {
      const wbSession = await graphFetch<{ id?: string }>(
        sessionId,
        `/me/drive/items/${encodeURIComponent(itemId)}/workbook/createSession`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ persistChanges: true }),
        }
      );
      workbookSessionId = wbSession.id || null;

      const sessionHeaders: Record<string, string> = {
        'Content-Type': 'application/json',
        ...(workbookSessionId ? { 'workbook-session-id': workbookSessionId } : {}),
      };

      const sheetsResp = await graphFetch<{ value?: Array<{ id: string; name: string }> }>(
        sessionId,
        `/me/drive/items/${encodeURIComponent(itemId)}/workbook/worksheets?$select=id,name`,
        { headers: sessionHeaders }
      );
      const existingNames = new Set((sheetsResp.value ?? []).map((s) => s.name));

      const targetTabs = ['Dashboard', 'Movimentacoes', 'Catalogo_EPIs', 'Colaboradores'] as const;
      for (const tabName of targetTabs) {
        if (!existingNames.has(tabName)) {
          await graphFetch(
            sessionId,
            `/me/drive/items/${encodeURIComponent(itemId)}/workbook/worksheets/add`,
            {
              method: 'POST',
              headers: sessionHeaders,
              body: JSON.stringify({ name: tabName }),
            }
          );
        }

        await graphFetch(
          sessionId,
          `/me/drive/items/${encodeURIComponent(itemId)}/workbook/worksheets('${encodeURIComponent(tabName)}')/range(address='A1:J5000')/clear`,
          {
            method: 'POST',
            headers: sessionHeaders,
            body: JSON.stringify({ applyTo: 'Contents' }),
          }
        );

        const matrix = normalizeRectangularMatrix(payload.sheets[tabName]);
        const endCol = columnNumberToLetter(matrix[0].length);
        const endRow = matrix.length;
        const address = `A1:${endCol}${endRow}`;

        await graphFetch(
          sessionId,
          `/me/drive/items/${encodeURIComponent(itemId)}/workbook/worksheets('${encodeURIComponent(tabName)}')/range(address='${address}')`,
          {
            method: 'PATCH',
            headers: sessionHeaders,
            body: JSON.stringify({ values: matrix }),
          }
        );
      }

      const itemMeta = await graphFetch<{ id: string; name: string; webUrl?: string }>(
        sessionId,
        `/me/drive/items/${encodeURIComponent(itemId)}?$select=id,name,webUrl`
      );

      res.json({
        id: itemMeta.id,
        name: itemMeta.name,
        webUrl: itemMeta.webUrl || '',
      });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Erro ao atualizar planilha no OneDrive.',
      });
    } finally {
      if (workbookSessionId) {
        await graphFetch(
          sessionId,
          `/me/drive/items/${encodeURIComponent(itemId)}/workbook/closeSession`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'workbook-session-id': workbookSessionId,
            },
          }
        ).catch(() => {});
      }
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/auth/')) {
        next();
        return;
      }
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
