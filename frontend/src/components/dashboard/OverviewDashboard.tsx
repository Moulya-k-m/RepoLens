import React from 'react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Play,
  Settings,
  Network,
  Sparkles,
  BarChart3,
  FolderTree,
  AlertTriangle,
  ArrowUpRight,
} from 'lucide-react';
import { Repository, RepositoryInsights, RepositoryStatistics } from '../../types/api';

interface OverviewDashboardProps {
  repository: Repository;
  stats: RepositoryStatistics;
  insights: RepositoryInsights | null;
  onOpenFileByPath: (path: string) => void;
  onSwitchTab: (tab: 'explorer' | 'graph' | 'insights' | 'assistant') => void;
}

const CHART_COLORS = ['#8B5CF6', '#06B6D4', '#10B981', '#F59E0B', '#EC4899', '#6366F1', '#14B8A6'];

export const OverviewDashboard: React.FC<OverviewDashboardProps> = ({
  stats,
  insights,
  onOpenFileByPath,
  onSwitchTab,
}) => {
  const languages = insights?.languages || [];
  const directories = insights?.directory_summary?.slice(0, 8) || [];
  const entryPoints = insights?.entry_points || [];
  const configFiles = insights?.config_files || [];
  const circularCount = insights?.circular_dependencies?.length || 0;
  const hubs = insights?.hub_modules?.most_imported?.slice(0, 5) || [];

  return (
    <div className="space-y-6">
      {/* Quick Actions Banner */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <button
          onClick={() => onSwitchTab('graph')}
          className="flex items-center justify-between rounded-xl border border-cyan-500/20 bg-slate-900/60 p-4 text-left transition-all hover:border-cyan-500/50 hover:bg-slate-900"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/10 text-cyan-400">
              <Network className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-semibold text-white">Dependency Graph</div>
              <div className="text-xs text-slate-400">
                {stats.internal_dependencies} internal module links
              </div>
            </div>
          </div>
          <ArrowUpRight className="h-4 w-4 text-slate-500" />
        </button>

        <button
          onClick={() => onSwitchTab('insights')}
          className="flex items-center justify-between rounded-xl border border-purple-500/20 bg-slate-900/60 p-4 text-left transition-all hover:border-purple-500/50 hover:bg-slate-900"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-500/10 text-purple-400">
              <BarChart3 className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-semibold text-white">Code Insights</div>
              <div className="text-xs text-slate-400">
                {circularCount > 0 ? `${circularCount} circular cycle(s) flagged` : 'Complexity & hub metrics'}
              </div>
            </div>
          </div>
          <ArrowUpRight className="h-4 w-4 text-slate-500" />
        </button>

        <button
          onClick={() => onSwitchTab('assistant')}
          className="flex items-center justify-between rounded-xl border border-indigo-500/20 bg-slate-900/60 p-4 text-left transition-all hover:border-indigo-500/50 hover:bg-slate-900"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-400">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-semibold text-white">AI Repository Assistant</div>
              <div className="text-xs text-slate-400">Ask grounded architecture questions</div>
            </div>
          </div>
          <ArrowUpRight className="h-4 w-4 text-slate-500" />
        </button>
      </div>

      {/* Truncation / Cycle Notice if applicable */}
      {insights?.tree_truncated && (
        <div className="flex items-center gap-3 rounded-xl border border-amber-500/30 bg-amber-950/20 px-4 py-3 text-xs text-amber-200">
          <AlertTriangle className="h-4 w-4 flex-shrink-0 text-amber-400" />
          <span>
            Large repository detected ({insights.total_repo_files.toLocaleString()} total files). RepoLens indexed the highest-priority {stats.analyzed_files_count ?? stats.python_files} source and configuration files within configured analysis limits.
          </span>
        </div>
      )}

      {/* Charts Row: Languages + Top Directories */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Language Breakdown */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 shadow-xl">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-white">Language Distribution</h3>
              <p className="text-xs text-slate-400">Share of analyzed lines of code across languages</p>
            </div>
          </div>

          {languages.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500">No language breakdown available</div>
          ) : (
            <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-2">
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={languages.slice(0, 7)}
                      dataKey="lines"
                      nameKey="language"
                      cx="50%"
                      cy="50%"
                      innerRadius={45}
                      outerRadius={78}
                      paddingAngle={2}
                    >
                      {languages.slice(0, 7).map((entry, idx) => (
                        <Cell key={entry.language} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0F172A',
                        borderColor: '#1E293B',
                        borderRadius: '0.75rem',
                        fontSize: '12px',
                        color: '#F8FAFC',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="space-y-2">
                {languages.slice(0, 7).map((lang, idx) => (
                  <div key={lang.language} className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-2.5 w-2.5 rounded-full flex-shrink-0"
                        style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                      />
                      <span className="truncate font-medium text-slate-200">{lang.language}</span>
                      <span className="text-[11px] text-slate-500">({lang.files} files)</span>
                    </div>
                    <span className="font-mono text-slate-300">{lang.percentage}%</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Directory Breakdown */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 shadow-xl">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                <FolderTree className="h-4 w-4 text-cyan-400" />
                Top-Level Directory Footprint
              </h3>
              <p className="text-xs text-slate-400">Analyzed files per top-level folder</p>
            </div>
          </div>

          {directories.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500">No directory metrics available</div>
          ) : (
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={directories} layout="vertical" margin={{ left: 10, right: 20 }}>
                  <XAxis type="number" stroke="#64748B" fontSize={11} />
                  <YAxis
                    dataKey="directory"
                    type="category"
                    width={95}
                    stroke="#94A3B8"
                    fontSize={11}
                    tickFormatter={(v: string) => (v.length > 13 ? `${v.slice(0, 12)}…` : v)}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0F172A',
                      borderColor: '#1E293B',
                      borderRadius: '0.75rem',
                      fontSize: '12px',
                      color: '#F8FAFC',
                    }}
                  />
                  <Bar dataKey="files" name="Files" fill="#06B6D4" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Entry Points, Config Files, and Core Hub Modules */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Entry Points */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 shadow-xl">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2 mb-3">
            <Play className="h-4 w-4 text-emerald-400" />
            Detected Entry Points
          </h3>
          {entryPoints.length === 0 ? (
            <p className="text-xs text-slate-500">
              No explicit main entry point detected (likely a library package). Check core hub modules.
            </p>
          ) : (
            <div className="space-y-2">
              {entryPoints.slice(0, 6).map((ep) => (
                <button
                  key={ep.path}
                  onClick={() => onOpenFileByPath(ep.path)}
                  className="w-full rounded-xl border border-slate-800 bg-slate-950/60 p-2.5 text-left transition-colors hover:border-emerald-500/40 hover:bg-slate-900"
                >
                  <div className="font-mono text-xs font-medium text-emerald-300 truncate">{ep.path}</div>
                  <div className="mt-0.5 text-[11px] text-slate-400">{ep.reason}</div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Important Config Files */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 shadow-xl">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2 mb-3">
            <Settings className="h-4 w-4 text-amber-400" />
            Configuration & Docs
          </h3>
          {configFiles.length === 0 ? (
            <p className="text-xs text-slate-500">No configuration files indexed.</p>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {configFiles.slice(0, 8).map((cf) => (
                <button
                  key={cf.path}
                  onClick={() => onOpenFileByPath(cf.path)}
                  className="flex w-full items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2 text-left transition-colors hover:border-amber-500/40 hover:bg-slate-900"
                >
                  <span className="font-mono text-xs text-slate-200 truncate">{cf.path}</span>
                  <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-amber-300 flex-shrink-0 ml-2">
                    {cf.language}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Core Hub Modules */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 shadow-xl">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2 mb-3">
            <Network className="h-4 w-4 text-purple-400" />
            Core Hub Modules
          </h3>
          {hubs.length === 0 ? (
            <p className="text-xs text-slate-500">No internal module import hubs detected.</p>
          ) : (
            <div className="space-y-2">
              {hubs.map((hub) => (
                <button
                  key={hub.path}
                  onClick={() => onOpenFileByPath(hub.path)}
                  className="flex w-full items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2 text-left transition-colors hover:border-purple-500/40 hover:bg-slate-900"
                >
                  <span className="font-mono text-xs text-purple-300 truncate pr-2">{hub.path}</span>
                  <span className="rounded bg-purple-500/10 border border-purple-500/20 px-1.5 py-0.5 text-[10px] font-mono text-purple-200 flex-shrink-0">
                    {hub.in_degree} imports in
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
