import React from 'react';
import { X, Star, FileCode, Clock, ChevronRight, Trash2 } from 'lucide-react';
import { Repository } from '../../types/api';

interface RecentRepositoriesProps {
  repositories: Repository[];
  onSelect: (repo: Repository) => void;
  onDelete?: (repoId: number) => void;
  onClose: () => void;
}

export const RecentRepositories: React.FC<RecentRepositoriesProps> = ({
  repositories,
  onSelect,
  onDelete,
  onClose,
}) => {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm animate-fade-in">
      <div className="relative w-full max-w-2xl rounded-2xl border border-slate-800 bg-[#0B0F19] p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 pb-4">
          <div>
            <h3 className="text-base font-bold text-white">Analysis History</h3>
            <p className="text-xs text-slate-400">Repositories previously analyzed and persisted in SQLite</p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 max-h-[440px] overflow-y-auto space-y-2 pr-1">
          {repositories.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">
              No repositories analyzed yet
            </div>
          ) : (
            repositories.map((repo) => (
              <div
                key={repo.id}
                className="flex items-center gap-2 rounded-xl border border-slate-800/80 bg-slate-900/60 p-3.5 transition-all hover:border-purple-500/50 hover:bg-slate-900"
              >
                <button
                  onClick={() => {
                    onSelect(repo);
                    onClose();
                  }}
                  className="flex flex-1 items-center justify-between text-left min-w-0"
                >
                  <div className="space-y-1 min-w-0 pr-4">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="truncate font-semibold text-sm text-white">
                        {repo.owner} / {repo.name}
                      </span>
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-cyan-400 font-mono">
                        {repo.default_branch}
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                          repo.status === 'completed'
                            ? 'bg-emerald-500/10 text-emerald-400'
                            : repo.status === 'failed'
                            ? 'bg-rose-500/10 text-rose-400'
                            : 'bg-amber-500/10 text-amber-400'
                        }`}
                      >
                        {repo.status}
                      </span>
                    </div>

                    <p className="truncate text-xs text-slate-400">
                      {repo.description || 'No description'}
                    </p>

                    <div className="flex items-center gap-3 text-[11px] text-slate-500">
                      <span className="flex items-center gap-1">
                        <Star className="h-3 w-3 text-amber-400" />
                        {repo.stars_count.toLocaleString()}
                      </span>
                      <span className="flex items-center gap-1 font-mono">
                        <FileCode className="h-3 w-3 text-purple-400" />
                        {repo.analyzed_files_count || repo.python_files} files
                      </span>
                      <span className="flex items-center gap-1">
                        <Clock className="h-3 w-3 text-slate-400" />
                        {new Date(repo.created_at).toLocaleDateString()}
                      </span>
                    </div>
                  </div>

                  <ChevronRight className="h-4 w-4 text-slate-500 flex-shrink-0" />
                </button>

                {onDelete && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onDelete(repo.id);
                    }}
                    className="rounded-lg p-2 text-slate-500 hover:bg-rose-950/50 hover:text-rose-400 transition-colors"
                    title="Delete from history"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
