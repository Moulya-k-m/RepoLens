import React, { useState } from 'react';
import { Search, Loader2, GitBranch, ArrowRight, RefreshCw } from 'lucide-react';

interface RepositoryInputProps {
  onAnalyze: (url: string, forceRefresh?: boolean) => Promise<void>;
  isLoading: boolean;
  disabled?: boolean;
}

export const RepositoryInput: React.FC<RepositoryInputProps> = ({
  onAnalyze,
  isLoading,
  disabled = false,
}) => {
  const [url, setUrl] = useState('');
  const [forceRefresh, setForceRefresh] = useState(false);
  const [inputError, setInputError] = useState<string | null>(null);

  const quickSamples = [
    { label: 'psf/requests', url: 'https://github.com/psf/requests' },
    { label: 'pallets/flask', url: 'https://github.com/pallets/flask' },
    { label: 'tiangolo/fastapi', url: 'https://github.com/tiangolo/fastapi' },
  ];

  const validateUrl = (value: string): boolean => {
    if (!value.trim()) {
      setInputError('Please enter a GitHub repository URL.');
      return false;
    }
    const clean = value.trim();
    if (!clean.includes('github.com')) {
      setInputError('Only public GitHub repositories are supported.');
      return false;
    }
    setInputError(null);
    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateUrl(url)) return;
    try {
      await onAnalyze(url.trim(), forceRefresh);
    } catch {
      // Error handled by parent component
    }
  };

  const handleSelectSample = (sampleUrl: string) => {
    setUrl(sampleUrl);
    setInputError(null);
  };

  return (
    <div className="w-full">
      <form onSubmit={handleSubmit} className="relative">
        <div className="relative flex items-center rounded-2xl border border-slate-700/80 bg-slate-900/90 p-2 shadow-2xl shadow-purple-950/20 backdrop-blur-xl transition-all focus-within:border-purple-500/80 focus-within:ring-2 focus-within:ring-purple-500/20">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-800/80 text-purple-400">
            <Search className="h-5 w-5" />
          </div>

          <input
            type="text"
            value={url}
            onChange={(e) => {
              setUrl(e.target.value);
              if (inputError) setInputError(null);
            }}
            placeholder="Enter public GitHub URL (e.g. https://github.com/psf/requests)"
            className="flex-1 bg-transparent px-4 py-2 text-sm text-white placeholder-slate-500 focus:outline-none min-w-0"
            disabled={isLoading || disabled}
          />

          <button
            type="submit"
            disabled={isLoading || disabled}
            className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 via-indigo-600 to-cyan-500 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-purple-600/30 transition-all hover:opacity-90 hover:shadow-cyan-500/20 active:scale-95 disabled:pointer-events-none disabled:opacity-50"
          >
            {isLoading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Analyzing...</span>
              </>
            ) : (
              <>
                <span>Analyze Repository</span>
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </div>

        {inputError && (
          <p className="mt-2 text-xs font-medium text-rose-400">{inputError}</p>
        )}
      </form>

      {/* Quick sample pills & force refresh toggle */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-500 font-medium flex items-center gap-1">
            <GitBranch className="h-3.5 w-3.5" />
            Quick Try:
          </span>
          {quickSamples.map((sample) => (
            <button
              key={sample.label}
              type="button"
              onClick={() => handleSelectSample(sample.url)}
              className="rounded-lg border border-slate-800/80 bg-slate-900/60 px-2.5 py-1 text-xs text-slate-400 transition-colors hover:border-purple-500/50 hover:bg-slate-800/80 hover:text-purple-300"
            >
              {sample.label}
            </button>
          ))}
        </div>

        <label className="flex items-center gap-1.5 text-xs text-slate-400 cursor-pointer select-none hover:text-slate-200">
          <input
            type="checkbox"
            checked={forceRefresh}
            onChange={(e) => setForceRefresh(e.target.checked)}
            className="rounded border-slate-700 bg-slate-900 text-purple-500 focus:ring-purple-500"
          />
          <RefreshCw className="h-3 w-3 text-slate-500" />
          <span>Force fresh GitHub fetch</span>
        </label>
      </div>
    </div>
  );
};
