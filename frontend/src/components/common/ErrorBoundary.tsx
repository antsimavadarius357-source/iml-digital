import React, { Component, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw, Home, Loader2 } from 'lucide-react';
import { isChunkLoadError, reloadOnceForChunkUpdate } from '../../lib/chunkRecovery';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
  isUpdating: boolean;
}

export default class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
    isUpdating: false,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error, isUpdating: isChunkLoadError(error) };
  }

  public componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('ErrorBoundary a intercepté une erreur :', error, errorInfo);
    if (isChunkLoadError(error)) {
      const reloading = reloadOnceForChunkUpdate();
      if (!reloading && this.state.isUpdating) {
        this.setState({ isUpdating: false });
      }
    }
  }

  private handleReset = () => {
    this.setState({ hasError: false, error: null, isUpdating: false });
    window.location.reload();
  };

  private handleGoHome = () => {
    this.setState({ hasError: false, error: null, isUpdating: false });
    window.location.href = '/tableau-de-bord';
  };

  public render() {
    if (this.state.hasError) {
      if (this.state.isUpdating) {
        return (
          <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
            <div className="max-w-sm w-full bg-white rounded-2xl border border-slate-200 shadow-lg p-8 text-center">
              <Loader2 className="size-8 animate-spin text-[#23c3b1] mx-auto mb-4" />
              <h1 className="text-lg font-bold text-slate-800 mb-1">
                Mise à jour de l&apos;application en cours...
              </h1>
              <p className="text-xs text-slate-500">
                Actualisation automatique vers la dernière version d&apos;IML Digit.
              </p>
            </div>
          </div>
        );
      }

      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 shadow-xl p-8 text-center animate-in fade-in zoom-in-95 duration-200">
            <div className="size-16 rounded-2xl bg-rose-50 text-rose-500 flex items-center justify-center mx-auto mb-5 shadow-sm">
              <AlertTriangle className="size-8" />
            </div>

            <h1 className="text-xl font-bold text-slate-800 mb-2">
              Une anomalie d'affichage est survenue
            </h1>

            <p className="text-sm text-slate-600 mb-6 leading-relaxed">
              L'application a rencontré une interruption inattendue. Vous pouvez recharger la page ou revenir au tableau de bord.
            </p>

            {this.state.error && (
              <div className="mb-6 p-3 bg-slate-50 border border-slate-200 rounded-lg text-left overflow-auto max-h-32 text-xs font-mono text-slate-700">
                {this.state.error.message}
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <button
                type="button"
                onClick={this.handleReset}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#23c3b1] text-white font-semibold text-sm hover:bg-[#1fb3a2] transition-colors shadow-sm"
              >
                <RotateCcw className="size-4" />
                Recharger la page
              </button>

              <button
                type="button"
                onClick={this.handleGoHome}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-slate-100 text-slate-700 font-semibold text-sm hover:bg-slate-200 transition-colors"
              >
                <Home className="size-4" />
                Tableau de bord
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
