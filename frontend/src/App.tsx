import React, { useState, useEffect, useCallback } from 'react';
import {
  LayoutDashboard,
  FileCode,
  Network,
  BarChart3,
  Sparkles,
} from 'lucide-react';
import { Navbar } from './components/layout/Navbar';
import { RepositoryInput } from './components/dashboard/RepositoryInput';
import { RepositoryHeader } from './components/dashboard/RepositoryHeader';
import { StatsOverview } from './components/dashboard/StatsOverview';
import { OverviewDashboard } from './components/dashboard/OverviewDashboard';
import { FileExplorer } from './components/explorer/FileExplorer';
import { CodeViewer } from './components/explorer/CodeViewer';
import { SymbolInspector } from './components/explorer/SymbolInspector';
import { DependencyGraph } from './components/graph/DependencyGraph';
import { CodeInsights } from './components/insights/CodeInsights';
import { AIAssistant } from './components/assistant/AIAssistant';
import { LoadingSkeleton } from './components/common/LoadingSkeleton';
import { ErrorAlert } from './components/common/ErrorAlert';
import { EmptyState } from './components/common/EmptyState';
import { RecentRepositories } from './components/dashboard/RecentRepositories';
import { api } from './services/api';
import {
  Repository,
  RepositoryProgress,
  RepositoryStatistics,
  RepositoryInsights,
  FileItem,
  FileDetail,
  DependencyGraphData,
} from './types/api';

type ActiveTab = 'overview' | 'explorer' | 'graph' | 'insights' | 'assistant';

