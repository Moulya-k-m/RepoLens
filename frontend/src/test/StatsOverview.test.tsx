import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { StatsOverview } from '../components/dashboard/StatsOverview';
import { RepositoryStatistics } from '../types/api';

const mockStats: RepositoryStatistics = {
  total_files: 45,
  python_files: 37,
  total_lines: 12032,
  total_functions: 711,
  total_classes: 96,
  total_dependencies: 591,
  internal_dependencies: 295,
  external_dependencies: 296,
};

describe('StatsOverview Component', () => {
  it('renders all code intelligence statistics correctly', () => {
    render(<StatsOverview stats={mockStats} />);

    expect(screen.getByText('Analyzed Files')).toBeInTheDocument();
    expect(screen.getByText('37')).toBeInTheDocument();

    expect(screen.getByText('Lines of Code')).toBeInTheDocument();
    expect(screen.getByText('12,032')).toBeInTheDocument();

    expect(screen.getByText('Functions & Methods')).toBeInTheDocument();
    expect(screen.getByText('711')).toBeInTheDocument();

    expect(screen.getByText('Classes')).toBeInTheDocument();
    expect(screen.getByText('96')).toBeInTheDocument();

    expect(screen.getByText('Internal Imports')).toBeInTheDocument();
    expect(screen.getByText('295')).toBeInTheDocument();

    expect(screen.getByText('External Packages')).toBeInTheDocument();
    expect(screen.getByText('296')).toBeInTheDocument();
  });
});
