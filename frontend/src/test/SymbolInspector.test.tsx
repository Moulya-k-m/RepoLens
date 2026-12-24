import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { SymbolInspector } from '../components/explorer/SymbolInspector';
import { SymbolItem } from '../types/api';

const mockSymbols: SymbolItem[] = [
  {
    id: 1,
    name: 'request',
    symbol_type: 'function',
    parent_name: null,
    line_number: 45,
    end_line_number: 70,
    docstring: 'Constructs and sends a Request.',
    arguments: ['method', 'url', '**kwargs'],
    file_id: 2,
  },
  {
    id: 2,
    name: 'Session',
    symbol_type: 'class',
    parent_name: null,
    line_number: 90,
    end_line_number: 350,
    docstring: 'A Requests session.',
    arguments: [],
    file_id: 2,
  },
  {
    id: 3,
    name: 'send',
    symbol_type: 'method',
    parent_name: 'Session',
    line_number: 120,
    end_line_number: 180,
    docstring: 'Send a given request.',
    arguments: ['self', 'request', '**kwargs'],
    file_id: 2,
  },
];

describe('SymbolInspector Component', () => {
  it('renders extracted symbols with signatures and types', () => {
    render(<SymbolInspector symbols={mockSymbols} />);

    expect(screen.getByText('request')).toBeInTheDocument();
    expect(screen.getByText('(method, url, **kwargs)')).toBeInTheDocument();
    expect(screen.getAllByText('Session').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('send')).toBeInTheDocument();
  });

  it('filters symbols by type', () => {
    render(<SymbolInspector symbols={mockSymbols} />);

    const classFilterBtn = screen.getByRole('button', { name: 'class' });
    fireEvent.click(classFilterBtn);

    expect(screen.getByText('Session')).toBeInTheDocument();
    expect(screen.queryByText('request')).not.toBeInTheDocument();
  });
});
