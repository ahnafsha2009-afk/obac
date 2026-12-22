import React from 'react';
import { Mountain } from 'lucide-react';

interface State {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    console.error('OBAC UI Error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-[#081711] px-6 text-center text-[#F2F7F4]">
          <Mountain className="h-10 w-10 text-[#F97316]" />
          <h1 className="mt-4 font-display text-2xl font-bold">Something went wrong</h1>
          <p className="mt-2 max-w-md text-sm text-[#A5BEB1]">
            Please reload the page to return to Notre Dame College Adventure Club.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-6 min-h-[44px] rounded-xl bg-[#F97316] px-6 py-2.5 text-sm font-semibold text-[#06120D] hover:bg-[#FB923C]"
          >
            Reload Page
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
