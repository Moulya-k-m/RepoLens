import React from 'react';
import { FileCode, FileText, FunctionSquare, Box, Network, Globe } from 'lucide-react';
import { RepositoryStatistics } from '../../types/api';

interface StatsOverviewProps {
  stats: RepositoryStatistics;
}

export const StatsOverview: React.FC<StatsOverviewProps> = ({ stats }) => {
  const analyzedFiles = stats.analyzed_files_count ?? stats.python_files;
  const dirLabel = stats.total_directories ? ` across ${stats.total_directories} dirs` : '';

  const cards = [
    {
      title: 'Analyzed Files',
      value: analyzedFiles.toLocaleString(),
      subtitle: `of ${stats.total_files} files${dirLabel}`,
      icon: FileCode,
      color: 'text-cyan-400',
      gradient: 'from-cyan-500/10 to-transparent',
      borderColor: 'border-cyan-500/20',
    },
    {
      title: 'Lines of Code',
      value: stats.total_lines.toLocaleString(),
      subtitle: 'Static source parsed',
      icon: FileText,
      color: 'text-purple-400',
      gradient: 'from-purple-500/10 to-transparent',
      borderColor: 'border-purple-500/20',
    },
    {
      title: 'Functions & Methods',
      value: stats.total_functions.toLocaleString(),
      subtitle: 'Extracted symbols',
      icon: FunctionSquare,
      color: 'text-emerald-400',
      gradient: 'from-emerald-500/10 to-transparent',
      borderColor: 'border-emerald-500/20',
    },
    {
      title: 'Classes',
      value: stats.total_classes.toLocaleString(),
      subtitle: 'Object models',
      icon: Box,
      color: 'text-amber-400',
      gradient: 'from-amber-500/10 to-transparent',
      borderColor: 'border-amber-500/20',
    },
    {
      title: 'Internal Imports',
      value: stats.internal_dependencies.toLocaleString(),
      subtitle: 'Module-to-module links',
      icon: Network,
      color: 'text-indigo-400',
      gradient: 'from-indigo-500/10 to-transparent',
      borderColor: 'border-indigo-500/20',
    },
    {
      title: 'External Packages',
      value: stats.external_dependencies.toLocaleString(),
      subtitle: 'Third-party & stdlib',
      icon: Globe,
      color: 'text-rose-400',
      gradient: 'from-rose-500/10 to-transparent',
      borderColor: 'border-rose-500/20',
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.title}
            className={`relative overflow-hidden rounded-xl border ${card.borderColor} bg-slate-900/60 p-4 shadow-lg backdrop-blur-sm transition-all hover:bg-slate-900/80 hover:scale-[1.02]`}
          >
            <div className={`absolute -right-4 -top-4 h-16 w-16 rounded-full bg-gradient-to-br ${card.gradient} blur-xl`} />
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-400">{card.title}</span>
              <Icon className={`h-4 w-4 ${card.color}`} />
            </div>
            <div className="mt-2 text-2xl font-bold tracking-tight text-white">{card.value}</div>
            <div className="mt-1 text-[11px] text-slate-500 truncate">{card.subtitle}</div>
          </div>
        );
      })}
    </div>
  );
};
