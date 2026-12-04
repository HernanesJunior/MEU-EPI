import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FolderPlus,
  Loader2,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { buildSpreadsheetPayload } from '../../lib/spreadsheetData';
import { downloadLocalExcelWorkbook } from '../../lib/excelWorkbook';
import { saveOrganizationSpreadsheetLinks } from '../../services/epiService';
import {
  clearGoogleWorkspaceToken,
  connectGoogleWorkspace,
  createAndPopulateGoogleSheet,
  getConnectedGoogleEmail,
  getGoogleWorkspaceToken,
  hasGoogleDriveListScope,
  listGoogleSpreadsheets,
  parseGoogleSpreadsheetId,
  syncGoogleSheet,
  type GoogleSheetSummary,
} from '../../services/googleSheetsService';
import {
  createMicrosoftWorkbook,
  disconnectMicrosoft,
  fetchMicrosoftConfig,
  getMicrosoftCachedAccount,
  getMicrosoftSessionToken,
  listMicrosoftWorkbooks,
  startMicrosoftOAuthPopup,
  syncMicrosoftWorkbook,
  type MicrosoftAccountInfo,
  type MicrosoftConfigInfo,
  type MicrosoftWorkbookSummary,
} from '../../services/microsoftExcelService';
import type {
  CatalogItem,
  EpiRequest,
  Organization,
  OrganizationMember,
} from '../../types/epi';

interface ManagerSpreadsheetsViewProps {
  org: Organization;
  requests: EpiRequest[];
  catalog: CatalogItem[];
  members: OrganizationMember[];
}

interface PendingConfirmAction {
  provider: 'google' | 'microsoft';
  targetName: string;
  targetId: string;
  onConfirm: () => Promise<void>;
}

