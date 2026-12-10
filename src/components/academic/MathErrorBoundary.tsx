'use client';

import React from 'react';
import { AlertTriangle, Pencil } from 'lucide-react';

interface MathErrorBoundaryProps {
  rawSource: string;
  resetKey?: string;
  onQuickEdit?: () => void;
  children: React.ReactNode;
}

interface MathErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class MathErrorBoundary extends React.Component<
  MathErrorBoundaryProps,
  MathErrorBoundaryState
> {
  constructor(props: MathErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): MathErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Lỗi phân tích cú pháp LaTeX/Markdown',
    };
  }

  componentDidUpdate(prevProps: MathErrorBoundaryProps): void {
    if (
      this.state.hasError &&
      (prevProps.rawSource !== this.props.rawSource ||
        prevProps.resetKey !== this.props.resetKey)
    ) {
      this.setState({ hasError: false, errorMessage: '' });
    }
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="rounded-xl border-2 border-[#18181B] bg-[#FEF9C3] p-3 text-sm text-[#18181B]">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#92400E]">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              Chế độ hiển thị dự phòng (LaTeX/Markdown lỗi cú pháp)
            </span>
            {this.props.onQuickEdit ? (
              <button
                type="button"
                onClick={this.props.onQuickEdit}
                className="inline-flex items-center gap-1 rounded-lg border-2 border-[#18181B] bg-white px-2.5 py-1 text-xs font-extrabold text-[#18181B] shadow-tactile-sm hover:bg-[#FFFDF7]"
              >
                <Pencil className="h-3 w-3" />
                Sửa nhanh công thức (E)
              </button>
            ) : null}
          </div>
          <pre className="overflow-x-auto whitespace-pre-wrap rounded-lg border border-[#18181B]/30 bg-white p-2.5 font-mono text-xs text-[#18181B]">
            {this.props.rawSource}
          </pre>
        </div>
      );
    }

    return this.props.children;
  }
}
