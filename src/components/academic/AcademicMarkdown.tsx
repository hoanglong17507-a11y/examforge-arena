'use client';

import React, { useMemo } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import { AlertCircle, Pencil } from 'lucide-react';
import { MathErrorBoundary } from '@/components/academic/MathErrorBoundary';
import {
  hasLikelyUnbalancedLatex,
  sanitizeLatexMarkdown,
} from '@/lib/math/latexSanitizer';

interface AcademicMarkdownProps {
  content: string;
  className?: string;
  onQuickEdit?: () => void;
  showWarningBadge?: boolean;
}

export function AcademicMarkdown({
  content,
  className = '',
  onQuickEdit,
  showWarningBadge = true,
}: AcademicMarkdownProps) {
  const { normalized, hasWarning } = useMemo(() => {
    const unbalanced = hasLikelyUnbalancedLatex(content);
    const sanitized = sanitizeLatexMarkdown(content);
    return {
      normalized: sanitized,
      hasWarning: unbalanced,
    };
  }, [content]);

  return (
    <MathErrorBoundary
      rawSource={content}
      resetKey={normalized}
      onQuickEdit={onQuickEdit}
    >
      <div className={`academic-markdown max-w-full min-w-0 break-words text-slate-100 ${className}`}>
        <ReactMarkdown
          remarkPlugins={[remarkGfm, remarkMath]}
          rehypePlugins={[
            [
              rehypeKatex,
              {
                throwOnError: false,
                strict: 'ignore',
                errorColor: '#FFBE0B',
              },
            ],
          ]}
          components={{
            p: ({ children }) => (
              <p className="mb-2.5 leading-relaxed last:mb-0">{children}</p>
            ),
            h1: ({ children }) => (
              <h1 className="mb-2 mt-3 text-lg font-bold text-white">
                {children}
              </h1>
            ),
            h2: ({ children }) => (
              <h2 className="mb-2 mt-3 text-base font-bold text-slate-100">
                {children}
              </h2>
            ),
            h3: ({ children }) => (
              <h3 className="mb-1.5 mt-2 text-sm font-semibold text-sky-300">
                {children}
              </h3>
            ),
            ul: ({ children }) => (
              <ul className="mb-2.5 list-disc space-y-1 pl-5 text-slate-200">
                {children}
              </ul>
            ),
            ol: ({ children }) => (
              <ol className="mb-2.5 list-decimal space-y-1 pl-5 text-slate-200">
                {children}
              </ol>
            ),
            strong: ({ children }) => (
              <strong className="font-semibold text-white">{children}</strong>
            ),
            code: ({ children, className: codeClass }) => {
              const isBlock = Boolean(codeClass);
              if (isBlock) {
                return (
                  <code className="font-mono text-xs text-emerald-300">
                    {children}
                  </code>
                );
              }
              return (
                <code className="rounded bg-[#1C2742] px-1.5 py-0.5 font-mono text-[0.85em] text-sky-300">
                  {children}
                </code>
              );
            },
            pre: ({ children }) => (
              <pre className="my-2.5 max-w-full overflow-x-auto rounded-xl border border-slate-700/60 bg-[#0B1020] p-3 text-xs leading-relaxed">
                {children}
              </pre>
            ),
            table: ({ children }) => (
              <div className="my-3 max-w-full overflow-x-auto rounded-xl border border-slate-700/70">
                <table className="min-w-full border-collapse text-left text-xs">
                  {children}
                </table>
              </div>
            ),
            thead: ({ children }) => (
              <thead className="bg-[#1C2742] text-slate-200">{children}</thead>
            ),
            th: ({ children }) => (
              <th className="border-b border-slate-700 px-3 py-2 font-semibold">
                {children}
              </th>
            ),
            td: ({ children }) => (
              <td className="border-b border-slate-800/80 px-3 py-2 text-slate-300">
                {children}
              </td>
            ),
            blockquote: ({ children }) => (
              <blockquote className="my-2.5 border-l-2 border-sky-400/70 bg-sky-950/20 px-3 py-2 text-slate-200">
                {children}
              </blockquote>
            ),
          }}
        >
          {normalized}
        </ReactMarkdown>

        {showWarningBadge && hasWarning ? (
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/35 bg-amber-500/10 px-2.5 py-1.5 text-xs text-amber-300">
            <span className="inline-flex items-center gap-1.5">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              Phát hiện dấu ngoặc LaTeX chưa khớp — đã bật chế độ hiển thị an toàn
            </span>
            {onQuickEdit ? (
              <button
                type="button"
                onClick={onQuickEdit}
                className="inline-flex items-center gap-1 rounded bg-amber-500/20 px-2 py-0.5 font-medium text-amber-200 hover:bg-amber-500/30"
              >
                <Pencil className="h-3 w-3" />
                Sửa (E)
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </MathErrorBoundary>
  );
}
