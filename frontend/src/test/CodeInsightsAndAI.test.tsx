import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { LoadingSkeleton } from '../components/common/LoadingSkeleton';
import { CodeInsights } from '../components/insights/CodeInsights';
import { RepositoryInsights } from '../types/api';

describe('LoadingSkeleton & CodeInsights Components', () => {
  it('renders live progress stage and percentage in LoadingSkeleton', () => {
    render(
      <LoadingSkeleton
        progress={{
          id: 1,
          status: 'analyzing',
          progress_stage: 'parsing_code',
          progress_percent: 65,
          progress_message: 'Parsing AST across 12 files...',
          error_message: null,
        }}
      />
    );

    expect(screen.getByText('65%')).toBeInTheDocument();
    expect(screen.getByText('Parsing AST across 12 files...')).toBeInTheDocument();
  });

  it('renders CodeInsights metrics, circular dependencies, and class inheritance', () => {
    const mockInsights: RepositoryInsights = {
      repository_id: 1,
      languages: [{ language: 'Python', files: 4, lines: 300, bytes: 8000, percentage: 100 }],
      entry_points: [{ path: 'main.py', role: 'Entry Point', language: 'Python', reason: '__main__' }],
      config_files: [],
      circular_dependencies: [['pkg/a.py', 'pkg/b.py']],
      complexity_summary: {
        average_file_complexity: 3.5,
        max_file_complexity: 7,
        analyzed_code_files: 4,
        top_complex_files: [{ path: 'pkg/a.py', language: 'Python', complexity: 7, lines: 120, symbols_count: 5 }],
        top_complex_functions: [{ name: 'run', parent_name: null, file_path: 'pkg/a.py', line_number: 10, complexity: 5 }],
      },
      hub_modules: {
        most_imported: [{ path: 'pkg/b.py', in_degree: 3, out_degree: 1, lines: 80 }],
      },
      class_relationships: [
        { class_name: 'ChildService', file_path: 'pkg/a.py', line_number: 25, bases: ['BaseService'] },
      ],
      top_external_packages: [{ name: 'httpx', count: 2 }],
      directory_summary: [{ directory: 'pkg', files: 4, lines: 300 }],
      test_files_count: 1,
      source_files_count: 3,
      tree_truncated: false,
      total_repo_files: 4,
    };

    const handleOpen = vi.fn();
    render(<CodeInsights insights={mockInsights} isLoading={false} onOpenFileByPath={handleOpen} />);

    expect(screen.getByText('3.5')).toBeInTheDocument();
    expect(screen.getByText('Cycle #1')).toBeInTheDocument();
    expect(screen.getByText('ChildService')).toBeInTheDocument();
    expect(screen.getByText('inherits: BaseService')).toBeInTheDocument();

    fireEvent.click(screen.getByText('ChildService'));
    expect(handleOpen).toHaveBeenCalledWith('pkg/a.py', 25);
  });
});
