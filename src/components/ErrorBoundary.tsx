import { Component, ErrorInfo, ReactNode } from "react";

type Props = {
  children: ReactNode;
  // Shown instead of the reload message: for a part the page can do without
  fallback?: ReactNode;
  onError?: () => void;
};
type State = { failed: boolean };

// A lazy chunk that fails to load (flaky network, or a deploy replaced the
// hashed files under an open tab) would otherwise leave a blank page
class ErrorBoundary extends Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Failed to render", error, info.componentStack);
    this.props.onError?.();
  }

  render() {
    if (!this.state.failed) return this.props.children;
    if (this.props.fallback !== undefined) return this.props.fallback;
    return (
      <div className="error-fallback" role="alert">
        <p>Something went wrong while loading the page.</p>
        <button type="button" onClick={() => window.location.reload()}>
          Reload
        </button>
      </div>
    );
  }
}

export default ErrorBoundary;
