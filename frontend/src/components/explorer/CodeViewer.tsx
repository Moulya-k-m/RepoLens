import React, { useEffect, useRef, useState } from 'react';
import {
  Copy,
  Check,
  FileCode,
  Hash,
  HardDrive,
  ArrowRight,
  ArrowLeft,
  Sparkles,
  Activity,
} from 'lucide-react';
import { FileDetail } from '../../types/api';
import { highlightCodeLine } from '../../utils/syntaxHighlight';

interface CodeViewerProps {
  file: FileDetail | null;
  isLoading?: boolean;
  highlightedLine?: number | null;
  onNavigateFileById?: (fileId: number) => void;
  onAskAIAboutFile?: (filePath: string) => void;
}

export const CodeViewer: React.FC<CodeViewerProps> = ({
  file,
  isLoading = false,
  highlightedLine = null,
  onNavigateFileById,
  onAskAIAboutFile,
}) => {
  const [copied, setCopied] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const lineRefs = useRef<Record<number, HTMLTableRowElement | null>>({});

  useEffect(() => {
    if (!highlightedLine) return;
    const rowEl = lineRefs.current[highlightedLine];
    const containerEl = scrollContainerRef.current;
    if (rowEl && containerEl) {
      const targetTop = Math.max(0, rowEl.offsetTop - containerEl.clientHeight / 2);
      containerEl.scrollTo({ top: targetTop, behavior: 'smooth' });
    }
  }, [highlightedLine, file?.id]);

  if (isLoading) {
    return (
      <div className="flex h-full min-h-[400px] flex-col items-center justify-center rounded-2xl border border-slate-800 bg-slate-900/60 p-8 text-center text-slate-500">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-purple-500 border-t-transparent" />
        <p className="mt-3 text-xs">Loading file content and symbols...</p>
      </div>
    );
  }

  if (!file) {
    return (
      <div className="flex h-full min-h-[400px] flex-col items-center justify-center rounded-2xl border border-slate-800 bg-slate-900/60 p-8 text-center text-slate-500">
        <FileCode className="h-10 w-10 text-slate-700 mb-2" />
        <p className="text-sm font-medium text-slate-400">No file selected</p>
        <p className="mt-1 text-xs text-slate-600">
          Select a file from the explorer to preview its syntax-highlighted source code
        </p>
      </div>
    );
  }

  const lines = file.content ? file.content.split('\n') : [];

  const handleCopyCode = async () => {
    if (!file.content) return;
    try {
      await navigator.clipboard.writeText(file.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    return `${(bytes / 1024).toFixed(1)} KB`;
  };

  const importsInternal = file.imports_internal || [];
  const importedBy = file.imported_by || [];

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-950/90 shadow-2xl">
      {/* File Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 bg-slate-900/80 px-4 py-2.5">
        <div className="flex items-center gap-2 overflow-hidden min-w-0">
          <FileCode className="h-4 w-4 flex-shrink-0 text-cyan-400" />
          <span className="truncate font-mono text-xs font-medium text-slate-200">{file.path}</span>
          {file.role && (
            <span className="rounded-full border border-purple-500/30 bg-purple-500/10 px-2 py-0.5 text-[10px] font-medium text-purple-300 flex-shrink-0">
              {file.role}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2.5 text-xs text-slate-400">
          <span className="flex items-center gap-1 font-mono text-[11px] text-slate-500">
            <Hash className="h-3 w-3" />
            {lines.length} lines
          </span>

          <span className="flex items-center gap-1 font-mono text-[11px] text-slate-500">
            <HardDrive className="h-3 w-3" />
            {formatFileSize(file.size)}
          </span>

          {file.complexity && file.complexity > 1 && (
            <span
              className="flex items-center gap-1 font-mono text-[11px] text-amber-400"
              title="Estimated cyclomatic complexity"
            >
              <Activity className="h-3 w-3" />
              C:{file.complexity}
            </span>
          )}

          {onAskAIAboutFile && (
            <button
              onClick={() => onAskAIAboutFile(file.path)}
              className="flex items-center gap-1 rounded-md border border-purple-500/40 bg-purple-500/15 px-2 py-1 text-[11px] text-purple-300 transition-colors hover:bg-purple-500/25 hover:text-white"
              title="Ask AI Assistant about this file"
            >
              <Sparkles className="h-3 w-3" />
              <span>Ask AI</span>
            </button>
          )}

          <button
            onClick={handleCopyCode}
            className="flex items-center gap-1 rounded-md border border-slate-700/60 bg-slate-800 px-2 py-1 text-[11px] text-slate-300 transition-colors hover:border-slate-600 hover:text-white"
            title="Copy source code"
          >
            {copied ? (
              <>
                <Check className="h-3 w-3 text-emerald-400" />
                <span className="text-emerald-400">Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3 w-3" />
                <span>Copy</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* File Responsibility & Cross-File Navigation Strip */}
      {(file.summary || importsInternal.length > 0 || importedBy.length > 0) && (
        <div className="border-b border-slate-800/80 bg-slate-900/40 px-4 py-2 space-y-1.5 text-[11px]">
          {file.summary && <p className="text-slate-400 leading-relaxed">{file.summary}</p>}
          {(importsInternal.length > 0 || importedBy.length > 0) && (
            <div className="flex flex-wrap items-center gap-3">
              {importsInternal.length > 0 && (
                <div className="flex flex-wrap items-center gap-1">
                  <span className="flex items-center gap-1 text-slate-500 font-medium">
                    <ArrowRight className="h-3 w-3 text-cyan-400" />
                    Imports:
                  </span>
                  {importsInternal.slice(0, 6).map((rel) => (
                    <button
                      key={rel.id}
                      onClick={() => onNavigateFileById && onNavigateFileById(rel.id)}
                      className="rounded border border-slate-700/80 bg-slate-800/80 px-1.5 py-0.5 font-mono text-[10px] text-cyan-300 hover:border-cyan-500/60 hover:text-white transition-colors"
                      title={rel.path}
                    >
                      {rel.name}
                    </button>
                  ))}
                </div>
              )}

              {importedBy.length > 0 && (
                <div className="flex flex-wrap items-center gap-1">
                  <span className="flex items-center gap-1 text-slate-500 font-medium">
                    <ArrowLeft className="h-3 w-3 text-purple-400" />
                    Used by:
                  </span>
                  {importedBy.slice(0, 6).map((rel) => (
                    <button
                      key={rel.id}
                      onClick={() => onNavigateFileById && onNavigateFileById(rel.id)}
                      className="rounded border border-slate-700/80 bg-slate-800/80 px-1.5 py-0.5 font-mono text-[10px] text-purple-300 hover:border-purple-500/60 hover:text-white transition-colors"
                      title={rel.path}
                    >
                      {rel.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Code Viewer Body */}
      <div ref={scrollContainerRef} className="relative flex-1 overflow-auto bg-[#0B0F19] p-2 font-mono text-xs leading-relaxed">
        {lines.length === 0 ? (
          <div className="p-8 text-center text-slate-600">File is empty</div>
        ) : (
          <table className="w-full border-collapse">
            <tbody>
              {lines.map((line, idx) => {
                const lineNum = idx + 1;
                const isHighlighted = highlightedLine === lineNum;
                return (
                  <tr
                    key={lineNum}
                    ref={(el) => {
                      lineRefs.current[lineNum] = el;
                    }}
                    className={
                      isHighlighted
                        ? 'bg-purple-500/20 ring-1 ring-inset ring-purple-500/40'
                        : 'hover:bg-slate-900/60 transition-colors'
                    }
                  >
                    <td className="w-12 select-none pr-4 text-right font-mono text-[11px] text-slate-600">
                      {lineNum}
                    </td>
                    <td className="whitespace-pre font-mono text-slate-200">
                      {highlightCodeLine(line, file.language)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