export const App: React.FC = () => {
  const [currentRepo, setCurrentRepo] = useState<Repository | null>(null);
  const [stats, setStats] = useState<RepositoryStatistics | null>(null);
  const [insights, setInsights] = useState<RepositoryInsights | null>(null);
  const [files, setFiles] = useState<FileItem[]>([]);
  const [selectedFile, setSelectedFile] = useState<FileDetail | null>(null);
  const [highlightedLine, setHighlightedLine] = useState<number | null>(null);
  const [graphData, setGraphData] = useState<DependencyGraphData | null>(null);
  const [graphInternalOnly, setGraphInternalOnly] = useState(true);

  const [recentRepos, setRecentRepos] = useState<Repository[]>([]);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [pendingAIPrompt, setPendingAIPrompt] = useState<string | null>(null);

  const [isLoading, setIsLoading] = useState(false);
  const [analysisProgress, setAnalysisProgress] = useState<RepositoryProgress | null>(null);
  const [isFileLoading, setIsFileLoading] = useState(false);
  const [isGraphLoading, setIsGraphLoading] = useState(false);
  const [isInsightsLoading, setIsInsightsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadRecentRepositories();
  }, []);

  const loadRecentRepositories = async () => {
    try {
      const repos = await api.getRepositories();
      setRecentRepos(repos);
    } catch {
      // Backend might still be starting up
    }
  };

  const handleSelectFile = useCallback(
    async (file: FileItem, repoId?: number, line?: number) => {
      const targetRepoId = repoId || currentRepo?.id;
      if (!targetRepoId) return;

      setIsFileLoading(true);
      setHighlightedLine(line ?? null);
      try {
        const fileDetail = await api.getFileDetail(targetRepoId, file.id);
        setSelectedFile(fileDetail);
      } catch (err: any) {
        setError(`Failed to retrieve content for ${file.name}: ${err?.message}`);
      } finally {
        setIsFileLoading(false);
      }
    },
    [currentRepo?.id]
  );

  const loadRepositoryData = async (repo: Repository) => {
    setCurrentRepo(repo);
    setError(null);
    setActiveTab('overview');
    setGraphInternalOnly(true);
    setIsInsightsLoading(true);
    setIsGraphLoading(true);

    try {
      const [freshRepo, statsData, filesData, insightsData, depsData] = await Promise.all([
        api.getRepository(repo.id),
        api.getRepositoryStats(repo.id),
        api.getRepositoryFiles(repo.id),
        api.getRepositoryInsights(repo.id),
        api.getRepositoryDependencies(repo.id, true),
      ]);

      setCurrentRepo(freshRepo);
      setStats(statsData);
      setFiles(filesData);
      setInsights(insightsData);
      setGraphData(depsData);

      if (filesData.length > 0) {
        const defaultFile =
          filesData.find((f) => f.is_entry_point) ||
          filesData.find((f) => f.name.toLowerCase() === 'readme.md') ||
          filesData[0];
        handleSelectFile(defaultFile, freshRepo.id);
      } else {
        setSelectedFile(null);
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to load repository details.');
    } finally {
      setIsInsightsLoading(false);
      setIsGraphLoading(false);
    }
  };

  const pollProgressUntilDone = async (repoId: number): Promise<Repository> => {
    while (true) {
      await new Promise((resolve) => setTimeout(resolve, 600));
      const prog = await api.getRepositoryProgress(repoId);
      setAnalysisProgress(prog);

      if (prog.status === 'completed') {
        return api.getRepository(repoId);
      }
      if (prog.status === 'failed') {
        throw new Error(prog.error_message || prog.progress_message || 'Repository analysis failed.');
      }
    }
  };

  const handleAnalyze = async (url: string, forceRefresh: boolean = false) => {
    setIsLoading(true);
    setError(null);
    setAnalysisProgress({
      id: 0,
      status: 'analyzing',
      progress_stage: 'validating',
      progress_percent: 5,
      progress_message: 'Validating GitHub repository URL...',
      error_message: null,
    });

    try {
      const startedRepo = await api.startRepositoryAnalysis(url, forceRefresh);

      let completedRepo = startedRepo;
      if (startedRepo.status !== 'completed') {
        setAnalysisProgress({
          id: startedRepo.id,
          status: startedRepo.status,
          progress_stage: startedRepo.progress_stage ?? 'fetching_metadata',
          progress_percent: startedRepo.progress_percent ?? 10,
          progress_message: startedRepo.progress_message ?? 'Starting repository analysis...',
          error_message: startedRepo.error_message,
        });
        completedRepo = await pollProgressUntilDone(startedRepo.id);
      }

      await loadRepositoryData(completedRepo);
      const updatedRepos = await api.getRepositories();
      setRecentRepos(updatedRepos);
    } catch (err: any) {
      setError(err?.message || 'Repository analysis failed. Please verify the URL.');
    } finally {
      setIsLoading(false);
      setAnalysisProgress(null);
    }
  };

  const handleToggleGraphInternalOnly = async (val: boolean) => {
    if (!currentRepo) return;
    setGraphInternalOnly(val);
    setIsGraphLoading(true);
    try {
      const data = await api.getRepositoryDependencies(currentRepo.id, val);
      setGraphData(data);
    } catch (err: any) {
      setError(err?.message || 'Failed to update dependency graph.');
    } finally {
      setIsGraphLoading(false);
    }
  };

  const handleOpenFileByPath = (path: string, line?: number) => {
    const found = files.find((f) => f.path === path);
    if (!found) return;
    setActiveTab('explorer');
    handleSelectFile(found, currentRepo?.id, line);
  };

  const handleOpenFileById = (fileId: number) => {
    const found = files.find((f) => f.id === fileId);
    if (!found) return;
    setActiveTab('explorer');
    handleSelectFile(found, currentRepo?.id);
  };

  const handleAskAIAboutFile = (filePath: string) => {
    setPendingAIPrompt(`What is the purpose of ${filePath} and how does it interact with other modules?`);
    setActiveTab('assistant');
  };

  const handleDeleteRepository = async (repoId: number) => {
    try {
      await api.deleteRepository(repoId);
      const updated = recentRepos.filter((r) => r.id !== repoId);
      setRecentRepos(updated);
      if (currentRepo?.id === repoId) {
        setCurrentRepo(null);
        setStats(null);
        setInsights(null);
        setFiles([]);
        setSelectedFile(null);
        setGraphData(null);
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to delete repository.');
    }
  };

  const handleGoHome = () => {
    setCurrentRepo(null);
    setStats(null);
    setInsights(null);
    setSelectedFile(null);
    setError(null);
  };

  const tabs: Array<{ id: ActiveTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'explorer', label: `Explorer (${files.length})`, icon: FileCode },
    { id: 'graph', label: 'Dependency Graph', icon: Network },
    { id: 'insights', label: 'Code Insights', icon: BarChart3 },
    { id: 'assistant', label: 'AI Assistant', icon: Sparkles },
  ];

  return (
    <div className="min-h-screen bg-[#0B0F19] text-slate-100 flex flex-col font-sans">
      <Navbar
        onOpenHistory={() => setIsHistoryOpen(true)}
        onGoHome={handleGoHome}
        hasActiveRepo={!!currentRepo}
        activeRepoName={currentRepo ? `${currentRepo.owner}/${currentRepo.name}` : undefined}
        recentCount={recentRepos.length}
      />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-7 sm:px-6 lg:px-8 space-y-6">
        {/* URL Input Bar */}
        <section>
          <RepositoryInput onAnalyze={handleAnalyze} isLoading={isLoading} />
        </section>

        {/* Error Notification */}
        {error && <ErrorAlert message={error} onDismiss={() => setError(null)} />}

        {/* Live Analysis Progress Screen */}
        {isLoading && <LoadingSkeleton progress={analysisProgress} />}

        {/* Active Repository Workspace */}
        {!isLoading && currentRepo && stats && (
          <div className="space-y-6">
            <RepositoryHeader
              repository={currentRepo}
              onReanalyze={() => handleAnalyze(currentRepo.url, true)}
              isReanalyzing={isLoading}
            />

            <StatsOverview stats={stats} />

            {/* Workspace Navigation Tabs */}
            <nav className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-800 bg-slate-900/70 p-1.5">
              {tabs.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-all ${
                      isActive
                        ? 'bg-gradient-to-r from-purple-600/80 to-indigo-600/80 text-white shadow-lg shadow-purple-900/30'
                        : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-200'
                    }`}
                  >
                    <Icon className={`h-3.5 w-3.5 ${isActive ? 'text-cyan-300' : 'text-slate-500'}`} />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </nav>

            {/* Tab Views */}
            {activeTab === 'overview' && (
              <OverviewDashboard
                repository={currentRepo}
                stats={stats}
                insights={insights}
                onOpenFileByPath={handleOpenFileByPath}
                onSwitchTab={setActiveTab}
              />
            )}

            {activeTab === 'explorer' && (
              <section className="grid grid-cols-1 gap-4 lg:grid-cols-12 min-h-[600px] lg:h-[calc(100vh-340px)]">
                <div className="lg:col-span-3 h-[420px] lg:h-full">
                  <FileExplorer
                    files={files}
                    selectedFileId={selectedFile?.id || null}
                    onSelectFile={(f) => handleSelectFile(f)}
                  />
                </div>

                <div className="lg:col-span-6 h-[520px] lg:h-full">
                  <CodeViewer
                    file={selectedFile}
                    isLoading={isFileLoading}
                    highlightedLine={highlightedLine}
                    onNavigateFileById={handleOpenFileById}
                    onAskAIAboutFile={handleAskAIAboutFile}
                  />
                </div>

                <div className="lg:col-span-3 h-[420px] lg:h-full">
                  <SymbolInspector
                    symbols={selectedFile?.symbols || []}
                    filePath={selectedFile?.path}
                    onSelectLine={(ln) => setHighlightedLine(ln)}
                  />
                </div>
              </section>
            )}

            {activeTab === 'graph' && (
              <DependencyGraph
                graphData={graphData}
                isLoading={isGraphLoading}
                internalOnly={graphInternalOnly}
                onToggleInternalOnly={handleToggleGraphInternalOnly}
                onOpenFileByPath={handleOpenFileByPath}
              />
            )}

            {activeTab === 'insights' && (
              <CodeInsights
                insights={insights}
                isLoading={isInsightsLoading}
                onOpenFileByPath={handleOpenFileByPath}
              />
            )}

            {activeTab === 'assistant' && (
              <AIAssistant
                repositoryId={currentRepo.id}
                repositoryName={`${currentRepo.owner}/${currentRepo.name}`}
                activeFilePath={selectedFile?.path}
                pendingPrompt={pendingAIPrompt}
                onConsumePendingPrompt={() => setPendingAIPrompt(null)}
                onOpenFileByPath={handleOpenFileByPath}
              />
            )}
          </div>
        )}

        {/* Landing Page */}
        {!isLoading && !currentRepo && (
          <EmptyState
            onSelectSample={(u) => handleAnalyze(u, false)}
            recentRepos={recentRepos}
            onSelectRecent={(r) => loadRepositoryData(r)}
          />
        )}
      </main>

      {/* History Modal */}
      {isHistoryOpen && (
        <RecentRepositories
          repositories={recentRepos}
          onSelect={(r) => loadRepositoryData(r)}
          onDelete={handleDeleteRepository}
          onClose={() => setIsHistoryOpen(false)}
        />
      )}

      {/* Developer Footer */}
      <footer className="border-t border-slate-900 bg-slate-950/80 py-4 text-center text-xs text-slate-500">
        <div className="mx-auto max-w-7xl px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>RepoLens AI Code Intelligence Platform</span>
          <span className="font-mono text-[11px] text-slate-600">
            FastAPI • SQLite • Python AST • NetworkX • React Flow • Recharts
          </span>
        </div>
      </footer>
    </div>
  );
};

export default App;
