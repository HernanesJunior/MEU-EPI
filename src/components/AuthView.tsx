import { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  HelpCircle,
  KeyRound,
  MessageCircle,
  Phone,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';
import { HERO_WORKSHOP_IMAGE } from '../lib/starterCatalog';
import { PWAInstallButton } from './PWAInstallButton';

interface AuthViewProps {
  pendingInviteId: string | null;
}

type AuthTab = 'email' | 'google';

export function AuthView({ pendingInviteId }: AuthViewProps) {
  const [tab, setTab] = useState<AuthTab>('email');
  const [emailMode, setEmailMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  // Footer & Support Modals state
  const [helpModalOpen, setHelpModalOpen] = useState(false);
  const [termsModalOpen, setTermsModalOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetStatus, setResetStatus] = useState<string | null>(null);
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetLoading, setResetLoading] = useState(false);
  const [selectedLang, setSelectedLang] = useState('Português (Brasil)');
  const [langMenuOpen, setLangMenuOpen] = useState(false);

  function mapAuthError(err: unknown): string {
    const code = (err as { code?: string })?.code || '';
    const rawMsg = err instanceof Error ? err.message : '';
    if (code === 'auth/operation-not-allowed') {
      if (rawMsg.toLowerCase().includes('region')) {
        return 'O envio de SMS para o Brasil (+55) está bloqueado nas configurações do Firebase. Em Authentication > Settings > SMS region policy, libere o Brasil (+55) na lista de regiões permitidas.';
      }
      return 'Este método de login não está liberado no Firebase Console. Verifique se o provedor está ativo em Login method e se o Brasil (+55) está permitido em Settings > SMS region policy.';
    }
    if (code === 'auth/billing-not-enabled') {
      return 'Para enviar SMS reais pelo Firebase Authentication, é necessário vincular uma conta de faturamento (plano Blaze) no Firebase Console ou cadastrar números de teste em Authentication > Sign-in method > Telefone.';
    }
    if (code === 'auth/unauthorized-domain') {
      return 'Este domínio não está autorizado no Firebase Console (Authentication > Settings > Authorized domains). Adicione a URL do app na lista de domínios autorizados.';
    }
    if (code === 'auth/captcha-check-failed') {
      return 'Falha na verificação reCAPTCHA para SMS. Recarregue a página e tente novamente.';
    }
    if (code === 'auth/too-many-requests') {
      return 'Muitas tentativas seguidas. Aguarde alguns minutos antes de solicitar um novo código SMS.';
    }
    if (code === 'auth/popup-closed-by-user') {
      return 'A janela de login com o Google foi fechada antes da conclusão.';
    }
    if (
      code === 'auth/invalid-credential' ||
      code === 'auth/wrong-password' ||
      code === 'auth/user-not-found'
    ) {
      return 'E-mail ou senha inválidos. Verifique os dados e tente novamente.';
    }
    if (code === 'auth/email-already-in-use') {
      return 'Este e-mail já está cadastrado. Alterne para "Entrar" para acessar sua conta.';
    }
    if (code === 'auth/weak-password') {
      return 'A senha precisa ter pelo menos 6 caracteres.';
    }
    if (code === 'auth/invalid-phone-number') {
      return 'Número de celular inválido. Use o formato internacional, ex: +5511999999999.';
    }
    if (code === 'auth/invalid-verification-code') {
      return 'Código SMS incorreto. Confira os 6 dígitos enviados ao seu celular.';
    }
    return err instanceof Error ? err.message : 'Não foi possível concluir a autenticação.';
  }

  async function handleGoogleLogin() {
    setErrorMessage(null);
    setInfoMessage(null);
    setLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setErrorMessage(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  }

  async function handleEmailSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMessage(null);
    setInfoMessage(null);
    setLoading(true);
    try {
      if (emailMode === 'register') {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        if (name.trim()) {
          await updateProfile(cred.user, { displayName: name.trim() });
        }
        try {
          await sendEmailVerification(cred.user);
          setInfoMessage('Conta criada. Enviamos um link de confirmação para o seu e-mail.');
        } catch {
          // verification email optional if rate limited
        }
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      }
    } catch (err) {
      setErrorMessage(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  }



  async function handleSendPasswordReset(e: React.FormEvent) {
    e.preventDefault();
    const targetEmail = resetEmail.trim() || email.trim();
    if (!targetEmail) {
      setResetError('Por favor, digite seu e-mail para receber o link de recuperação.');
      return;
    }
    setResetLoading(true);
    setResetError(null);
    setResetStatus(null);
    try {
      await sendPasswordResetEmail(auth, targetEmail);
      setResetStatus(`Enviamos um e-mail de redefinição para ${targetEmail}. Verifique sua caixa de entrada e a pasta de spam.`);
    } catch (err) {
      setResetError(mapAuthError(err));
    } finally {
      setResetLoading(false);
    }
  }

  return (
    <div className="relative min-h-screen w-full bg-[#0B1520] text-white flex flex-col justify-between">
      {/* Top Cerulean Accent Strip (matches reference PC top bar) */}
      <div className="relative z-30 h-2 w-full bg-[#066294] shrink-0" />

      {/* Main Split Layout: Left Workshop Photo on PC, Right Dark Login Panel */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0 relative">
        {/* Left Full-bleed Workshop Photo (Desktop PC) */}
        <div className="hidden lg:block flex-1 relative overflow-hidden bg-[#07131D]">
          <img
            src={HERO_WORKSHOP_IMAGE}
            alt="Estação industrial de equipamentos de proteção individual"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-transparent via-black/10 to-black/35 pointer-events-none" />

          {/* Floating Industrial Safety Badge */}
          <div className="absolute bottom-6 left-6 z-10 hidden xl:flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-black/60 backdrop-blur-md border border-white/10 text-xs text-slate-200">
            <ShieldCheck className="w-4 h-4 text-[#60B6E5]" />
            <span>Gestão Digital de EPIs • Norma Regulamentadora NR-6</span>
          </div>
        </div>

        {/* Mobile Background Fallback (< lg) */}
        <div className="lg:hidden fixed inset-0 z-0 pointer-events-none">
          <img
            src={HERO_WORKSHOP_IMAGE}
            alt="Estação industrial de equipamentos de proteção individual"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#0B1520]/55 via-[#0B1520]/65 to-[#071018]/80 backdrop-blur-[1px]" />
        </div>

        {/* Right Docked Panel on PC / Centered Card on Mobile */}
        <main className="w-full lg:w-[500px] xl:w-[540px] shrink-0 bg-[#0B1520]/60 lg:bg-[#0B1520] lg:border-l border-white/5 px-4 sm:px-8 lg:px-10 py-7 lg:py-10 flex flex-col justify-between z-10 relative lg:overflow-y-auto">
          {/* Top Brand + Auth Content */}
          <div className="w-full max-w-lg sm:max-w-xl mx-auto lg:max-w-none my-auto py-2 space-y-6">
            <div className="text-center space-y-2 flex flex-col items-center">
              <div className="w-12 h-12 rounded-2xl bg-[#066294]/20 border border-[#066294]/50 flex items-center justify-center shadow-inner">
                <ShieldCheck className="w-6 h-6 text-[#60B6E5]" />
              </div>
              <div>
                <h1 className="text-3xl sm:text-4xl lg:text-[2.6rem] font-extrabold tracking-tight text-white font-display">
                  MEU EPI
                </h1>
                <p className="text-xs text-slate-400 mt-0.5">
                  Controle de solicitações e retiradas de EPI
                </p>
              </div>
            </div>

            {pendingInviteId && (
              <div className="p-3.5 rounded-xl bg-[#066294]/30 border border-[#066294] flex items-start gap-2.5 text-xs">
                <CheckCircle2 className="w-4 h-4 text-[#60B6E5] shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-white">Link de acesso ao setor detectado</p>
                  <p className="text-slate-300 mt-0.5 leading-relaxed">
                    Entre abaixo para vincular sua conta diretamente ao setor.
                  </p>
                </div>
              </div>
            )}

            {/* Auth Method Switcher */}
            <div className="grid grid-cols-2 gap-1 p-1 rounded-full bg-[#182531] border border-[#27384A]">
              <button
                type="button"
                onClick={() => {
                  setTab('email');
                  setErrorMessage(null);
                  setInfoMessage(null);
                }}
                className={`py-2 text-xs font-semibold rounded-full transition-colors whitespace-nowrap ${
                  tab === 'email'
                    ? 'bg-[#066294] text-white shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                E-mail
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('google');
                  setErrorMessage(null);
                  setInfoMessage(null);
                }}
                className={`py-2 text-xs font-semibold rounded-full transition-colors whitespace-nowrap ${
                  tab === 'google'
                    ? 'bg-[#066294] text-white shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Google
              </button>
            </div>

            {errorMessage && (
              <div className="p-3.5 rounded-xl bg-red-500/20 border border-red-400/40 text-xs text-red-100 leading-relaxed">
                {errorMessage}
              </div>
            )}

            {infoMessage && (
              <div className="p-3.5 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-xs text-emerald-100 leading-relaxed">
                {infoMessage}
              </div>
            )}

            {/* E-mail / Senha Tab */}
            {tab === 'email' && (
              <form onSubmit={handleEmailSubmit} className="space-y-4">
                {emailMode === 'register' && (
                  <fieldset className="border border-[#263749] focus-within:border-[#066294] rounded-xl px-4 pb-2.5 pt-0.5 transition-colors">
                    <legend className="px-1.5 text-[11px] font-medium text-slate-300">
                      Nome completo
                    </legend>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={100}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Insira seu nome completo"
                      className="w-full bg-transparent text-sm text-white placeholder-slate-500 focus:outline-none"
                    />
                  </fieldset>
                )}

                <fieldset className="border border-[#263749] focus-within:border-[#066294] rounded-xl px-4 pb-2.5 pt-0.5 transition-colors">
                  <legend className="px-1.5 text-[11px] font-medium text-slate-300">
                    E-mail corporativo ou pessoal
                  </legend>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Insira seu e-mail"
                    className="w-full bg-transparent text-sm text-white placeholder-slate-500 focus:outline-none"
                  />
                </fieldset>

                <fieldset className="border border-[#263749] focus-within:border-[#066294] rounded-xl px-4 pb-2.5 pt-0.5 transition-colors">
                  <legend className="px-1.5 text-[11px] font-medium text-slate-300">
                    Senha
                  </legend>
                  <div className="flex items-center gap-2">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full bg-transparent text-sm text-white placeholder-slate-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                      className="text-slate-400 hover:text-white p-0.5 transition-colors shrink-0"
                    >
                      {showPassword ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4 text-slate-400" />}
                    </button>
                  </div>
                </fieldset>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-5 text-xs font-bold uppercase tracking-wider text-white bg-[#066294] hover:bg-[#0774AD] disabled:opacity-60 rounded-xl transition-colors shadow-sm"
                >
                  <span>
                    {loading
                      ? 'PROCESSANDO...'
                      : emailMode === 'register'
                        ? 'CADASTRAR NO SISTEMA'
                        : 'ENTRAR NO SISTEMA'}
                  </span>
                  {!loading && <ArrowRight className="w-4 h-4" />}
                </button>

                <div className="text-center pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEmailMode(emailMode === 'login' ? 'register' : 'login');
                      setErrorMessage(null);
                    }}
                    className="text-xs text-slate-300 hover:text-white underline underline-offset-4 transition-colors"
                  >
                    {emailMode === 'login'
                      ? 'Primeiro acesso por e-mail? Criar conta'
                      : 'Já possui cadastro? Fazer login'}
                  </button>
                </div>
              </form>
            )}

            {/* Google Tab */}
            {tab === 'google' && (
              <div className="space-y-4">
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleGoogleLogin}
                  className="w-full inline-flex items-center justify-center gap-2.5 py-3.5 px-5 text-xs font-bold uppercase tracking-wider text-white bg-[#066294] hover:bg-[#0774AD] disabled:opacity-60 rounded-xl transition-colors shadow-sm"
                >
                  <ShieldCheck className="w-4 h-4" />
                  {loading ? 'CONECTANDO...' : 'CONTINUAR COM GOOGLE'}
                </button>
                <p className="text-xs text-slate-400 text-center leading-relaxed">
                  Após entrar, cadastre um setor como Responsável ou acesse o link do setor para solicitar EPIs.
                </p>
              </div>
            )}
            <div className="pt-2">
              <PWAInstallButton variant="auth" />
            </div>
          </div>

          {/* Bottom Card Quick Access */}
          <div className="w-full max-w-lg sm:max-w-xl mx-auto lg:max-w-none text-center space-y-1 pt-6 text-xs text-slate-400 border-t border-white/5 mt-4">
            <p>Dificuldades para acessar?</p>
            <button
              type="button"
              onClick={() => {
                setResetEmail(email);
                setResetError(null);
                setResetStatus(null);
                setHelpModalOpen(true);
              }}
              className="text-slate-200 font-semibold hover:text-[#60B6E5] transition-colors underline underline-offset-2"
            >
              Contate o Responsável/Almoxarifado
            </button>
            <p className="text-[11px] text-slate-500 font-mono pt-1">v1.0.0</p>
          </div>
        </main>
      </div>

      {/* Rodapé no Modelo Solicitado (Estilo Instagram/Meta, visível exclusivamente no PC) */}
      <footer className="hidden lg:block relative z-30 w-full bg-[#071018] py-7 px-4 text-center shrink-0 border-t border-white/5">
        <div className="max-w-3xl mx-auto space-y-3">
          {/* Somente as informações originais do sistema */}
          <nav aria-label="Links do rodapé" className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[12px] text-slate-400">
            <button
              type="button"
              onClick={() => {
                setResetEmail(email);
                setResetError(null);
                setResetStatus(null);
                setHelpModalOpen(true);
              }}
              className="hover:underline hover:text-slate-200 transition-colors cursor-pointer"
            >
              Suporte Responsável
            </button>
            <button
              type="button"
              onClick={() => {
                setResetEmail(email);
                setResetError(null);
                setResetStatus(null);
                setHelpModalOpen(true);
              }}
              className="hover:underline hover:text-slate-200 transition-colors cursor-pointer"
            >
              Almoxarifado
            </button>
            <button
              type="button"
              onClick={() => setTermsModalOpen(true)}
              className="hover:underline hover:text-slate-200 transition-colors cursor-pointer"
            >
              Norma Regulamentadora NR-6 (MTE)
            </button>
            <button
              type="button"
              onClick={() => setTermsModalOpen(true)}
              className="hover:underline hover:text-slate-200 transition-colors cursor-pointer"
            >
              Normas & Privacidade
            </button>
            <button
              type="button"
              onClick={() => {
                setResetEmail(email);
                setResetError(null);
                setResetStatus(null);
                setHelpModalOpen(true);
              }}
              className="hover:underline hover:text-slate-200 transition-colors cursor-pointer"
            >
              Dificuldades para acessar?
            </button>
          </nav>

          {/* Linha Inferior: Idioma + Copyright + Versão */}
          <div className="flex flex-wrap items-center justify-center gap-3.5 text-[12px] text-slate-400 pt-1">
            <div className="relative inline-block text-left">
              <button
                type="button"
                onClick={() => setLangMenuOpen((prev) => !prev)}
                className="inline-flex items-center gap-1 hover:text-slate-200 transition-colors cursor-pointer select-none"
              >
                <span>{selectedLang}</span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              </button>

              {langMenuOpen && (
                <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-44 rounded-xl bg-[#0E1A26] border border-[#273B4E] shadow-2xl py-1 z-50 text-xs text-left">
                  {['Português (Brasil)', 'English', 'Español'].map((lang) => (
                    <button
                      key={lang}
                      type="button"
                      onClick={() => {
                        setSelectedLang(lang);
                        setLangMenuOpen(false);
                      }}
                      className={`w-full text-left px-3.5 py-2 transition-colors cursor-pointer ${
                        selectedLang === lang
                          ? 'text-[#60B6E5] font-semibold bg-white/5'
                          : 'text-slate-300 hover:text-white hover:bg-white/5'
                      }`}
                    >
                      {lang}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <span>•</span>
            <span>© {new Date().getFullYear()} MEU EPI</span>
            <span>•</span>
            <span className="font-mono text-[11px] text-slate-400">v1.0.0</span>
          </div>
        </div>
      </footer>

      {/* Modal de Suporte Responsável & Almoxarifado */}
      {helpModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-[#0E1A26] border border-[#273B4E] rounded-2xl shadow-2xl p-6 space-y-5 text-white relative max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#066294]/30 border border-[#066294] flex items-center justify-center shrink-0">
                  <HelpCircle className="w-5 h-5 text-[#60B6E5]" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-white">Suporte do Responsável & Almoxarifado</h2>
                  <p className="text-xs text-slate-400">MEU EPI • Central de Ajuda ao Usuário</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setHelpModalOpen(false)}
                className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4 text-xs text-slate-300">
              {/* Card 1: Como vincular seu acesso */}
              <div className="p-4 rounded-xl bg-[#142332] border border-[#213548] space-y-2">
                <div className="flex items-center gap-2 font-semibold text-white">
                  <UserCheck className="w-4 h-4 text-[#60B6E5]" />
                  <span>Primeiro Acesso ou Mudança de Setor</span>
                </div>
                <p className="leading-relaxed text-slate-300">
                  Para vincular sua conta ao seu setor de trabalho, solicite ao Responsável pelo setor o <strong>Link de Convite</strong> ou a leitura do <strong>QR Code</strong>.
                </p>
              </div>

              {/* Card 2: Redefinição de Senha */}
              <div className="p-4 rounded-xl bg-[#142332] border border-[#213548] space-y-3">
                <div className="flex items-center gap-2 font-semibold text-white">
                  <KeyRound className="w-4 h-4 text-[#60B6E5]" />
                  <span>Esqueci minha senha de e-mail</span>
                </div>
                <p className="leading-relaxed text-slate-300">
                  Digite seu e-mail cadastrado abaixo para receber o link de redefinição imediato:
                </p>

                <form onSubmit={handleSendPasswordReset} className="space-y-2.5">
                  <div className="flex items-center gap-2">
                    <input
                      type="email"
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                      placeholder="seu.email@empresa.com"
                      className="flex-1 bg-[#0A141E] border border-[#273B4E] rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-[#066294]"
                    />
                    <button
                      type="submit"
                      disabled={resetLoading}
                      className="px-4 py-2.5 rounded-xl bg-[#066294] hover:bg-[#0774AD] disabled:opacity-60 text-white font-semibold text-xs whitespace-nowrap transition-colors"
                    >
                      {resetLoading ? 'Enviando...' : 'Enviar Link'}
                    </button>
                  </div>

                  {resetStatus && (
                    <p className="text-emerald-400 text-xs flex items-center gap-1.5 pt-1">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      {resetStatus}
                    </p>
                  )}
                  {resetError && (
                    <p className="text-red-400 text-xs pt-1">{resetError}</p>
                  )}
                </form>
              </div>

              {/* Card 3: Contatos Oficiais */}
              <div className="p-4 rounded-xl bg-[#142332] border border-[#213548] space-y-3">
                <div className="flex items-center gap-2 font-semibold text-white">
                  <Clock className="w-4 h-4 text-[#60B6E5]" />
                  <span>Canais de Atendimento do Almoxarifado</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-slate-300 text-xs">
                  <div className="p-2.5 rounded-lg bg-[#0B1520] border border-[#1A2C3D] flex items-center gap-2.5">
                    <Clock className="w-4 h-4 text-[#60B6E5] shrink-0" />
                    <div>
                      <p className="text-slate-400 text-[11px]">Horário de Atendimento</p>
                      <p className="font-semibold text-white mt-0.5">07:00 às 16:45 (Seg a Sex)</p>
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#0B1520] border border-[#1A2C3D] flex items-center gap-2.5">
                    <Phone className="w-4 h-4 text-[#60B6E5] shrink-0" />
                    <div>
                      <p className="text-slate-400 text-[11px]">Ramais</p>
                      <p className="font-semibold text-white mt-0.5">3616-5213</p>
                    </div>
                  </div>
                </div>

                <a
                  href="https://wa.me/?text=Ol%C3%A1%20equipe%20do%20Respons%C3%A1vel%2C%20preciso%20de%20ajuda%20com%20meu%20acesso%20ao%20sistema%20MEU%20EPI."
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-emerald-600/30 hover:bg-emerald-600/40 border border-emerald-500/50 text-emerald-300 font-semibold text-xs transition-colors"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>Falar com o Plantão do Responsável no WhatsApp</span>
                  <ExternalLink className="w-3.5 h-3.5 opacity-80" />
                </a>
              </div>
            </div>

            <div className="pt-2 text-right">
              <button
                type="button"
                onClick={() => setHelpModalOpen(false)}
                className="px-5 py-2 rounded-xl bg-[#1B2A3A] hover:bg-[#25394E] text-slate-200 text-xs font-semibold transition-colors"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Normas Regulamentadoras NR-6 & Privacidade */}
      {termsModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-[#0E1A26] border border-[#273B4E] rounded-2xl shadow-2xl p-6 space-y-5 text-white relative max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#066294]/30 border border-[#066294] flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5 text-[#60B6E5]" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-white">Norma Regulamentadora NR-6 & LGPD</h2>
                  <p className="text-xs text-slate-400">Segurança, Saúde no Trabalho e Privacidade</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTermsModalOpen(false)}
                className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3.5 text-xs text-slate-300 leading-relaxed">
              <div className="p-4 rounded-xl bg-[#142332] border border-[#213548] space-y-1.5">
                <p className="font-semibold text-white">1. Conformidade com a NR-6 (MTE / Portaria 4.018/2022)</p>
                <p>
                  O fornecimento de Equipamentos de Proteção Individual (EPI) é obrigatório e gratuito para o empregado. O sistema MEU EPI realiza a emissão digital da ficha de entrega de EPI com registro de data, hora e Certificado de Aprovação (CA) válido.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-[#142332] border border-[#213548] space-y-1.5">
                <p className="font-semibold text-white">2. Responsabilidades do Trabalhador (Item 6.7)</p>
                <p>
                  O colaborador deve utilizar o EPI exclusivamente para a finalidade destinada, responsabilizar-se pela sua guarda e conservação e comunicar imediatamente ao Almoxarifado qualquer dano ou perda para substituição.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-[#142332] border border-[#213548] space-y-1.5">
                <p className="font-semibold text-white">3. Proteção de Dados Pessoais (LGPD)</p>
                <p>
                  Seus dados cadastrais, cargo, setor e histórico de retiradas são armazenados sob criptografia e tratados estritamente para o cumprimento de obrigações legais de saúde e segurança do trabalho, auditorias internas e gestão de almoxarifado.
                </p>
              </div>
            </div>

            <div className="pt-2 text-right">
              <button
                type="button"
                onClick={() => setTermsModalOpen(false)}
                className="px-5 py-2 rounded-xl bg-[#066294] hover:bg-[#0774AD] text-white text-xs font-semibold transition-colors"
              >
                Entendi
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