export function ManagerSpreadsheetsView({
  org,
  requests,
  catalog,
  members,
}: ManagerSpreadsheetsViewProps) {
  const payload = useMemo(
    () => buildSpreadsheetPayload({ org, requests, catalog, members }),
    [org, requests, catalog, members]
  );

  // Offline Excel download
  const [downloadingXlsx, setDownloadingXlsx] = useState(false);

  // Google Sheets state
  const [googleConnected, setGoogleConnected] = useState(() => Boolean(getGoogleWorkspaceToken()));
  const [googleEmail, setGoogleEmail] = useState<string | null>(() => getConnectedGoogleEmail());
  const [googleHasDriveList, setGoogleHasDriveList] = useState(() => hasGoogleDriveListScope());
  const [googleSheetsList, setGoogleSheetsList] = useState<GoogleSheetSummary[]>([]);
  const [selectedGoogleId, setSelectedGoogleId] = useState<string>(org.googleSheetId || '');
  const [manualGoogleInput, setManualGoogleInput] = useState('');
  const [newGoogleTitle, setNewGoogleTitle] = useState(`MEU EPI — ${org.sector || org.name}`);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [googleMessage, setGoogleMessage] = useState<string | null>(null);
  const [googleError, setGoogleError] = useState<string | null>(null);

  // Microsoft Excel (OneDrive) state
  const [msConfig, setMsConfig] = useState<MicrosoftConfigInfo | null>(null);
  const [msUnavailable, setMsUnavailable] = useState(false);
  const [msAccount, setMsAccount] = useState<MicrosoftAccountInfo | null>(() =>
    getMicrosoftCachedAccount()
  );
  const [msConnected, setMsConnected] = useState(() => Boolean(getMicrosoftSessionToken()));
  const [msWorkbooks, setMsWorkbooks] = useState<MicrosoftWorkbookSummary[]>([]);
  const [selectedMsId, setSelectedMsId] = useState<string>(org.excelItemId || '');
  const [newMsTitle, setNewMsTitle] = useState(`MEU-EPI-${org.sector || org.name}`);
  const [msBusy, setMsBusy] = useState(false);
  const [msMessage, setMsMessage] = useState<string | null>(null);
  const [msError, setMsError] = useState<string | null>(null);
  const [copiedCallback, setCopiedCallback] = useState(false);

  // Confirmation modal before mutating end-user cloud spreadsheets
  const [confirmAction, setConfirmAction] = useState<PendingConfirmAction | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  // Mobile collapsible card state (desktop stays always open)
  const [mobileGoogleOpen, setMobileGoogleOpen] = useState(false);
  const [mobileMsOpen, setMobileMsOpen] = useState(false);

  useEffect(() => {
    setSelectedGoogleId(org.googleSheetId || '');
    setSelectedMsId(org.excelItemId || '');
  }, [org.googleSheetId, org.excelItemId]);

  useEffect(() => {
    let active = true;
    void fetchMicrosoftConfig()
      .then((cfg) => {
        if (active) {
          setMsConfig(cfg);
          setMsUnavailable(false);
        }
      })
      .catch(() => {
        if (active) {
          setMsConfig(null);
          setMsUnavailable(true);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (googleConnected && googleHasDriveList) {
      void refreshGoogleSheets();
    }
  }, [googleConnected, googleHasDriveList]);

  useEffect(() => {
    if (msConnected) {
      void refreshMsWorkbooks();
    }
  }, [msConnected]);

  async function handleDownloadOfflineXlsx() {
    setDownloadingXlsx(true);
    try {
      await downloadLocalExcelWorkbook(payload, org.id);
    } finally {
      setDownloadingXlsx(false);
    }
  }

  async function refreshGoogleSheets() {
    if (!hasGoogleDriveListScope()) {
      setGoogleSheetsList([]);
      return;
    }
    setGoogleError(null);
    try {
      const files = await listGoogleSpreadsheets();
      setGoogleSheetsList(files);
    } catch (err) {
      setGoogleError(err instanceof Error ? err.message : 'Erro ao listar planilhas do Drive.');
      if (!getGoogleWorkspaceToken()) {
        setGoogleConnected(false);
        setGoogleHasDriveList(false);
      }
    }
  }

  async function handleConnectGoogle() {
    setGoogleError(null);
    setGoogleMessage(null);
    setGoogleBusy(true);
    try {
      const res = await connectGoogleWorkspace();
      setGoogleConnected(true);
      setGoogleEmail(res.email);
      setGoogleHasDriveList(res.hasDriveScope);
      if (res.hasDriveScope) {
        await refreshGoogleSheets();
      }
    } catch (err) {
      setGoogleConnected(false);
      setGoogleEmail(null);
      setGoogleHasDriveList(false);
      setGoogleError(err instanceof Error ? err.message : 'Não foi possível conectar ao Google.');
    } finally {
      setGoogleBusy(false);
    }
  }

  function handleDisconnectGoogle() {
    clearGoogleWorkspaceToken();
    setGoogleConnected(false);
    setGoogleEmail(null);
    setGoogleHasDriveList(false);
    setGoogleSheetsList([]);
    setGoogleMessage(null);
    setGoogleError(null);
  }

  async function handleCreateNewGoogleSheet() {
    setGoogleError(null);
    setGoogleMessage(null);
    setGoogleBusy(true);
    try {
      const result = await createAndPopulateGoogleSheet(newGoogleTitle, payload);
      setSelectedGoogleId(result.spreadsheetId);
      await saveOrganizationSpreadsheetLinks(org.id, {
        googleSheetId: result.spreadsheetId,
        googleSheetName: result.title,
      });
      await refreshGoogleSheets();
      setGoogleMessage(`Planilha "${result.title}" criada e atualizada com painel Dashboard!`);
    } catch (err) {
      setGoogleError(err instanceof Error ? err.message : 'Erro ao criar planilha no Google.');
    } finally {
      setGoogleBusy(false);
    }
  }

  function requestGoogleSyncConfirm() {
    const targetId = parseGoogleSpreadsheetId(manualGoogleInput || selectedGoogleId);
    if (!targetId) {
      setGoogleError('Selecione uma planilha na lista ou cole o link/ID dela.');
      return;
    }
    const found = googleSheetsList.find((f) => f.id === targetId);
    const targetName = found?.name || org.googleSheetName || targetId;

    setConfirmAction({
      provider: 'google',
      targetId,
      targetName,
      onConfirm: async () => {
        setGoogleError(null);
        setGoogleMessage(null);
        const result = await syncGoogleSheet(targetId, payload);
        setSelectedGoogleId(result.spreadsheetId);
        setManualGoogleInput('');
        await saveOrganizationSpreadsheetLinks(org.id, {
          googleSheetId: result.spreadsheetId,
          googleSheetName: result.title,
        });
        await refreshGoogleSheets();
        setGoogleMessage(`Planilha "${result.title}" e aba Dashboard atualizadas com sucesso!`);
      },
    });
  }

  async function refreshMsWorkbooks() {
    setMsError(null);
    try {
      const files = await listMicrosoftWorkbooks();
      setMsWorkbooks(files);
    } catch (err) {
      setMsError(err instanceof Error ? err.message : 'Erro ao listar arquivos no OneDrive.');
      if (!getMicrosoftSessionToken()) {
        setMsConnected(false);
        setMsAccount(null);
      }
    }
  }

  async function handleConnectMicrosoft() {
    setMsError(null);
    setMsMessage(null);
    setMsBusy(true);
    try {
      const { account } = await startMicrosoftOAuthPopup();
      setMsAccount(account);
      setMsConnected(true);
      await refreshMsWorkbooks();
    } catch (err) {
      setMsError(err instanceof Error ? err.message : 'Não foi possível conectar à Microsoft.');
    } finally {
      setMsBusy(false);
    }
  }

  async function handleDisconnectMicrosoft() {
    await disconnectMicrosoft();
    setMsConnected(false);
    setMsAccount(null);
    setMsWorkbooks([]);
    setMsMessage(null);
  }

  async function handleCreateNewMsWorkbook() {
    setMsError(null);
    setMsMessage(null);
    setMsBusy(true);
    try {
      const created = await createMicrosoftWorkbook(newMsTitle, payload);
      setSelectedMsId(created.id);
      await saveOrganizationSpreadsheetLinks(org.id, {
        excelItemId: created.id,
        excelFileName: created.name,
      });
      await refreshMsWorkbooks();
      setMsMessage(`Arquivo "${created.name}" criado no OneDrive com Dashboard e dados!`);
    } catch (err) {
      setMsError(err instanceof Error ? err.message : 'Erro ao criar arquivo no OneDrive.');
    } finally {
      setMsBusy(false);
    }
  }

  function requestMsSyncConfirm() {
    if (!selectedMsId) {
      setMsError('Selecione um arquivo Excel (.xlsx) do OneDrive ou crie um novo acima.');
      return;
    }
    const found = msWorkbooks.find((f) => f.id === selectedMsId);
    const targetName = found?.name || org.excelFileName || selectedMsId;

    setConfirmAction({
      provider: 'microsoft',
      targetId: selectedMsId,
      targetName,
      onConfirm: async () => {
        setMsError(null);
        setMsMessage(null);
        const updated = await syncMicrosoftWorkbook(selectedMsId, payload);
        await saveOrganizationSpreadsheetLinks(org.id, {
          excelItemId: updated.id,
          excelFileName: updated.name,
        });
        await refreshMsWorkbooks();
        setMsMessage(`Excel "${updated.name}" e aba Dashboard atualizados no OneDrive!`);
      },
    });
  }

  async function executeConfirmedSync() {
    if (!confirmAction) return;
    setConfirmBusy(true);
    try {
      await confirmAction.onConfirm();
      setConfirmAction(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao atualizar planilha.';
      if (confirmAction.provider === 'google') {
        setGoogleError(msg);
      } else {
        setMsError(msg);
      }
      setConfirmAction(null);
    } finally {
      setConfirmBusy(false);
    }
  }

  async function copyCallbackUrl(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedCallback(true);
      window.setTimeout(() => setCopiedCallback(false), 2000);
    } catch {
      // clipboard blocked
    }
  }

  const activeGoogleLink = org.googleSheetId
    ? `https://docs.google.com/spreadsheets/d/${org.googleSheetId}/edit`
    : null;
  const activeMsWorkbook = msWorkbooks.find((w) => w.id === (selectedMsId || org.excelItemId));

  return (
    <div className="space-y-6">
      {/* Summary & Local Excel Download Header */}
      <div className="bg-white border border-[#E6EEF5] rounded-2xl p-5 space-y-4 shadow-[0_2px_12px_-4px_rgba(15,36,56,0.03)]">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-[#0F2438] flex items-center gap-2">
              <FileSpreadsheet className="w-5 h-5 text-[#066294]" />
              Planilhas & Dashboard em Nuvem
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Atualize as abas <strong>Dashboard</strong>, <strong>Movimentacoes</strong>,{' '}
              <strong>Catalogo_EPIs</strong> e <strong>Colaboradores</strong> no Google Planilhas,
              Microsoft Excel (OneDrive) ou baixe o arquivo completo em <code>.xlsx</code>.
            </p>
          </div>

          <button
            type="button"
            disabled={downloadingXlsx}
            onClick={() => void handleDownloadOfflineXlsx()}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#066294] hover:bg-[#05527C] disabled:opacity-60 rounded-xl transition-colors whitespace-nowrap shrink-0"
          >
            {downloadingXlsx ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Download className="w-4 h-4" />
            )}
            Baixar Excel (.xlsx) com Dashboard
          </button>
        </div>

        {/* Live KPI Strip previewing Dashboard values */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-[#EEF4F8]">
          <div className="p-3 rounded-xl bg-[#F4F8FB] border border-[#E6EEF5]">
            <p className="text-[11px] text-slate-500">Total de pedidos</p>
            <p className="text-xl font-bold font-mono tabular-nums text-[#0F2438] mt-0.5">
              {payload.summary.totalRequests}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-[#F4F8FB] border border-[#E6EEF5]">
            <p className="text-[11px] text-slate-500">Pendentes / Aprovadas</p>
            <p className="text-xl font-bold font-mono tabular-nums text-[#EC734E] mt-0.5">
              {payload.summary.pending + payload.summary.approved}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-[#F4F8FB] border border-[#E6EEF5]">
            <p className="text-[11px] text-slate-500">Unidades entregues</p>
            <p className="text-xl font-bold font-mono tabular-nums text-emerald-700 mt-0.5">
              {payload.summary.deliveredUnits}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-[#F4F8FB] border border-[#E6EEF5]">
            <p className="text-[11px] text-slate-500">EPIs · Equipe ativa</p>
            <p className="text-xl font-bold font-mono tabular-nums text-[#066294] mt-0.5">
              {payload.summary.catalogCount} · {payload.summary.activeMembers}
            </p>
          </div>
        </div>
      </div>

      {/* Dual Cloud Connections Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-6 items-start">
        {/* 1. Google Planilhas Card */}
        <section className="bg-white border border-[#E6EEF5] rounded-2xl p-4 sm:p-5 shadow-[0_2px_12px_-4px_rgba(15,36,56,0.03)] flex flex-col">
          <button
            type="button"
            aria-expanded={mobileGoogleOpen}
            onClick={() => setMobileGoogleOpen((prev) => !prev)}
            className="md:hidden w-full flex items-center justify-between gap-3 text-left"
          >
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-[#0F2438]">Google Planilhas (Google Sheets)</h3>
              <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                {googleConnected
                  ? googleEmail || 'Conectado'
                  : 'Toque para conectar ou atualizar planilha'}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {googleConnected && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg">
                  <CheckCircle2 className="w-3 h-3" />
                  Conectado
                </span>
              )}
              <ChevronDown
                className={`w-4 h-4 text-slate-500 transition-transform ${
                  mobileGoogleOpen ? 'rotate-180' : ''
                }`}
              />
            </div>
          </button>

          <div
            className={`${
              mobileGoogleOpen ? 'flex mt-4 pt-4 border-t border-[#EEF4F8]' : 'hidden'
            } md:flex md:mt-0 md:pt-0 md:border-t-0 flex-1 flex-col justify-between gap-4`}
          >
            <div className="space-y-4">
              <div className="hidden md:flex items-start justify-between gap-3 border-b border-[#EEF4F8] pb-3">
                <div>
                  <h3 className="text-sm font-bold text-[#0F2438]">Google Planilhas (Google Sheets)</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Crie ou conecte uma planilha no seu Google Drive com fórmulas de Dashboard.
                  </p>
                </div>
                {googleConnected && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg shrink-0">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Conectado
                  </span>
                )}
              </div>

              <p className="md:hidden text-xs text-slate-500">
                Crie ou conecte uma planilha no seu Google Drive com fórmulas de Dashboard.
              </p>

            {googleError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{googleError}</span>
              </div>
            )}

            {googleMessage && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{googleMessage}</span>
              </div>
            )}

            {!googleConnected ? (
              <div className="p-4 rounded-xl bg-[#F4F8FB] border border-[#E6EEF5] space-y-3">
                <p className="text-xs text-slate-600 leading-relaxed">
                  Conecte sua conta Google para criar uma nova planilha modelo ou atualizar uma
                  planilha existente no Google Drive. Na janela do Google, marque todas as caixas de
                  permissão (Planilhas Google e Google Drive) antes de clicar em Continuar.
                </p>

                <button
                  type="button"
                  disabled={googleBusy}
                  onClick={() => void handleConnectGoogle()}
                  className="inline-flex items-center gap-3 px-4 py-2.5 bg-white hover:bg-slate-50 border border-[#747775]/40 rounded-lg text-xs font-medium text-[#1F1F1F] shadow-xs transition-colors disabled:opacity-60"
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 48 48"
                    className="w-4 h-4 shrink-0"
                    aria-hidden="true"
                  >
                    <path
                      fill="#EA4335"
                      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                    />
                    <path
                      fill="#4285F4"
                      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                    />
                    <path
                      fill="#34A853"
                      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                    />
                  </svg>
                  <span>{googleBusy ? 'Conectando...' : 'Sign in with Google'}</span>
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-[#EAF4FA] border border-[#CBE2F2] text-xs">
                  <span className="text-[#0F2438] truncate">
                    Conta: <strong>{googleEmail || 'Google conectado'}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={handleDisconnectGoogle}
                    className="text-[11px] font-semibold text-slate-600 hover:text-red-700 whitespace-nowrap"
                  >
                    Desconectar
                  </button>
                </div>

                {/* Create new Google Sheet */}
                <div className="p-3.5 rounded-xl bg-[#F4F8FB] border border-[#E6EEF5] space-y-2">
                  <label className="block text-xs font-semibold text-[#0F2438]">
                    Criar nova planilha no Google Drive
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={newGoogleTitle}
                      onChange={(e) => setNewGoogleTitle(e.target.value)}
                      placeholder="Nome da planilha"
                      className="flex-1 px-3 py-2 text-xs bg-white border border-[#D8E5F0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#066294]"
                    />
                    <button
                      type="button"
                      disabled={googleBusy}
                      onClick={() => void handleCreateNewGoogleSheet()}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#066294] hover:bg-[#05527C] disabled:opacity-60 rounded-xl whitespace-nowrap shrink-0"
                    >
                      <FolderPlus className="w-3.5 h-3.5" />
                      Criar com Dashboard
                    </button>
                  </div>
                </div>

                {/* Or pick/paste existing Google Sheet */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-semibold text-[#0F2438]">
                      Ou atualizar planilha existente
                    </label>
                    {googleHasDriveList ? (
                      <button
                        type="button"
                        onClick={() => void refreshGoogleSheets()}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#066294] hover:underline"
                      >
                        <RefreshCw className="w-3 h-3" />
                        Atualizar lista
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={googleBusy}
                        onClick={() => void handleConnectGoogle()}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#066294] hover:underline disabled:opacity-60"
                      >
                        Liberar lista do Drive
                      </button>
                    )}
                  </div>

                  {googleHasDriveList ? (
                    <select
                      value={selectedGoogleId}
                      onChange={(e) => {
                        setSelectedGoogleId(e.target.value);
                        setManualGoogleInput('');
                      }}
                      className="w-full px-3 py-2 text-xs bg-white border border-[#D8E5F0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#066294]"
                    >
                      <option value="">Selecione uma planilha do Google Drive...</option>
                      {googleSheetsList.map((file) => (
                        <option key={file.id} value={file.id}>
                          {file.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-2.5">
                      Você autorizou o Planilhas Google, mas a listagem automática do Google Drive
                      não foi marcada. Você já pode clicar em <strong>Criar com Dashboard</strong> ou
                      colar o link da planilha abaixo.
                    </p>
                  )}

                  <input
                    type="text"
                    value={manualGoogleInput}
                    onChange={(e) => setManualGoogleInput(e.target.value)}
                    placeholder="Ou cole o link / ID de outra planilha Google..."
                    className="w-full px-3 py-2 text-xs bg-[#F4F8FB] border border-[#E6EEF5] rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#066294]"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-[#EEF4F8] flex flex-wrap items-center justify-between gap-2">
            {activeGoogleLink ? (
              <a
                href={activeGoogleLink}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#066294] hover:underline"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Abrir {org.googleSheetName || 'planilha vinculada'}
              </a>
            ) : (
              <span className="text-[11px] text-slate-400">Nenhuma planilha vinculada ainda</span>
            )}

            {googleConnected && (
              <button
                type="button"
                disabled={googleBusy || (!selectedGoogleId && !manualGoogleInput.trim())}
                onClick={requestGoogleSyncConfirm}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 rounded-xl transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Atualizar Google Planilhas
              </button>
            )}
          </div>
          </div>
        </section>

        {/* 2. Microsoft Excel (OneDrive / 365) Card */}
        <section className="bg-white border border-[#E6EEF5] rounded-2xl p-4 sm:p-5 shadow-[0_2px_12px_-4px_rgba(15,36,56,0.03)] flex flex-col">
          <button
            type="button"
            aria-expanded={mobileMsOpen}
            onClick={() => setMobileMsOpen((prev) => !prev)}
            className="md:hidden w-full flex items-center justify-between gap-3 text-left"
          >
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-[#0F2438]">
                Microsoft Excel (OneDrive / 365)
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                {msConnected
                  ? msAccount?.email || msAccount?.displayName || 'Conectado'
                  : msConfig && !msConfig.configured
                    ? 'Configuração pendente — toque para ver'
                    : 'Toque para conectar ou atualizar Excel'}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {msConnected && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg">
                  <CheckCircle2 className="w-3 h-3" />
                  Conectado
                </span>
              )}
              <ChevronDown
                className={`w-4 h-4 text-slate-500 transition-transform ${
                  mobileMsOpen ? 'rotate-180' : ''
                }`}
              />
            </div>
          </button>

          <div
            className={`${
              mobileMsOpen ? 'flex mt-4 pt-4 border-t border-[#EEF4F8]' : 'hidden'
            } md:flex md:mt-0 md:pt-0 md:border-t-0 flex-1 flex-col justify-between gap-4`}
          >
            <div className="space-y-4">
              <div className="hidden md:flex items-start justify-between gap-3 border-b border-[#EEF4F8] pb-3">
                <div>
                  <h3 className="text-sm font-bold text-[#0F2438]">
                    Microsoft Excel (OneDrive / 365)
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Crie ou atualize um arquivo <code>.xlsx</code> direto na conta Microsoft do
                    responsável.
                  </p>
                </div>
                {msConnected && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg shrink-0">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Conectado
                  </span>
                )}
              </div>

              <p className="md:hidden text-xs text-slate-500">
                Crie ou atualize um arquivo <code>.xlsx</code> direto na conta Microsoft do
                responsável.
              </p>

            {msError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{msError}</span>
              </div>
            )}

            {msMessage && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{msMessage}</span>
              </div>
            )}

            {msUnavailable ? (
              <div className="p-4 rounded-xl bg-[#F4F8FB] border border-[#E6EEF5] space-y-2 text-xs text-slate-600 leading-relaxed">
                <p className="font-semibold text-[#0F2438]">
                  Sincronização direta com OneDrive indisponível nesta hospedagem
                </p>
                <p>
                  Você pode baixar a planilha completa em <strong>Excel (.xlsx)</strong> pelo botão
                  acima ou sincronizar em tempo real com o <strong>Google Planilhas</strong> ao lado.
                </p>
              </div>
            ) : msConfig && !msConfig.configured ? (
              <div className="p-4 rounded-xl bg-[#FDF0EB]/70 border border-[#F8D6C9] space-y-3 text-xs text-[#0F2438]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold text-[#B94A29]">
                    Configuração única no Microsoft Entra ID (365)
                  </p>
                  <a
                    href="https://entra.microsoft.com/#view/Microsoft_AAD_RegisteredApps/ApplicationsListBlade"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#066294] bg-white border border-[#BFDFF2] hover:bg-[#EAF4FA] rounded-lg"
                  >
                    <ExternalLink className="w-3 h-3" />
                    Abrir Portal Microsoft
                  </a>
                </div>

                <ol className="list-decimal list-inside space-y-1.5 text-slate-700 leading-relaxed">
                  <li>
                    Clique em <strong>Novo registro</strong>, dê um nome (ex: <code>MEU EPI</code>) e
                    em tipos de conta escolha <strong>Contas organizacionais e pessoais</strong>.
                  </li>
                  <li>
                    Em <strong>URI de Redirecionamento (Web)</strong>, cole a URL abaixo:
                  </li>
                </ol>

                <div className="flex items-center gap-2 bg-white border border-[#E6EEF5] rounded-xl p-2">
                  <code className="text-[11px] font-mono text-[#066294] truncate flex-1">
                    {msConfig.callbackUrl}
                  </code>
                  <button
                    type="button"
                    onClick={() => void copyCallbackUrl(msConfig.callbackUrl)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#0F2438] bg-[#F4F8FB] hover:bg-[#EAF4FA] rounded-lg shrink-0"
                  >
                    {copiedCallback ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    {copiedCallback ? 'Copiado!' : 'Copiar URL'}
                  </button>
                </div>

                <ol start={3} className="list-decimal list-inside space-y-1.5 text-slate-700 leading-relaxed">
                  <li>
                    Em <strong>Permissões de API → Microsoft Graph (Delegadas)</strong>, adicione{' '}
                    <code>User.Read</code>, <code>Files.ReadWrite</code> e <code>offline_access</code>.
                  </li>
                  <li>
                    Copie o <strong>ID do aplicativo (cliente)</strong> (<code>MICROSOFT_CLIENT_ID</code>)
                    e gere um segredo em <strong>Certificados e segredos</strong> copiando o{' '}
                    <strong>Valor</strong> (<code>MICROSOFT_CLIENT_SECRET</code>).
                  </li>
                  <li>
                    Salve ambos nos <strong>Secrets</strong> do projeto (com{' '}
                    <code>MICROSOFT_TENANT_ID=common</code>) e atualize a página para liberar o botão{' '}
                    <strong>Conectar conta Microsoft</strong>.
                  </li>
                </ol>
              </div>
            ) : !msConnected ? (
              <div className="p-4 rounded-xl bg-[#F4F8FB] border border-[#E6EEF5] space-y-3">
                <p className="text-xs text-slate-600 leading-relaxed">
                  Entre com a conta Microsoft 365 ou OneDrive do responsável para atualizar seu
                  arquivo Excel e recalcular o Dashboard automaticamente.
                </p>
                <button
                  type="button"
                  disabled={msBusy || !msConfig}
                  onClick={() => void handleConnectMicrosoft()}
                  className="inline-flex items-center gap-2.5 px-4 py-2.5 bg-[#0F2438] hover:bg-[#193550] text-white text-xs font-semibold rounded-xl transition-colors disabled:opacity-60"
                >
                  <ShieldCheck className="w-4 h-4 text-[#60B6E5]" />
                  {msBusy ? 'Conectando...' : 'Conectar conta Microsoft'}
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-[#EAF4FA] border border-[#CBE2F2] text-xs">
                  <span className="text-[#0F2438] truncate">
                    Conta:{' '}
                    <strong>{msAccount?.email || msAccount?.displayName || 'Microsoft'}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleDisconnectMicrosoft()}
                    className="text-[11px] font-semibold text-slate-600 hover:text-red-700 whitespace-nowrap"
                  >
                    Desconectar
                  </button>
                </div>

                {/* Create new OneDrive workbook */}
                <div className="p-3.5 rounded-xl bg-[#F4F8FB] border border-[#E6EEF5] space-y-2">
                  <label className="block text-xs font-semibold text-[#0F2438]">
                    Criar novo arquivo Excel (.xlsx) no OneDrive
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={newMsTitle}
                      onChange={(e) => setNewMsTitle(e.target.value)}
                      placeholder="Nome do arquivo .xlsx"
                      className="flex-1 px-3 py-2 text-xs bg-white border border-[#D8E5F0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#066294]"
                    />
                    <button
                      type="button"
                      disabled={msBusy}
                      onClick={() => void handleCreateNewMsWorkbook()}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#066294] hover:bg-[#05527C] disabled:opacity-60 rounded-xl whitespace-nowrap shrink-0"
                    >
                      <FolderPlus className="w-3.5 h-3.5" />
                      Criar Excel no OneDrive
                    </button>
                  </div>
                </div>

                {/* Or pick existing .xlsx from OneDrive */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-semibold text-[#0F2438]">
                      Ou atualizar arquivo Excel (.xlsx) existente
                    </label>
                    <button
                      type="button"
                      onClick={() => void refreshMsWorkbooks()}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#066294] hover:underline"
                    >
                      <RefreshCw className="w-3 h-3" />
                      Atualizar lista
                    </button>
                  </div>

                  <select
                    value={selectedMsId}
                    onChange={(e) => setSelectedMsId(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white border border-[#D8E5F0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#066294]"
                  >
                    <option value="">Selecione um arquivo .xlsx no OneDrive...</option>
                    {msWorkbooks.map((file) => (
                      <option key={file.id} value={file.id}>
                        {file.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-[#EEF4F8] flex flex-wrap items-center justify-between gap-2">
            {activeMsWorkbook?.webUrl ? (
              <a
                href={activeMsWorkbook.webUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#066294] hover:underline"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Abrir {activeMsWorkbook.name}
              </a>
            ) : org.excelFileName ? (
              <span className="text-[11px] text-slate-600 truncate">
                Último arquivo: <strong>{org.excelFileName}</strong>
              </span>
            ) : (
              <span className="text-[11px] text-slate-400">Nenhum Excel vinculado ainda</span>
            )}

            {msConnected && (
              <button
                type="button"
                disabled={msBusy || !selectedMsId}
                onClick={requestMsSyncConfirm}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 rounded-xl transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Atualizar Excel no OneDrive
              </button>
            )}
          </div>
          </div>
        </section>
      </div>

      {/* Explicit User Confirmation Modal before overwriting cloud spreadsheet data */}
      {confirmAction && (
        <div
          className="fixed inset-0 z-50 bg-[#0F2438]/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="sync-confirm-title"
        >
          <div className="bg-white border border-[#E6EEF5] rounded-2xl max-w-md w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#EEF4F8] pb-3">
              <div>
                <h3 id="sync-confirm-title" className="text-sm font-bold text-[#0F2438]">
                  Confirmar atualização da planilha?
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {confirmAction.provider === 'google'
                    ? 'Google Planilhas'
                    : 'Microsoft Excel (OneDrive)'}
                </p>
              </div>
              <button
                type="button"
                aria-label="Fechar"
                disabled={confirmBusy}
                onClick={() => setConfirmAction(null)}
                className="p-1 text-slate-400 hover:text-[#0F2438]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5 text-xs text-slate-600 leading-relaxed">
              <p>
                Esta ação irá atualizar e substituir os dados das abas{' '}
                <strong className="text-[#0F2438]">Dashboard</strong>,{' '}
                <strong className="text-[#0F2438]">Movimentacoes</strong>,{' '}
                <strong className="text-[#0F2438]">Catalogo_EPIs</strong> e{' '}
                <strong className="text-[#0F2438]">Colaboradores</strong> na planilha:
              </p>
              <div className="p-3 rounded-xl bg-[#F4F8FB] border border-[#E6EEF5] font-semibold text-[#0F2438] truncate">
                {confirmAction.targetName}
              </div>
              <p className="text-[11px] text-slate-500">
                Registros enviados agora: {requests.length} solicitação(ões), {catalog.length} EPI(s)
                e {members.length} colaborador(es).
              </p>
            </div>

            <div className="pt-2 border-t border-[#EEF4F8] flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => setConfirmAction(null)}
                className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-[#0F2438] rounded-xl"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => void executeConfirmedSync()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#066294] hover:bg-[#05527C] disabled:opacity-60 rounded-xl transition-colors"
              >
                {confirmBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {confirmBusy ? 'Atualizando...' : 'Confirmar atualização'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
