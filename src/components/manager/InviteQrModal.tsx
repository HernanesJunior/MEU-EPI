import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Download, MessageCircle, Printer, QrCode, X } from 'lucide-react';
import type { InviteToken, Organization } from '../../types/epi';

interface InviteQrModalProps {
  invite: InviteToken;
  org: Organization;
  inviteUrl: string;
  onClose: () => void;
}

export function InviteQrModal({ invite, org, inviteUrl, onClose }: InviteQrModalProps) {
  const [svgString, setSvgString] = useState<string>('');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    QRCode.toString(inviteUrl, {
      type: 'svg',
      margin: 2,
      color: {
        dark: '#0F2438',
        light: '#FFFFFF',
      },
    })
      .then((svg) => {
        if (active) setSvgString(svg);
      })
      .catch(() => {
        if (active) setSvgString('');
      });

    QRCode.toDataURL(inviteUrl, {
      width: 512,
      margin: 2,
      color: {
        dark: '#0F2438',
        light: '#FFFFFF',
      },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });

    return () => {
      active = false;
    };
  }, [inviteUrl]);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  }

  function handleDownloadPng() {
    if (!qrDataUrl) return;
    const link = document.createElement('a');
    link.href = qrDataUrl;
    link.download = `convite-epi-${invite.id}.png`;
    link.click();
  }

  function handlePrint() {
    window.print();
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0F2438]/50 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-modal-title"
    >
      <div className="bg-white border border-[#E6EEF5] rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-[#EEF4F8] pb-3">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-full bg-[#FDF0EB] text-[#EC734E] flex items-center justify-center shrink-0">
              <QrCode className="w-4 h-4" />
            </span>
            <div>
              <h3 id="qr-modal-title" className="text-sm font-semibold text-[#0F2438]">
                Link de Convite por QR Code
              </h3>
              <p className="text-[11px] text-slate-500">
                {org.name} · {invite.sector}
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Fechar janela"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-[#0F2438]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* QR Code Container */}
        <div className="flex flex-col items-center justify-center bg-[#F4F8FB] border border-[#E6EEF5] rounded-2xl p-4 space-y-3">
          {svgString ? (
            <div
              className="w-48 h-48 rounded-xl bg-white p-2 border border-[#E6EEF5] flex items-center justify-center [&>svg]:w-full [&>svg]:h-full"
              dangerouslySetInnerHTML={{ __html: svgString }}
            />
          ) : qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt={`QR Code do setor ${invite.sector}`}
              className="w-48 h-48 rounded-xl bg-white p-2 border border-[#E6EEF5]"
            />
          ) : (
            <div className="w-48 h-48 rounded-xl bg-white border border-[#E6EEF5] flex items-center justify-center text-xs text-slate-400">
              Gerando QR Code...
            </div>
          )}

          <div className="text-center space-y-0.5">
            <p className="text-xs font-semibold text-[#0F2438]">
              {invite.role === 'manager' ? 'Perfil: Responsável' : 'Perfil: Colaborador'}
            </p>
            <p className="text-[11px] font-mono tabular-nums text-slate-500">{invite.id}</p>
            <p className="text-[11px] text-slate-500 max-w-xs leading-relaxed">
              Link fixo para vários colaboradores entrarem diretamente no setor sem expirar. Só deixa de funcionar se for apagado.
            </p>
          </div>
        </div>

        {/* Explicit Copy Link Box */}
        <div className="space-y-1">
          <label className="block text-xs font-medium text-slate-700">Link de convite</label>
          <div className="flex items-center gap-2">
            <input
              type="text"
              readOnly
              value={inviteUrl}
              className="w-full px-3 py-2 text-xs font-mono bg-[#F4F8FB] border border-[#D8E5F0] rounded-xl text-slate-700 select-all focus:outline-none"
            />
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="px-3 py-2 text-xs font-semibold text-white bg-[#066294] hover:bg-[#05527C] rounded-xl shrink-0 transition-colors"
            >
              {copied ? 'Copiado!' : 'Copiar'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 pt-1">
          <button
            type="button"
            disabled={!qrDataUrl && !svgString}
            onClick={handleDownloadPng}
            className="inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-semibold text-white bg-[#066294] hover:bg-[#05527C] disabled:opacity-50 rounded-xl transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Baixar PNG
          </button>

          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-semibold text-[#066294] bg-[#EAF4FA] hover:bg-[#DCEEF8] rounded-xl transition-colors whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            Imprimir
          </button>

          <a
            href={`https://wa.me/?text=${encodeURIComponent(
              `Link do setor para solicitar EPIs na ${org.name} (${invite.sector}): ${inviteUrl}`
            )}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-xl transition-colors whitespace-nowrap"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            WhatsApp
          </a>
        </div>
      </div>
    </div>
  );
}
