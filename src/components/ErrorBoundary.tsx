import { Component, type ErrorInfo, type ReactNode } from 'react';
import { RefreshCw, ShieldAlert } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('ATENNTO ErrorBoundary capturó un fallo de renderizado:', error, info);
  }

  handleReload = () => {
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[100dvh] bg-[#F8F9FA] flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden">
            <div className="h-2 bg-gradient-to-r from-[#6B1724] via-[#1D3557] to-[#1B4332]" />
            <div className="p-6 sm:p-8 text-center space-y-5">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-rose-50 border border-[#6B1724]/20 flex items-center justify-center text-[#6B1724]">
                <ShieldAlert className="w-7 h-7" aria-hidden="true" />
              </div>
              <div className="space-y-2">
                <p className="text-xs font-bold uppercase tracking-wide text-[#1B4332]">
                  ATENNTO · Cisneros, Antioquia
                </p>
                <h1 className="font-display text-xl font-bold text-[#1D3557]">
                  Ocurrió un inconveniente inesperado
                </h1>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Detectamos un fallo temporal al mostrar esta pantalla. Tus datos y
                  pedidos en el servidor permanecen seguros.
                </p>
              </div>
              <button
                type="button"
                onClick={this.handleReload}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#6B1724] hover:bg-[#58121D] text-white text-sm font-bold transition-colors min-h-[46px]"
              >
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
                <span>Recargar ATENNTO</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
