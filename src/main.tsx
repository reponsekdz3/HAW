import { Component, type ErrorInfo, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { FirebaseProvider } from './firebase/FirebaseProvider.tsx';
import './index.css';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class AppErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error.message || 'Unexpected error.' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('HAW Runtime Error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="w-full h-full flex items-center justify-center bg-[#060f19] text-[#eaf7ff] p-6">
          <div className="war-panel rounded-md max-w-md w-full p-6 text-center space-y-4">
            <h1 className="font-display text-2xl font-bold text-[#ff5c77]">Command Interrupted</h1>
            <p className="text-xs text-[#9eb9cc] break-words">{this.state.message}</p>
            <button
              onClick={() => window.location.reload()}
              className="war-btn-primary px-5 py-2 rounded text-xs font-bold uppercase tracking-wider"
            >
              Reload Command
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <FirebaseProvider>
      <App />
    </FirebaseProvider>
  </AppErrorBoundary>
);
