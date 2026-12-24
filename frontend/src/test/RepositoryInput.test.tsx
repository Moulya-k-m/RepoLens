import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { RepositoryInput } from '../components/dashboard/RepositoryInput';

describe('RepositoryInput Component', () => {
  it('renders input with placeholder and quick sample pills', () => {
    const handleAnalyze = vi.fn();
    render(<RepositoryInput onAnalyze={handleAnalyze} isLoading={false} />);

    expect(screen.getByPlaceholderText(/Enter public GitHub URL/i)).toBeInTheDocument();
    expect(screen.getByText('psf/requests')).toBeInTheDocument();
    expect(screen.getByText('pallets/flask')).toBeInTheDocument();
  });

  it('validates empty URL submission', async () => {
    const handleAnalyze = vi.fn();
    render(<RepositoryInput onAnalyze={handleAnalyze} isLoading={false} />);

    const submitBtn = screen.getByRole('button', { name: /Analyze Repository/i });
    fireEvent.click(submitBtn);

    expect(await screen.findByText(/Please enter a GitHub repository URL/i)).toBeInTheDocument();
    expect(handleAnalyze).not.toHaveBeenCalled();
  });

  it('rejects non-github URLs', async () => {
    const handleAnalyze = vi.fn();
    render(<RepositoryInput onAnalyze={handleAnalyze} isLoading={false} />);

    const input = screen.getByPlaceholderText(/Enter public GitHub URL/i);
    fireEvent.change(input, { target: { value: 'https://gitlab.com/foo/bar' } });

    const submitBtn = screen.getByRole('button', { name: /Analyze Repository/i });
    fireEvent.click(submitBtn);

    expect(await screen.findByText(/Only public GitHub repositories are supported/i)).toBeInTheDocument();
    expect(handleAnalyze).not.toHaveBeenCalled();
  });

  it('submits valid GitHub URL', async () => {
    const handleAnalyze = vi.fn().mockResolvedValue(undefined);
    render(<RepositoryInput onAnalyze={handleAnalyze} isLoading={false} />);

    const sampleBtn = screen.getByText('psf/requests');
    fireEvent.click(sampleBtn);

    const submitBtn = screen.getByRole('button', { name: /Analyze Repository/i });
    fireEvent.click(submitBtn);

    expect(handleAnalyze).toHaveBeenCalledWith('https://github.com/psf/requests', false);
  });
});
