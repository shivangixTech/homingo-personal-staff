import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

/** Catches render errors so one broken page never blanks the whole app. */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Page crashed', error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div role="alert" className="mx-auto max-w-lg rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center dark:border-rose-500/30 dark:bg-rose-950/30">
        <h2 className="text-base font-bold text-rose-800 dark:text-rose-200">Something went wrong on this page</h2>
        <p className="mt-2 text-xs text-rose-700 dark:text-rose-300">
          No action was taken. You can reload the page or go back to the dashboard.
        </p>
        <pre className="mt-3 max-h-24 overflow-auto rounded bg-white/70 p-2 text-left text-[10px] text-rose-700 dark:bg-black/30 dark:text-rose-300">
          {this.state.error.message}
        </pre>
        <div className="mt-4 flex justify-center gap-2">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 cursor-pointer"
          >
            Reload
          </button>
          <button
            type="button"
            onClick={() => this.setState({ error: null })}
            className="rounded-xl border border-rose-300 px-4 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:text-rose-200 cursor-pointer"
          >
            Try again
          </button>
        </div>
      </div>
    );
  }
}
