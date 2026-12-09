import { Component, type ErrorInfo, type ReactNode } from 'react';
import { EmptyState, Icons } from '../ui';
import { logger } from '../../lib/logger';
import styles from './ErrorBoundary.module.css';

interface Props {
  /** `page` sits inside the shell around the routed page; `app` wraps everything. */
  scope: 'page' | 'app';
  /** A new value clears the error and renders the children again, e.g. the route path. */
  resetKey?: unknown;
  children: ReactNode;
}

const COPY = {
  page: {
    title: 'This page could not be shown',
    description: 'Open another page from the sidebar, or reload the app.',
  },
  app: {
    title: 'LoomAssist could not be shown',
    description: 'Reload the app to start it again.',
  },
};

/** Shows a short message with a Reload button in place of a tree that failed to render. */
export class ErrorBoundary extends Component<Props, { error: Error | null }> {
  state = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    logger.error('Render error', {
      scope: this.props.scope,
      message: error.message,
      stack: error.stack,
      componentStack: info.componentStack,
    });
  }

  componentDidUpdate(prev: Props) {
    if (this.state.error && !Object.is(prev.resetKey, this.props.resetKey)) this.setState({ error: null });
  }

  render() {
    if (!this.state.error) return this.props.children;
    const { scope } = this.props;
    const message = (
      <EmptyState
        icon={Icons.alertCircle}
        title={COPY[scope].title}
        description={COPY[scope].description}
        action={{ label: 'Reload', onClick: () => window.location.reload() }}
      />
    );
    return scope === 'app' ? <div className={styles.app}>{message}</div> : message;
  }
}
