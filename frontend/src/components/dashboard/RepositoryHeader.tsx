import React from 'react';
import {
  Star,
  GitFork,
  AlertCircle,
  ExternalLink,
  GitBranch,
  Code2,
  CheckCircle2,
  RefreshCw,
} from 'lucide-react';
import { Repository } from '../../types/api';

interface RepositoryHeaderProps {
  repository: Repository;
  onReanalyze?: () => void;
  isReanalyzing?: boolean;
}

export const RepositoryHeader: React.FC<RepositoryHeaderProps> = ({
  repository,
  onReanalyze,
  isReanalyzing = false,
}) => {
  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 shadow-xl backdrop-blur-md">
      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
              <span className="text-slate-400 font-normal">{repository.owner} /</span>
              <span className="bg-gradient-to-r from-purple-400 via-indigo-300 to-cyan-400 bg-clip-text text-transparent">
                {repository.name}
              </span>
            </h1>

            <a
              href={repository.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-300 transition-colors text-xs"
              title="Open in GitHub"
            >
              <ExternalLink className="h-3.5 w-3.5" />
            </a>

            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-400">
              <CheckCircle2 className="h-3 w-3" />
              {repository.status === 'completed' ? 'Indexed' : repository.status}
            </span>

            {onReanalyze && (
              <button
                onClick={onReanalyze}
                disabled={isReanalyzing}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-800/70 px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:border-purple-500/60 hover:text-white transition-colors disabled:opacity-50"
                title="Re-fetch and re-analyze from GitHub"
              >
                <RefreshCw className={`h-3 w-3 ${isReanalyzing ? 'animate-spin' : ''}`} />
                Re-analyze
              </button>
            )}
          </div>

          <p className="max-w-3xl text-sm leading-relaxed text-slate-300">
            {repository.description || 'No description provided by the repository.'}
          </p>
        </div>

        {/* Metadata badges */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {repository.language && (
            <div className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-800/60 px-3 py-1.5 text-slate-300">
              <Code2 className="h-3.5 w-3.5 text-cyan-400" />
              <span>{repository.language}</span>
            </div>
          )}

          <div className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-800/60 px-3 py-1.5 text-slate-300">
            <GitBranch className="h-3.5 w-3.5 text-purple-400" />
            <span className="font-mono">{repository.default_branch}</span>
          </div>

          <div className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-800/60 px-3 py-1.5 text-amber-300">
            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
            <span>{repository.stars_count.toLocaleString()}</span>
          </div>

          <div className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-800/60 px-3 py-1.5 text-slate-400">
            <GitFork className="h-3.5 w-3.5 text-slate-400" />
            <span>{repository.forks_count.toLocaleString()}</span>
          </div>

          {repository.open_issues_count > 0 && (
            <div className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-800/60 px-3 py-1.5 text-slate-400">
              <AlertCircle className="h-3.5 w-3.5 text-slate-400" />
              <span>{repository.open_issues_count.toLocaleString()} issues</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
