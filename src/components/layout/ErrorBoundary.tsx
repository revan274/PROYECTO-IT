import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCcw } from 'lucide-react';
import { Button } from '../ui/Button';

interface Props {
  children?: ReactNode;
  fallback?: ReactNode;
  onReset?: () => void;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('ErrorBoundary caught an error:', error, errorInfo);
  }

  private handleReset = () => {
    this.setState({ hasError: false, error: null });
    if (this.props.onReset) {
      this.props.onReset();
    } else {
      window.location.reload();
    }
  };

  public render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      return (
        <div className="min-h-[400px] w-full flex flex-col items-center justify-center p-8 text-text bg-surface-sunken rounded-(--radius-card) border border-critical-soft dark:border-critical/30">
          <div className="w-16 h-16 bg-critical-soft rounded-full flex items-center justify-center mb-6">
            <AlertTriangle className="w-8 h-8 text-critical" />
          </div>
          <h2 className="text-xl font-semibold mb-3">Ocurrió un error inesperado</h2>
          <p className="text-text-muted text-center max-w-md mb-8">
            {this.state.error?.message || 'La aplicación encontró un problema de renderizado. Por favor recarga la página.'}
          </p>
          <Button
            variant="danger"
            size="bare"
            onClick={this.handleReset}
            className="flex items-center gap-2 px-6 py-3"
          >
            <RefreshCcw size={18} />
            Recargar vista
          </Button>
        </div>
      );
    }

    return this.props.children;
  }
}
