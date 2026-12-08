import React from 'react';

/**
 * Catches render errors in a view so a single bad payload cannot blank the whole
 * application. Without this, any thrown error unmounts the tree and the user
 * sees an empty page with no explanation.
 */
export default class ErrorBoundary extends React.Component<
  { children: React.ReactNode; resetKey?: unknown },
  { error: Error | null }
> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error('[view error]', error);
  }

  componentDidUpdate(prev: { resetKey?: unknown }) {
    // Switching tabs clears the failure rather than trapping the user.
    if (this.state.error && prev.resetKey !== this.props.resetKey) {
      this.setState({ error: null });
    }
  }

  render() {
    if (this.state.error) {
      return (
        <div className="notice err" role="alert" style={{ maxWidth: 620 }}>
          <strong>This view failed to render.</strong>
          <div className="small" style={{ marginTop: 6 }}>
            {this.state.error.message}
          </div>
          <div className="tiny faint" style={{ marginTop: 8 }}>
            Other tabs still work. Switch tabs, or refresh to try again.
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
