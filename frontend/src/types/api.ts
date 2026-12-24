export interface Repository {
  id: number;
  owner: string;
  name: string;
  url: string;
  default_branch: string;
  description: string | null;
  language: string | null;
  stars_count: number;
  forks_count: number;
  open_issues_count: number;
  status: 'pending' | 'analyzing' | 'completed' | 'failed';
  error_message: string | null;
  progress_stage?: string | null;
  progress_percent?: number;
  progress_message?: string | null;
  total_files: number;
  total_directories?: number;
  analyzed_files_count?: number;
  python_files: number;
  total_lines: number;
  total_functions: number;
  total_classes: number;
  total_dependencies: number;
  created_at: string;
  analyzed_at: string | null;
}

export interface RepositoryProgress {
  id: number;
  status: 'pending' | 'analyzing' | 'completed' | 'failed';
  progress_stage: string | null;
  progress_percent: number;
  progress_message: string | null;
  error_message: string | null;
}

export interface RepositoryStatistics {
  total_files: number;
  total_directories?: number;
  analyzed_files_count?: number;
  python_files: number;
  total_lines: number;
  total_functions: number;
  total_classes: number;
  total_dependencies: number;
  internal_dependencies: number;
  external_dependencies: number;
}

export interface FileItem {
  id: number;
  path: string;
  name: string;
  size: number;
  lines_count: number;
  language: string;
  complexity?: number;
  role?: string | null;
  summary?: string | null;
  is_entry_point?: boolean;
  is_config?: boolean;
}

export interface SymbolItem {
  id: number;
  name: string;
  symbol_type: 'function' | 'method' | 'nested_function' | 'class';
  parent_name: string | null;
  line_number: number;
  end_line_number: number | null;
  docstring: string | null;
  arguments: string[] | null;
  bases?: string[] | null;
  complexity?: number;
  file_id: number;
}

export interface RelatedFileRef {
  id: number;
  path: string;
  name: string;
  symbols: string[];
}

export interface FileDetail extends FileItem {
  repository_id: number;
  content: string | null;
  symbols: SymbolItem[];
  imports_internal?: RelatedFileRef[];
  imported_by?: RelatedFileRef[];
  external_imports?: string[];
}

export interface DependencyGraphNode {
  id: string;
  label: string;
  type: string;
  lines: number;
  functions_count: number;
  classes_count: number;
  in_degree?: number;
  out_degree?: number;
  in_cycle?: boolean;
  language?: string;
  role?: string | null;
  complexity?: number;
}

export interface DependencyGraphEdge {
  id: string;
  source: string;
  target: string;
  symbols: string[];
  is_internal: boolean;
}

export interface DependencyGraphData {
  nodes: DependencyGraphNode[];
  edges: DependencyGraphEdge[];
  total_nodes: number;
  total_edges: number;
  circular_dependencies?: string[][];
}

export interface LanguageStat {
  language: string;
  files: number;
  lines: number;
  bytes: number;
  percentage: number;
}

export interface EntryPointItem {
  path: string;
  role: string;
  language: string;
  reason: string;
}

export interface ConfigFileItem {
  path: string;
  name: string;
  language: string;
  metadata?: Record<string, any> | null;
}

export interface HubModuleItem {
  path: string;
  in_degree: number;
  out_degree: number;
  lines: number;
}

export interface ClassRelationshipItem {
  class_name: string;
  file_path: string;
  line_number: number;
  bases: string[];
}

export interface RepositoryInsights {
  repository_id: number;
  languages: LanguageStat[];
  entry_points: EntryPointItem[];
  config_files: ConfigFileItem[];
  circular_dependencies: string[][];
  complexity_summary: {
    average_file_complexity?: number;
    max_file_complexity?: number;
    analyzed_code_files?: number;
    top_complex_files?: Array<{
      path: string;
      language: string;
      complexity: number;
      lines: number;
      symbols_count: number;
    }>;
    top_complex_functions?: Array<{
      name: string;
      parent_name: string | null;
      file_path: string;
      line_number: number;
      complexity: number;
    }>;
  };
  hub_modules: {
    most_imported?: HubModuleItem[];
    most_importing?: HubModuleItem[];
  };
  class_relationships: ClassRelationshipItem[];
  top_external_packages: Array<{ name: string; count: number }>;
  directory_summary: Array<{ directory: string; files: number; lines: number }>;
  test_files_count: number;
  source_files_count: number;
  tree_truncated: boolean;
  total_repo_files: number;
}

export interface ChatReference {
  file_path: string;
  file_id?: number | null;
  symbol_name?: string | null;
  line_number?: number | null;
  reason?: string | null;
}

export interface ChatAskResponse {
  id: number;
  answer: string;
  llm_configured: boolean;
  provider: string;
  model: string;
  notice?: string | null;
  references: ChatReference[];
  created_at: string;
}

export interface ChatMessageItem {
  id: number;
  role: 'user' | 'assistant';
  content: string;
  references?: ChatReference[] | null;
  llm_configured: boolean;
  created_at: string;
}

export interface AIStatus {
  llm_configured: boolean;
  provider: string;
  model: string;
}
