import React from 'react';
import {
  Layers,
  Network,
  FileCode,
  Terminal,
  ArrowUpRight,
  Sparkles,
  BarChart3,
  Clock,
  Star,
} from 'lucide-react';
import { Repository } from '../../types/api';

interface EmptyStateProps {
  onSelectSample: (url: string) => void;
  recentRepos?: Repository[];
  onSelectRecent?: (repo: Repository) => void;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  onSelectSample,
  recentRepos = [],
  onSelectRecent,
}) => {
  const features = [
    {
      title: 'Multi-Language Static Intelligence',
      description:
        'Analyzes Python AST and JS/TS/Go/Rust/Config structures to extract classes, inheritance, functions, complexity, and entry points.',
      icon: Terminal,
      color: 'text-purple-400',
    },
    {
      title: 'Interactive Dependency Graph',
      description:
        'Visualizes internal module connections and circular dependencies with React Flow zoom, pan, neighborhood focus, and node inspection.',
      icon: Network,
      color: 'text-cyan-400',
    },
    {
      title: 'Syntax-Highlighted Code Explorer',
      description:
        'Browse hierarchical directories, inspect file responsibilities, jump to symbol definitions, and trace cross-file imports.',
      icon: FileCode,
      color: 'text-emerald-400',
    },
    {
      title: 'Architecture & Complexity Insights',
      description:
        'Charts language distribution, core hub modules, cyclomatic complexity hotspots, and external dependency footprints.',
      icon: BarChart3,
      color: 'text-amber-400',
    },
    {
      title: 'Grounded AI Repository Assistant',
      description:
        'Ask architecture or code-level questions grounded directly in retrieved AST symbols, dependency edges, and source files.',
      icon: Sparkles,
      color: 'text-indigo-400',
    },
  ];

  const completedRecents = recentRepos.filter((r) => r.status === 'completed').slice(0, 4);

  return (
    <div className="py-8 space-y-12">
      <div className="mx-auto max-w-3xl text-center">
        <div className="inline-flex items-center gap-2 rounded-full border border-purple-500/30 bg-purple-500/10 px-3 py-1 text-xs font-medium text-purple-300 mb-5">
          <Layers className="h-3.5 w-3.5 text-cyan-400" />
          AI-Powered Code Intelligence Platform
        </div>

        <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-5xl">
          Understand Any GitHub Codebase.{' '}
          <span className="bg-gradient-to-r from-purple-400 via-indigo-300 to-cyan-400 bg-clip-text text-transparent">
            Instantly.
          </span>
        </h1>

        <p className="mt-4 text-sm leading-relaxed text-slate-400 max-w-2xl mx-auto">
          Paste any public GitHub repository URL above to map its architecture, inspect functions and class hierarchies, visualize dependencies, and ask grounded AI questions without cloning manually.
        </p>

        {/* Quick-try buttons */}
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          {[
            { label: 'psf/requests', url: 'https://github.com/psf/requests' },
            { label: 'pallets/flask', url: 'https://github.com/pallets/flask' },
            { label: 'tiangolo/fastapi', url: 'https://github.com/tiangolo/fastapi' },
          ].map((sample) => (
            <button
              key={sample.label}
              onClick={() => onSelectSample(sample.url)}
              className="flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900/80 px-4 py-2.5 text-xs font-semibold text-slate-200 transition-all hover:border-purple-500 hover:bg-slate-800 hover:text-white"
            >
              <span>Analyze {sample.label}</span>
              <ArrowUpRight className="h-3.5 w-3.5 text-purple-400" />
            </button>
          ))}
        </div>
      </div>

      {/* Recently Analyzed Repositories Quick Resume */}
      {completedRecents.length > 0 && onSelectRecent && (
        <section className="mx-auto max-w-5xl">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-cyan-400" />
              Recently Analyzed Repositories
            </h2>
            <span className="text-[11px] text-slate-500">Click to resume cached dashboard</span>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {completedRecents.map((repo) => (
              <button
                key={repo.id}
                onClick={() => onSelectRecent(repo)}
                className="group rounded-xl border border-slate-800 bg-slate-900/60 p-4 text-left transition-all hover:border-purple-500/50 hover:bg-slate-900"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-semibold text-white group-hover:text-cyan-300">
                    {repo.owner}/{repo.name}
                  </span>
                  <ArrowUpRight className="h-3.5 w-3.5 text-slate-500 group-hover:text-purple-400 flex-shrink-0" />
                </div>
                <p className="mt-1 line-clamp-2 text-xs text-slate-400 min-h-[32px]">
                  {repo.description || 'No description available'}
                </p>
                <div className="mt-3 flex items-center justify-between text-[11px] text-slate-500 font-mono">
                  <span className="flex items-center gap-1">
                    <Star className="h-3 w-3 text-amber-400" />
                    {repo.stars_count.toLocaleString()}
                  </span>
                  <span>{repo.analyzed_files_count || repo.python_files} files</span>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Feature Highlights Grid */}
      <div className="grid grid-cols-1 gap-5 text-left sm:grid-cols-2 lg:grid-cols-5 max-w-6xl mx-auto">
        {features.map((feat) => {
          const Icon = feat.icon;
          return (
            <div
              key={feat.title}
              className="rounded-2xl border border-slate-800/80 bg-slate-900/40 p-5 backdrop-blur-sm transition-all hover:border-slate-700 hover:bg-slate-900/70"
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-800 border border-slate-700/60 mb-3.5">
                <Icon className={`h-4 w-4 ${feat.color}`} />
              </div>
              <h3 className="text-sm font-semibold text-white mb-1.5">{feat.title}</h3>
              <p className="text-xs leading-relaxed text-slate-400">{feat.description}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
};
