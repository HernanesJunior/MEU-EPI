import { useEffect, useState } from 'react';
import { Check, Copy, Download, MoreVertical, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'sidebar' | 'auth';
}

export function PWAInstallButton({ variant = 'header' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [inIframe, setInIframe] = useState(false);

  useEffect(() => {
    try {
      setInIframe(window.self !== window.top);
    } catch {
      setInIframe(true);
    }
  }, []);

  if (isInstalled) {
    return null;
  }

  const buttonStyles =
    variant === 'auth'
      ? 'w-full min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#182531] hover:bg-[#1F3142] border border-[#2C4257] rounded-xl transition-colors'
      : variant === 'sidebar'
        ? 'w-full min-h-[40px] flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-[#066294] bg-[#EAF4FA] hover:bg-[#DCEEF8] rounded-xl transition-colors whitespace-nowrap'
        : 'min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#066294] bg-[#EAF4FA] hover:bg-[#DCEEF8] border border-[#BFDFF2] rounded-xl transition-colors whitespace-nowrap shrink-0';

  async function handleActionClick() {
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) {
        setShowGuide(true);
      }
      return;
    }
    setShowGuide(true);
  }

  async function handleCopyAppUrl() {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2500);
    } catch {
      // ignore clipboard restriction
    }
  }

  const buttonLabel = isIOS ? 'Instalar no iPhone' : 'Instalar aplicativo';

  return (
    <>
      <button type="button" onClick={() => void handleActionClick()} className={buttonStyles}>
        {isIOS ? (
          <Smartphone className="w-3.5 h-3.5 shrink-0" />
        ) : (
          <Download className="w-3.5 h-3.5 shrink-0" />
        )}
        <span>{buttonLabel}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F2438]/55 backdrop-blur-[1px] p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-guide-title"
        >
          <div className="w-full max-w-sm rounded-2xl bg-white border border-[#E6EEF5] p-5 shadow-xl space-y-4 text-left text-[#0F2438]">
            <div className="flex items-start justify-between gap-3 border-b border-[#EEF4F8] pb-3">
              <div>
                <h3 id="pwa-guide-title" className="text-sm font-bold text-[#0F2438]">
                  {isIOS ? 'Instalar MEU EPI no iPhone' : 'Instalar MEU EPI no celular'}
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Adicione o ícone na tela inicial para abrir em tela cheia.
                </p>
              </div>
              <button
                type="button"
                aria-label="Fechar"
                onClick={() => setShowGuide(false)}
                className="p-1 text-slate-400 hover:text-[#0F2438]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {inIframe && (
              <div className="p-3 rounded-xl bg-[#FDF0EB] border border-[#F5C5B3] text-xs text-[#0F2438] leading-relaxed">
                Você está vendo dentro de uma prévia incorporada. Para instalar no celular, abra o link direto no navegador (Chrome no Android ou Safari no iPhone).
              </div>
            )}

            {isIOS ? (
              <ol className="space-y-2.5 text-xs text-slate-700 leading-relaxed">
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-[#EAF4FA] text-[#066294] font-bold flex items-center justify-center shrink-0">
                    1
                  </span>
                  <span>
                    Abra este endereço diretamente no <strong>Safari</strong> (não dentro do WhatsApp).
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-[#EAF4FA] text-[#066294] font-bold flex items-center justify-center shrink-0">
                    2
                  </span>
                  <span>
                    Toque no botão{' '}
                    <strong className="inline-flex items-center gap-1 text-[#0F2438]">
                      <Share className="w-3.5 h-3.5 text-[#066294]" />
                      Compartilhar
                    </strong>{' '}
                    na barra inferior do Safari.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-[#EAF4FA] text-[#066294] font-bold flex items-center justify-center shrink-0">
                    3
                  </span>
                  <span>
                    Role para baixo e toque em{' '}
                    <strong className="text-[#0F2438]">Adicionar à Tela de Início</strong>.
                  </span>
                </li>
              </ol>
            ) : (
              <ol className="space-y-2.5 text-xs text-slate-700 leading-relaxed">
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-[#EAF4FA] text-[#066294] font-bold flex items-center justify-center shrink-0">
                    1
                  </span>
                  <span>
                    Abra o link publicado no navegador <strong>Google Chrome</strong> (se abriu pelo WhatsApp, toque nos 3 pontinhos e em <strong>Abrir no Chrome</strong>).
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-[#EAF4FA] text-[#066294] font-bold flex items-center justify-center shrink-0">
                    2
                  </span>
                  <span>
                    Toque no menu{' '}
                    <strong className="inline-flex items-center gap-0.5 text-[#0F2438]">
                      <MoreVertical className="w-3.5 h-3.5 text-[#066294]" />
                      (3 pontinhos)
                    </strong>{' '}
                    no canto superior direito do Chrome.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-[#EAF4FA] text-[#066294] font-bold flex items-center justify-center shrink-0">
                    3
                  </span>
                  <span>
                    Toque em <strong className="text-[#0F2438]">Instalar aplicativo</strong> ou{' '}
                    <strong className="text-[#0F2438]">Adicionar à tela inicial</strong>.
                  </span>
                </li>
              </ol>
            )}

            <div className="flex flex-col sm:flex-row gap-2 pt-1">
              <button
                type="button"
                onClick={() => void handleCopyAppUrl()}
                className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#066294] bg-[#EAF4FA] hover:bg-[#DCEEF8] rounded-xl transition-colors"
              >
                {copiedUrl ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                {copiedUrl ? 'Link copiado!' : 'Copiar link'}
              </button>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="flex-1 min-h-[40px] rounded-xl bg-[#066294] hover:bg-[#05527C] text-xs font-semibold text-white transition-colors"
              >
                Entendi
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
