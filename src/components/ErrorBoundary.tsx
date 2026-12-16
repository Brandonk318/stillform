import { AlertCircle, Home, RefreshCw } from 'lucide-react';
import { Component, type ErrorInfo, type ReactNode } from 'react';

type Props = {
  children: ReactNode;
  resetKey?: string;
  onGoHome?: () => void;
};

type State = {
  hasError: boolean;
  message: string;
  prevResetKey?: string;
};

export class ErrorBoundary extends Component<Props, State> {
  public state: State = { hasError: false, message: '', prevResetKey: undefined };

  public static getDerivedStateFromError(error: Error): Partial<State> {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error interrupted this view.',
    };
  }

  public static getDerivedStateFromProps(props: Props, state: State): Partial<State> | null {
    if (props.resetKey !== state.prevResetKey) {
      return state.hasError
        ? { hasError: false, message: '', prevResetKey: props.resetKey }
        : { prevResetKey: props.resetKey };
    }
    return null;
  }

  public componentDidCatch(_error: Error, _info: ErrorInfo): void {
    // Error details are displayed cleanly in the recovery UI; no telemetry uploaded.
  }

  private handleRetry = () => {
    this.setState({ hasError: false, message: '' });
  };

  public render(): ReactNode {
    if (!this.state.hasError) return this.props.children;
    const looksLikeChunk = /dynamically imported module|loading chunk|failed to fetch|import/i.test(this.state.message);
    return (
      <section className="surface surface-pad stack-md" style={{ maxWidth: 580, margin: '48px auto', textAlign: 'center' }} role="alert">
        <div
          style={{
            width: 52,
            height: 52,
            borderRadius: '50%',
            background: 'var(--amber-soft)',
            color: 'var(--amber)',
            display: 'grid',
            placeItems: 'center',
            margin: '0 auto',
          }}
        >
          <AlertCircle size={24} aria-hidden="true" />
        </div>
        <div className="stack-sm">
          <h2>{looksLikeChunk ? 'This studio view couldn’t load' : 'Something interrupted this screen'}</h2>
          <p style={{ fontSize: '0.92rem' }}>
            {looksLikeChunk
              ? 'If you are offline, open the Offline Vault once while online and tap “Pre-cache entire app” so every page loads without a connection. Your workouts and progress are safely stored on this device.'
              : 'Your saved workouts, streaks, and journal data remain safely stored on this device.'}
          </p>
        </div>
        <div className="row" style={{ justifyContent: 'center' }}>
          <button type="button" className="btn btn-primary btn-sm" onClick={this.handleRetry}>
            <RefreshCw size={14} aria-hidden="true" /> Try again
          </button>
          {this.props.onGoHome && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                this.props.onGoHome?.();
              }}
            >
              <Home size={14} aria-hidden="true" /> Return to Today
            </button>
          )}
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => window.location.reload()}>
            Reload app
          </button>
        </div>
      </section>
    );
  }
}
