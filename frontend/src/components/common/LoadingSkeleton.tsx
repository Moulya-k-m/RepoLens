import React from 'react';
import { Loader2, CheckCircle2, Circle } from 'lucide-react';
import { RepositoryProgress } from '../../types/api';

interface LoadingSkeletonProps {
  progress?: RepositoryProgress | null;
}

const STAGES = [
  { key: 'validating', label: 'Validate URL' },
  { key: 'fetching_metadata', label: 'GitHub Metadata' },
  { key: 'fetching_tree', label: 'Scan File Tree' },
  { key: 'downloading_files', label: 'Fetch Source Files' },
  { key: 'parsing_code', label: 'Parse AST & Symbols' },
  { key: 'building_graph', label: 'Dependency Graph' },
  { key: 'computing_insights', label: 'Compute Insights' },
];

export const LoadingSkeleton: React.FC<LoadingSkeletonProps> = ({ progress }) => {
  const percent = progress?.progress_percent ?? 15;
  const currentStage = progress?.progress_stage || 'fetching_metadata';
  const currentIdx = Math.max(
    0,
    STAGES.findIndex((s) => s.key === currentStage)
  );

  return (
    <div className="space-y-6">
      {/* Live Analysis Progress Card */}
      <div className="rounded-2xl border border-purple-500/30 bg-slate-900/80 p-6 shadow-2xl backdrop-blur-md">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-500/10 border border-purple-500/30">
              <Loader2 className="h-5 w-5 animate-spin text-purple-400" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-white">Analyzing Repository Architecture</h3>
              <p className="text-xs text-slate-400">
                {progress?.progress_message ||
                  'Retrieving repository structure, parsing source code, and building dependency graph...'}
              </p>
            </div>
          </div>

          <div className="font-mono text-lg font-bold text-cyan-400">{percent}%</div>
        </div>

        {/* Progress Bar */}
        <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            className="h-full rounded-full bg-gradient-to-r from-purple-600 via-indigo-500 to-cyan-400 transition-all duration-500"
            style={{ width: `${Math.max(8, percent)}%` }}
          />
        </div>

        {/* Stage Stepper */}
        <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
          {STAGES.map((stage, idx) => {
            const isDone = idx < currentIdx || percent >= 100;
            const isActive = idx === currentIdx && percent < 100;
            return (
              <div
                key={stage.key}
                className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-[11px] transition-colors ${
                  isDone
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                    : isActive
                    ? 'border-purple-500/40 bg-purple-500/15 text-white font-medium'
                    : 'border-slate-800 bg-slate-950/50 text-slate-500'
                }`}
              >
                {isDone ? (
                  <CheckCircle2 className="h-3.5 w-3.5 flex-shrink-0 text-emerald-400" />
                ) : isActive ? (
                  <Loader2 className="h-3.5 w-3.5 flex-shrink-0 animate-spin text-purple-400" />
                ) : (
                  <Circle className="h-3.5 w-3.5 flex-shrink-0 text-slate-600" />
                )}
                <span className="truncate">{stage.label}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Metric Cards Skeleton */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[...Array(6)].map((_, i) => (
          <div key={i} className="h-24 rounded-xl border border-slate-800 bg-slate-900/60 p-4 animate-pulse">
            <div className="h-3 w-16 rounded bg-slate-800" />
            <div className="mt-3 h-6 w-12 rounded bg-slate-700" />
          </div>
        ))}
      </div>

      {/* Workspace Skeleton */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 min-h-[380px]">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 lg:col-span-4 animate-pulse">
          <div className="h-8 w-full rounded-lg bg-slate-800 mb-4" />
          <div className="space-y-2">
            {[...Array(7)].map((_, i) => (
              <div key={i} className="h-7 rounded-lg bg-slate-800/50" />
            ))}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 lg:col-span-8 animate-pulse">
          <div className="h-8 w-full rounded-lg bg-slate-800 mb-4" />
          <div className="space-y-3">
            {[...Array(10)].map((_, i) => (
              <div key={i} className="h-4 rounded bg-slate-800/40" style={{ width: `${60 + (i % 5) * 8}%` }} />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
