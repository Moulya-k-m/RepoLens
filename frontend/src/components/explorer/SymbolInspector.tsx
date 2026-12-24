import React, { useState } from 'react';
import { FunctionSquare, Box, Terminal, CornerDownRight, Search } from 'lucide-react';
import { SymbolItem } from '../../types/api';

interface SymbolInspectorProps {
  symbols: SymbolItem[];
  filePath?: string;
  onSelectLine?: (lineNumber: number) => void;
}

export const SymbolInspector: React.FC<SymbolInspectorProps> = ({
  symbols,
  onSelectLine,
}) => {
  const [filterType, setFilterType] = useState<string>('all');
  const [search, setSearch] = useState('');

  const filteredSymbols = symbols.filter((sym) => {
    if (filterType !== 'all' && sym.symbol_type !== filterType) return false;
    if (search.trim() && !sym.name.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  const getSymbolBadge = (type: string) => {
    switch (type) {
      case 'function':
        return (
          <span className="inline-flex items-center gap-1 rounded bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-400 border border-emerald-500/20">
            <FunctionSquare className="h-2.5 w-2.5" />
            func
          </span>
        );
      case 'method':
        return (
          <span className="inline-flex items-center gap-1 rounded bg-indigo-500/10 px-1.5 py-0.5 text-[10px] font-medium text-indigo-400 border border-indigo-500/20">
            <CornerDownRight className="h-2.5 w-2.5" />
            method
          </span>
        );
      case 'class':
        return (
          <span className="inline-flex items-center gap-1 rounded bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-400 border border-amber-500/20">
            <Box className="h-2.5 w-2.5" />
            class
          </span>
        );
      case 'nested_function':
        return (
          <span className="inline-flex items-center gap-1 rounded bg-purple-500/10 px-1.5 py-0.5 text-[10px] font-medium text-purple-400 border border-purple-500/20">
            <Terminal className="h-2.5 w-2.5" />
            nested
          </span>
        );
      default:
        return null;
    }
  };

  return (
    <div className="flex h-full flex-col rounded-2xl border border-slate-800 bg-slate-900/60 shadow-xl backdrop-blur-md">
      {/* Header */}
      <div className="border-b border-slate-800/80 p-3.5">
        <div className="flex items-center justify-between pb-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Extracted Symbols ({symbols.length})
          </span>
        </div>

        {/* Filter pills */}
        <div className="flex flex-wrap gap-1 mb-2">
          {['all', 'function', 'class', 'method'].map((type) => (
            <button
              key={type}
              onClick={() => setFilterType(type)}
              className={`rounded px-2 py-0.5 text-[10px] font-medium capitalize transition-colors ${
                filterType === type
                  ? 'bg-purple-600 text-white'
                  : 'bg-slate-800/60 text-slate-400 hover:bg-slate-800 hover:text-slate-200'
              }`}
            >
              {type}
            </button>
          ))}
        </div>

        {/* Quick Search */}
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter symbols..."
            className="w-full rounded-lg border border-slate-800 bg-slate-950/80 py-1 pl-7 pr-2.5 text-xs text-white placeholder-slate-500 focus:border-purple-500/80 focus:outline-none"
          />
        </div>
      </div>

      {/* Symbol List */}
      <div className="flex-1 overflow-y-auto p-2">
        {symbols.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">
            No functions or classes defined in this file
          </div>
        ) : filteredSymbols.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">
            No symbols match current filter
          </div>
        ) : (
          <div className="space-y-1.5">
            {filteredSymbols.map((sym) => (
              <button
                key={`${sym.id}-${sym.name}-${sym.line_number}`}
                type="button"
                onClick={() => onSelectLine && onSelectLine(sym.line_number)}
                className="group w-full text-left rounded-xl border border-slate-800/60 bg-slate-950/40 p-2.5 transition-all hover:border-purple-500/50 hover:bg-slate-900/60"
              >
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {getSymbolBadge(sym.symbol_type)}
                    <span className="truncate font-mono text-xs font-semibold text-slate-200 group-hover:text-cyan-300">
                      {sym.name}
                    </span>
                  </div>

                  <span className="font-mono text-[10px] text-slate-500">L{sym.line_number}</span>
                </div>

                {sym.bases && sym.bases.length > 0 && (
                  <div className="mt-1 text-[10px] text-amber-300/80 font-mono truncate">
                    extends {sym.bases.join(', ')}
                  </div>
                )}

                {sym.parent_name && (
                  <div className="mt-1 text-[10px] text-slate-500 font-mono">
                    inside <span className="text-slate-400">{sym.parent_name}</span>
                  </div>
                )}

                {sym.arguments && sym.arguments.length > 0 && (
                  <div className="mt-1.5 font-mono text-[11px] text-cyan-300/80 bg-slate-900/80 rounded px-1.5 py-0.5 truncate">
                    ({sym.arguments.join(', ')})
                  </div>
                )}

                {sym.docstring && (
                  <p className="mt-1.5 line-clamp-2 text-[11px] text-slate-400 italic">
                    "{sym.docstring.trim()}"
                  </p>
                )}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
