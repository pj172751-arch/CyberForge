import React from 'react';
import { ArrowsClockwise, WarningCircle } from '@phosphor-icons/react';

export class AppErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      message: error?.message ? String(error.message) : 'Unexpected workspace render error.',
    };
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }
    return (
      <div className="min-h-[100dvh] w-full bg-[#F3EFE6] text-[#111317] flex items-center justify-center p-6 font-sans">
        <section
          role="alert"
          className="w-full max-w-md bg-[#FAF8F3] border border-[#C81E1E]/35 rounded-lg overflow-hidden"
        >
          <div className="px-6 py-4 border-b border-[#111317]/15 flex items-center gap-3">
            <div className="w-9 h-9 rounded-md bg-[#C81E1E]/10 border border-[#C81E1E]/35 flex items-center justify-center text-[#C81E1E] shrink-0">
              <WarningCircle className="w-5 h-5" weight="bold" />
            </div>
            <div>
              <h1 className="text-base font-bold text-[#111317]">Workspace Interrupted</h1>
              <p className="text-xs font-mono text-[#B91C1C]">Recoverable render fault</p>
            </div>
          </div>
          <div className="px-6 py-4 space-y-3">
            <p className="text-sm text-[#1C1F26] leading-relaxed">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#111317] hover:bg-[#1C1F26] text-[#FAF8F3] text-sm font-semibold transition-colors"
            >
              <ArrowsClockwise className="w-4 h-4" weight="bold" />
              <span>Reload Workspace</span>
            </button>
          </div>
        </section>
      </div>
    );
  }
}

export default AppErrorBoundary;
