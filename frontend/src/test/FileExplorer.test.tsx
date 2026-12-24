import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { FileExplorer } from '../components/explorer/FileExplorer';
import { FileItem } from '../types/api';

const mockFiles: FileItem[] = [
  { id: 1, path: 'requests/__init__.py', name: '__init__.py', size: 120, lines_count: 15, language: 'Python' },
  { id: 2, path: 'requests/api.py', name: 'api.py', size: 450, lines_count: 65, language: 'Python' },
  { id: 3, path: 'tests/test_requests.py', name: 'test_requests.py', size: 890, lines_count: 110, language: 'Python' },
];

describe('FileExplorer Component', () => {
  it('renders files grouped into folders', () => {
    const handleSelect = vi.fn();
    render(<FileExplorer files={mockFiles} selectedFileId={null} onSelectFile={handleSelect} />);

    expect(screen.getByText('requests')).toBeInTheDocument();
    expect(screen.getByText('tests')).toBeInTheDocument();
    expect(screen.getByText('api.py')).toBeInTheDocument();
    expect(screen.getByText('test_requests.py')).toBeInTheDocument();
  });

  it('filters files based on search input', () => {
    const handleSelect = vi.fn();
    render(<FileExplorer files={mockFiles} selectedFileId={null} onSelectFile={handleSelect} />);

    const searchInput = screen.getByPlaceholderText(/Search files by path or name/i);
    fireEvent.change(searchInput, { target: { value: 'api' } });

    expect(screen.getByText('api.py')).toBeInTheDocument();
    expect(screen.queryByText('test_requests.py')).not.toBeInTheDocument();
  });

  it('shows empty search state when no match is found', () => {
    const handleSelect = vi.fn();
    render(<FileExplorer files={mockFiles} selectedFileId={null} onSelectFile={handleSelect} />);

    const searchInput = screen.getByPlaceholderText(/Search files by path or name/i);
    fireEvent.change(searchInput, { target: { value: 'nonexistent_file' } });

    expect(screen.getByText(/No files match "nonexistent_file"/i)).toBeInTheDocument();
  });

  it('triggers onSelectFile when clicking a file', () => {
    const handleSelect = vi.fn();
    render(<FileExplorer files={mockFiles} selectedFileId={null} onSelectFile={handleSelect} />);

    const fileBtn = screen.getByText('api.py');
    fireEvent.click(fileBtn);

    expect(handleSelect).toHaveBeenCalledWith(mockFiles[1]);
  });
});
