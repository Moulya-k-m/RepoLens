import React, { useState, useMemo } from 'react';
import {
  Folder,
  FolderOpen,
  FileCode,
  Search,
  ChevronRight,
  ChevronDown,
  Hash,
  Play,
  Settings,
} from 'lucide-react';
import { FileItem } from '../../types/api';

interface FileExplorerProps {
  files: FileItem[];
  selectedFileId: number | null;
  onSelectFile: (file: FileItem) => void;
  isLoading?: boolean;
}

interface FolderGroup {
  dirName: string;
  files: FileItem[];
}

export const FileExplorer: React.FC<FileExplorerProps> = ({
  files,
  selectedFileId,
  onSelectFile,
  isLoading = false,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [languageFilter, setLanguageFilter] = useState<string>('ALL');
  const [collapsedFolders, setCollapsedFolders] = useState<Record<string, boolean>>({});

  const availableLanguages = useMemo(() => {
    const counts: Record<string, number> = {};
    files.forEach((f) => {
      counts[f.language] = (counts[f.language] || 0) + 1;
    });
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .map(([lang]) => lang);
  }, [files]);

  const filteredFiles = useMemo(() => {
    return files.filter((f) => {
      if (languageFilter !== 'ALL' && f.language !== languageFilter) return false;
      if (searchTerm.trim()) {
        const term = searchTerm.toLowerCase();
        return f.path.toLowerCase().includes(term) || f.name.toLowerCase().includes(term);
      }
      return true;
    });
  }, [files, searchTerm, languageFilter]);

  const folderGroups = useMemo(() => {
    const groups: Record<string, FileItem[]> = {};

    filteredFiles.forEach((file) => {
      const parts = file.path.split('/');
      const dir = parts.length > 1 ? parts.slice(0, -1).join('/') : '(root)';
      if (!groups[dir]) {
        groups[dir] = [];
      }
      groups[dir].push(file);
    });

    const result: FolderGroup[] = Object.entries(groups).map(([dirName, dirFiles]) => ({
      dirName,
      files: dirFiles.sort((a, b) => a.name.localeCompare(b.name)),
    }));

    return result.sort((a, b) => {
      if (a.dirName === '(root)') return -1;
      if (b.dirName === '(root)') return 1;
      return a.dirName.localeCompare(b.dirName);
    });
  }, [filteredFiles]);

  const toggleFolder = (dirName: string) => {
    setCollapsedFolders((prev) => ({
      ...prev,
      [dirName]: !prev[dirName],
    }));
  };

  return (
    <div className="flex h-full flex-col rounded-2xl border border-slate-800 bg-slate-900/60 shadow-xl backdrop-blur-md">
      {/* Explorer Header & Search */}
      <div className="border-b border-slate-800/80 p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Files ({filteredFiles.length})
          </span>
          {availableLanguages.length > 1 ? (
            <select
              value={languageFilter}
              onChange={(e) => setLanguageFilter(e.target.value)}
              aria-label="Filter by language"
              className="rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5 text-[10px] font-mono text-cyan-400 focus:outline-none"
            >
              <option value="ALL">All ({files.length})</option>
              {availableLanguages.map((lang) => (
                <option key={lang} value={lang}>
                  {lang}
                </option>
              ))}
            </select>
          ) : (
            <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-mono text-cyan-400">
              {availableLanguages[0] || 'Code'}
            </span>
          )}
        </div>

        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search files by path or name..."
            className="w-full rounded-lg border border-slate-800 bg-slate-950/80 py-1.5 pl-8 pr-3 text-xs text-white placeholder-slate-500 transition-colors focus:border-purple-500/80 focus:outline-none"
          />
        </div>
      </div>

      {/* File Tree List */}
      <div className="flex-1 overflow-y-auto p-2">
        {isLoading ? (
          <div className="flex h-32 items-center justify-center text-xs text-slate-500">
            Loading repository files...
          </div>
        ) : filteredFiles.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">
            <p>No files match "{searchTerm}"</p>
            <button
              onClick={() => {
                setSearchTerm('');
                setLanguageFilter('ALL');
              }}
              className="mt-2 text-cyan-400 hover:underline"
            >
              Clear search
            </button>
          </div>
        ) : (
          <div className="space-y-1">
            {folderGroups.map((group) => {
              const isCollapsed = !!collapsedFolders[group.dirName];
              return (
                <div key={group.dirName} className="select-none">
                  <button
                    onClick={() => toggleFolder(group.dirName)}
                    className="flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-left text-xs font-medium text-slate-400 hover:bg-slate-800/50 hover:text-slate-200"
                  >
                    {isCollapsed ? (
                      <ChevronRight className="h-3 w-3 text-slate-500" />
                    ) : (
                      <ChevronDown className="h-3 w-3 text-slate-500" />
                    )}
                    {isCollapsed ? (
                      <Folder className="h-3.5 w-3.5 text-purple-400/80" />
                    ) : (
                      <FolderOpen className="h-3.5 w-3.5 text-purple-400" />
                    )}
                    <span className="truncate font-mono">{group.dirName}</span>
                    <span className="ml-auto text-[10px] text-slate-600">{group.files.length}</span>
                  </button>

                  {!isCollapsed && (
                    <div className="ml-3 border-l border-slate-800/80 pl-1">
                      {group.files.map((file) => {
                        const isSelected = file.id === selectedFileId;
                        return (
                          <button
                            key={file.id}
                            onClick={() => onSelectFile(file)}
                            className={`group flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${
                              isSelected
                                ? 'bg-gradient-to-r from-purple-600/30 via-indigo-600/20 to-transparent font-medium text-white border-l-2 border-purple-500'
                                : 'text-slate-400 hover:bg-slate-800/40 hover:text-slate-200'
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-1.5">
                              {file.is_entry_point ? (
                                <span title="Entry Point" className="flex-shrink-0">
                                  <Play className="h-3 w-3 text-emerald-400" />
                                </span>
                              ) : file.is_config ? (
                                <span title="Config File" className="flex-shrink-0">
                                  <Settings className="h-3 w-3 text-amber-400" />
                                </span>
                              ) : (
                                <FileCode
                                  className={`h-3.5 w-3.5 flex-shrink-0 ${
                                    isSelected ? 'text-cyan-400' : 'text-slate-500 group-hover:text-slate-400'
                                  }`}
                                />
                              )}
                              <span className="truncate font-mono">{file.name}</span>
                            </div>

                            <span className="ml-2 flex items-center gap-0.5 text-[10px] text-slate-500">
                              <Hash className="h-2.5 w-2.5 text-slate-600" />
                              {file.lines_count}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
