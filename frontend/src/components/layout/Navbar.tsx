import React, { useEffect, useState } from 'react';
import { Layers, History, Home } from 'lucide-react';
import { api } from '../../services/api';

interface NavbarProps {
  onOpenHistory?: () => void;
  onGoHome?: () => void;
  hasActiveRepo?: boolean;
  activeRepoName?: string;
  recentCount?: number;
}

export const Navbar: React.FC<NavbarProps> = ({
  onOpenHistory,
  onGoHome,
  hasActiveRepo = false,
  activeRepoName,
  recentCount = 0,
}) => {
  const [isHealthy, setIsHealthy] = useState<boolean | null>(null);

  useEffect(() => {
    let isMounted = true;
    api
      .checkHealth()
      .then((data) => {
        if (isMounted) setIsHealthy(data.status === 'ok');
      })
      .catch(() => {
        if (isMounted) setIsHealthy(false);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#0B0F19]/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={onGoHome}
            className="flex items-center gap-3 text-left group focus:outline-none"
            title="Return to RepoLens Home"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-tr from-purple-600 via-indigo-600 to-cyan-400 p-[1px] shadow-lg shadow-purple-500/20 group-hover:scale-105 transition-transform">
              <div className="flex h-full w-full items-center justify-center rounded-[11px] bg-slate-950">
                <Layers className="h-5 w-5 text-cyan-400" />
              </div>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xl font-bold tracking-tight text-white">RepoLens</span>
                <span className="rounded-full border border-purple-500/30 bg-purple-500/10 px-2 py-0.5 text-[10px] font-medium tracking-wide text-purple-300">
                  AI Analyzer
                </span>
              </div>
              <p className="text-xs text-slate-400 hidden sm:block">Understand Any Codebase. Instantly.</p>
            </div>
          </button>

          {hasActiveRepo && activeRepoName && (
            <div className="hidden md:flex items-center gap-2 pl-4 ml-2 border-l border-slate-800 text-xs">
              <span className="text-slate-500">Workspace:</span>
              <span className="font-mono font-semibold text-cyan-300 truncate max-w-[220px]">
                {activeRepoName}
              </span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2.5">
          {hasActiveRepo && onGoHome && (
            <button
              onClick={onGoHome}
              className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/80 px-3 py-1.5 text-xs font-medium text-slate-300 transition-all hover:border-slate-700 hover:bg-slate-800 hover:text-white"
            >
              <Home className="h-3.5 w-3.5 text-cyan-400" />
              <span className="hidden sm:inline">Home</span>
            </button>
          )}

          {/* Health Badge */}
          <div className="flex items-center gap-2 rounded-full border border-slate-800 bg-slate-900/60 px-3 py-1 text-xs text-slate-300">
            <span
              className={`h-2 w-2 rounded-full ${
                isHealthy === true
                  ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.6)]'
                  : isHealthy === false
                  ? 'bg-rose-500'
                  : 'bg-amber-400 animate-ping'
              }`}
            />
            <span className="hidden sm:inline font-mono">
              {isHealthy === true ? 'API Active' : isHealthy === false ? 'API Offline' : 'Checking...'}
            </span>
          </div>

          {/* Recent Repos Button */}
          {onOpenHistory && (
            <button
              onClick={onOpenHistory}
              className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/80 px-3 py-1.5 text-xs font-medium text-slate-300 transition-all hover:border-slate-700 hover:bg-slate-800 hover:text-white"
            >
              <History className="h-3.5 w-3.5 text-purple-400" />
              <span>History</span>
              {recentCount > 0 && (
                <span className="ml-0.5 rounded-full bg-purple-900/60 px-1.5 py-0.2 text-[10px] text-purple-300">
                  {recentCount}
                </span>
              )}
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
