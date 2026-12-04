import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let readable = error.message || 'Ocorreu um erro inesperado na aplicação.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string; path?: string; operationType?: string };
      if (parsed.error) {
        if (parsed.error.includes('Quota exceeded')) {
          readable =
            'Limite diário de leitura gratuita do Firestore atingido. A cota é redefinida no dia seguinte.';
        } else if (parsed.error.includes('permission') || parsed.error.includes('PERMISSION_DENIED')) {
          readable = `Acesso bloqueado pelas regras de segurança (${parsed.operationType ?? 'operação'} em ${parsed.path ?? 'recurso'}). Verifique se seu perfil está ativo na organização.`;
        } else {
          readable = parsed.error;
        }
      }
    } catch {
      // keep standard error message
    }
    return { hasError: true, message: readable };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F4F8FB] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#E6EEF5] rounded-2xl p-6 space-y-4 shadow-[0_2px_12px_-4px_rgba(15,36,56,0.04)]">
            <div className="flex items-center gap-3 text-[#EC734E]">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h2 className="text-lg font-semibold text-[#0F2438]">
                Não foi possível concluir a operação
              </h2>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#066294] rounded-xl hover:bg-[#05527C] transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw className="w-4 h-4" />
              Recarregar aplicação
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
