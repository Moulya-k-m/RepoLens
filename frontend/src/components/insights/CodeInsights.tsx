import React from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
} from 'recharts';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  GitMerge,
  Globe,
  Network,
  FlaskConical,
} from 'lucide-react';
import { RepositoryInsights } from '../../types/api';

interface CodeInsightsProps {
  insights: RepositoryInsights | null;
  isLoading: boolean;
  onOpenFileByPath: (path: string, line?: number) => void;
}

export const CodeInsights: React.FC<CodeInsightsProps> = ({
  insights,
  isLoading,
  onOpenFileByPath,
}) => {
  if (isLoading || !insights) {
    return (
      <div className="flex h-64 items-center justify-center rounded-2xl border border-slate-800 bg-slate-900/60 text-xs text-slate-400">
        Computing architectural insights...
      </div>
    );
  }

  const complexity = insights.complexity_summary || {};
  const topComplexFiles = complexity.top_complex_files || [];
  const topComplexFuncs = complexity.top_complex_functions || [];
  const circular = insights.circular_dependencies || [];
  const classRels = insights.class_relationships || [];
  const mostImported = insights.hub_modules?.most_imported || [];
  const topExternal = insights.top_external_packages || [];

  return (
    <div className="space-y-6">
      {/* Top KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Avg File Complexity</span>
            <Activity className="h-4 w-4 text-cyan-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-white">
            {complexity.average_file_complexity ?? 0}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Max file complexity: {complexity.max_file_complexity ?? 0}
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Circular Cycles</span>
            {circular.length > 0 ? (
              <AlertTriangle className="h-4 w-4 text-rose-400" />
            ) : (
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            )}
          </div>
          <div className="mt-2 text-2xl font-bold text-white">{circular.length}</div>
          <div className="mt-1 text-[11px] text-slate-500">
            {circular.length === 0 ? 'Clean acyclic module graph' : 'Import cycles detected'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Class Hierarchies</span>
            <GitMerge className="h-4 w-4 text-purple-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-white">{classRels.length}</div>
          <div className="mt-1 text-[11px] text-slate-500">Classes with base inheritance</div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Test vs Source Files</span>
            <FlaskConical className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-white">
            {insights.test_files_count} / {insights.source_files_count}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">Indexed test vs source modules</div>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Top Complex Files */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 shadow-xl">
          <h3 className="text-sm font-semibold text-white mb-1 flex items-center gap-2">
            <Activity className="h-4 w-4 text-amber-400" />
            Complexity Hotspots (Top Files)
          </h3>
          <p className="text-xs text-slate-400 mb-4">Estimated cyclomatic branch complexity per module</p>

          {topComplexFiles.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500">No complexity metrics available</div>
          ) : (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={topComplexFiles.slice(0, 8).map((f) => ({
                    name: f.path.split('/').pop() || f.path,
                    fullPath: f.path,
                    complexity: f.complexity,
                  }))}
                  layout="vertical"
                  margin={{ left: 10, right: 20 }}
                >
                  <XAxis type="number" stroke="#64748B" fontSize={11} />
                  <YAxis dataKey="name" type="category" width={115} stroke="#94A3B8" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0F172A',
                      borderColor: '#1E293B',
                      borderRadius: '0.75rem',
                      fontSize: '12px',
                      color: '#F8FAFC',
                    }}
                  />
                  <Bar dataKey="complexity" name="Complexity" fill="#8B5CF6" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Top External Packages */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 shadow-xl">
          <h3 className="text-sm font-semibold text-white mb-1 flex items-center gap-2">
            <Globe className="h-4 w-4 text-cyan-400" />
            Most Imported External & Stdlib Packages
          </h3>
          <p className="text-xs text-slate-400 mb-4">Frequency of external package imports across files</p>

          {topExternal.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500">No external imports detected</div>
          ) : (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={topExternal.slice(0, 8)} layout="vertical" margin={{ left: 10, right: 20 }}>
                  <XAxis type="number" stroke="#64748B" fontSize={11} />
                  <YAxis dataKey="name" type="category" width={115} stroke="#94A3B8" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0F172A',
                      borderColor: '#1E293B',
                      borderRadius: '0.75rem',
                      fontSize: '12px',
                      color: '#F8FAFC',
                    }}
                  />
                  <Bar dataKey="count" name="Imports" fill="#06B6D4" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Circular Dependencies + High Complexity Functions + Class Relationships */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Circular Dependencies */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 shadow-xl">
          <h3 className="text-sm font-semibold text-white mb-3 flex items-center gap-2">
            <Network className="h-4 w-4 text-rose-400" />
            Circular Dependencies
          </h3>
          {circular.length === 0 ? (
            <div className="rounded-xl border border-emerald-500/20 bg-emerald-950/20 p-4 text-xs text-emerald-300">
              No circular import cycles were detected among internal modules.
            </div>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {circular.map((cycle, idx) => (
                <div key={idx} className="rounded-xl border border-rose-500/30 bg-rose-950/20 p-3 text-xs">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-rose-400 mb-1">
                    Cycle #{idx + 1}
                  </div>
                  <div className="flex flex-wrap items-center gap-1 font-mono text-[11px] text-rose-200">
                    {cycle.map((filePath, i) => (
                      <React.Fragment key={`${filePath}-${i}`}>
                        <button
                          onClick={() => onOpenFileByPath(filePath)}
                          className="underline decoration-rose-500/50 hover:text-white"
                        >
                          {filePath}
                        </button>
                        <span>{'->'}</span>
                      </React.Fragment>
                    ))}
                    <span className="text-rose-300">{cycle[0]}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* High Complexity Functions */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 shadow-xl">
          <h3 className="text-sm font-semibold text-white mb-3 flex items-center gap-2">
            <Activity className="h-4 w-4 text-purple-400" />
            Most Complex Functions
          </h3>
          {topComplexFuncs.length === 0 ? (
            <p className="text-xs text-slate-500">No complex functions flagged.</p>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {topComplexFuncs.map((fn, idx) => (
                <button
                  key={`${fn.file_path}-${fn.name}-${idx}`}
                  onClick={() => onOpenFileByPath(fn.file_path, fn.line_number)}
                  className="flex w-full items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 p-2.5 text-left hover:border-purple-500/40"
                >
                  <div className="min-w-0 pr-2">
                    <div className="font-mono text-xs font-semibold text-slate-200 truncate">
                      {fn.parent_name ? `${fn.parent_name}.${fn.name}` : fn.name}()
                    </div>
                    <div className="font-mono text-[10px] text-slate-500 truncate">
                      {fn.file_path}:L{fn.line_number}
                    </div>
                  </div>
                  <span className="rounded bg-purple-500/15 border border-purple-500/30 px-2 py-0.5 font-mono text-[11px] text-purple-300 flex-shrink-0">
                    {fn.complexity}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Class Inheritance */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 shadow-xl">
          <h3 className="text-sm font-semibold text-white mb-3 flex items-center gap-2">
            <GitMerge className="h-4 w-4 text-amber-400" />
            Class Relationships
          </h3>
          {classRels.length === 0 ? (
            <p className="text-xs text-slate-500">No class inheritance relationships detected.</p>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {classRels.slice(0, 15).map((cls, idx) => (
                <button
                  key={`${cls.file_path}-${cls.class_name}-${idx}`}
                  onClick={() => onOpenFileByPath(cls.file_path, cls.line_number)}
                  className="w-full rounded-xl border border-slate-800 bg-slate-950/60 p-2.5 text-left hover:border-amber-500/40"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-amber-300 truncate">
                      {cls.class_name}
                    </span>
                    <span className="font-mono text-[10px] text-slate-500">L{cls.line_number}</span>
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] text-slate-300 truncate">
                    inherits: {cls.bases.join(', ')}
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] text-slate-500 truncate">
                    {cls.file_path}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Hub Modules Table */}
      {mostImported.length > 0 && (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 shadow-xl">
          <h3 className="text-sm font-semibold text-white mb-3">
            Most Depended-On Modules (Architectural Hubs)
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2 pr-4 font-medium">Module Path</th>
                  <th className="py-2 px-4 font-medium">Incoming Imports</th>
                  <th className="py-2 px-4 font-medium">Outgoing Imports</th>
                  <th className="py-2 pl-4 font-medium">Lines</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {mostImported.map((m) => (
                  <tr key={m.path} className="hover:bg-slate-800/30">
                    <td className="py-2 pr-4 font-mono">
                      <button
                        onClick={() => onOpenFileByPath(m.path)}
                        className="text-cyan-300 hover:underline"
                      >
                        {m.path}
                      </button>
                    </td>
                    <td className="py-2 px-4 font-mono text-purple-300">{m.in_degree}</td>
                    <td className="py-2 px-4 font-mono text-slate-300">{m.out_degree}</td>
                    <td className="py-2 pl-4 font-mono text-slate-400">{m.lines}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
