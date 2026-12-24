import {
  Repository,
  RepositoryProgress,
  RepositoryStatistics,
  RepositoryInsights,
  FileItem,
  FileDetail,
  SymbolItem,
  DependencyGraphData,
  ChatAskResponse,
  ChatMessageItem,
  AIStatus,
} from '../types/api';

const API_ORIGIN = import.meta.env.VITE_API_BASE_URL || '';
const API_BASE = `${API_ORIGIN}/api/v1`;

async function handleResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let errorDetail = `Request failed with status ${res.status}`;
    try {
      const errJson = await res.json();
      if (errJson && errJson.detail) {
        errorDetail = typeof errJson.detail === 'string' ? errJson.detail : JSON.stringify(errJson.detail);
      }
    } catch {
      // Use fallback errorDetail
    }
    throw new Error(errorDetail);
  }
  if (res.status === 204) {
    return undefined as T;
  }
  return res.json();
}

export const api = {
  async checkHealth(): Promise<{ status: string }> {
    const res = await fetch('/health');
    return handleResponse<{ status: string }>(res);
  },

  async analyzeRepository(url: string, forceRefresh: boolean = false): Promise<Repository> {
    const res = await fetch(`${API_BASE}/repositories/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url, force_refresh: forceRefresh }),
    });
    return handleResponse<Repository>(res);
  },

  async startRepositoryAnalysis(url: string, forceRefresh: boolean = false): Promise<Repository> {
    const res = await fetch(`${API_BASE}/repositories/analyze/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url, force_refresh: forceRefresh }),
    });
    return handleResponse<Repository>(res);
  },

  async getRepositoryProgress(id: number): Promise<RepositoryProgress> {
    const res = await fetch(`${API_BASE}/repositories/${id}/progress`);
    return handleResponse<RepositoryProgress>(res);
  },

  async getRepositories(): Promise<Repository[]> {
    const res = await fetch(`${API_BASE}/repositories`);
    return handleResponse<Repository[]>(res);
  },

  async getRepository(id: number): Promise<Repository> {
    const res = await fetch(`${API_BASE}/repositories/${id}`);
    return handleResponse<Repository>(res);
  },

  async deleteRepository(id: number): Promise<void> {
    const res = await fetch(`${API_BASE}/repositories/${id}`, { method: 'DELETE' });
    return handleResponse<void>(res);
  },

  async getRepositoryStats(id: number): Promise<RepositoryStatistics> {
    const res = await fetch(`${API_BASE}/repositories/${id}/statistics`);
    return handleResponse<RepositoryStatistics>(res);
  },

  async getRepositoryInsights(id: number): Promise<RepositoryInsights> {
    const res = await fetch(`${API_BASE}/repositories/${id}/insights`);
    return handleResponse<RepositoryInsights>(res);
  },

  async getRepositoryFiles(id: number, search?: string, language?: string): Promise<FileItem[]> {
    const params = new URLSearchParams();
    if (search) params.append('search', search);
    if (language) params.append('language', language);
    const query = params.toString() ? `?${params.toString()}` : '';
    const res = await fetch(`${API_BASE}/repositories/${id}/files${query}`);
    return handleResponse<FileItem[]>(res);
  },

  async getFileDetail(repoId: number, fileId: number): Promise<FileDetail> {
    const res = await fetch(`${API_BASE}/repositories/${repoId}/files/${fileId}`);
    return handleResponse<FileDetail>(res);
  },

  async getRepositorySymbols(
    id: number,
    params?: { file_id?: number; symbol_type?: string; search?: string }
  ): Promise<SymbolItem[]> {
    const searchParams = new URLSearchParams();
    if (params?.file_id !== undefined) searchParams.append('file_id', params.file_id.toString());
    if (params?.symbol_type) searchParams.append('symbol_type', params.symbol_type);
    if (params?.search) searchParams.append('search', params.search);

    const query = searchParams.toString() ? `?${searchParams.toString()}` : '';
    const res = await fetch(`${API_BASE}/repositories/${id}/symbols${query}`);
    return handleResponse<SymbolItem[]>(res);
  },

  async getRepositoryDependencies(
    id: number,
    internalOnly: boolean = true
  ): Promise<DependencyGraphData> {
    const res = await fetch(`${API_BASE}/repositories/${id}/dependencies?internal_only=${internalOnly}`);
    return handleResponse<DependencyGraphData>(res);
  },

  async getAIStatus(): Promise<AIStatus> {
    const res = await fetch(`${API_BASE}/repositories/ai/status`);
    return handleResponse<AIStatus>(res);
  },

  async getChatHistory(repoId: number): Promise<ChatMessageItem[]> {
    const res = await fetch(`${API_BASE}/repositories/${repoId}/chat`);
    return handleResponse<ChatMessageItem[]>(res);
  },

  async askAssistant(
    repoId: number,
    question: string,
    activeFilePath?: string | null
  ): Promise<ChatAskResponse> {
    const res = await fetch(`${API_BASE}/repositories/${repoId}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question, active_file_path: activeFilePath || null }),
    });
    return handleResponse<ChatAskResponse>(res);
  },

  async clearChatHistory(repoId: number): Promise<void> {
    const res = await fetch(`${API_BASE}/repositories/${repoId}/chat`, { method: 'DELETE' });
    return handleResponse<void>(res);
  },
};
