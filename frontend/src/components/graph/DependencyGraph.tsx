import React, { useEffect, useMemo, useState } from 'react';
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  Node,
  Edge,
  Handle,
  Position,
  MarkerType,
  NodeProps,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
  Network,
  Search,
  AlertTriangle,
  ExternalLink,
  Eye,
  Filter,
  Globe,
  RefreshCw,
} from 'lucide-react';
import { DependencyGraphData, DependencyGraphNode } from '../../types/api';

interface DependencyGraphProps {
  graphData: DependencyGraphData | null;
  isLoading: boolean;
  internalOnly: boolean;
  onToggleInternalOnly: (val: boolean) => void;
  onOpenFileByPath: (path: string) => void;
}

const CustomModuleNode: React.FC<NodeProps> = ({ data, selected }) => {
  const nodeData = data as unknown as DependencyGraphNode & { isDimmed?: boolean };
  const isExternal = nodeData.type === 'external';
  const isCycle = !!nodeData.in_cycle;
  const isPackage = nodeData.type === 'package';

  return (
    <div
      className={`min-w-[175px] max-w-[230px] rounded-xl border px-3 py-2 shadow-lg transition-all ${
        nodeData.isDimmed ? 'opacity-25' : 'opacity-100'
      } ${
        selected
          ? 'border-cyan-400 bg-slate-900 ring-2 ring-cyan-400/30'
          : isCycle
          ? 'border-rose-500/70 bg-rose-950/50'
          : isExternal
          ? 'border-amber-500/40 bg-amber-950/30'
          : isPackage
          ? 'border-purple-500/50 bg-purple-950/40'
          : 'border-slate-700 bg-slate-900/95'
      }`}
    >
      <Handle type="target" position={Position.Left} className="!h-2 !w-2 !bg-cyan-400 !border-slate-950" />

      <div className="flex items-center justify-between gap-2">
        <span className="truncate font-mono text-xs font-semibold text-white">
          {nodeData.label}
        </span>
        {isCycle && (
          <span className="rounded bg-rose-500/20 px-1 py-0.5 text-[9px] font-semibold text-rose-300">
            cycle
          </span>
        )}
        {isExternal && (
          <span className="rounded bg-amber-500/20 px-1 py-0.5 text-[9px] font-semibold text-amber-300">
            ext
          </span>
        )}
      </div>

      <div className="mt-1 truncate font-mono text-[10px] text-slate-400">
        {isExternal ? 'External Package' : nodeData.id}
      </div>

      {!isExternal && (
        <div className="mt-1.5 flex items-center gap-2 text-[10px] text-slate-500 font-mono">
          <span>{nodeData.lines}L</span>
          <span>•</span>
          <span>{nodeData.functions_count}f</span>
          <span>•</span>
          <span>in:{nodeData.in_degree ?? 0}</span>
        </div>
      )}

      <Handle type="source" position={Position.Right} className="!h-2 !w-2 !bg-purple-400 !border-slate-950" />
    </div>
  );
};

const nodeTypes = { moduleNode: CustomModuleNode };

export const DependencyGraph: React.FC<DependencyGraphProps> = ({
  graphData,
  isLoading,
  internalOnly,
  onToggleInternalOnly,
  onOpenFileByPath,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDir, setSelectedDir] = useState('ALL');
  const [hideIsolated, setHideIsolated] = useState(true);
  const [focusNeighborhood, setFocusNeighborhood] = useState(false);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);

  useEffect(() => {
    setSelectedNodeId(null);
    setFocusNeighborhood(false);
  }, [graphData?.total_nodes]);

  const directories = useMemo(() => {
    if (!graphData) return [];
    const dirs = new Set<string>();
    graphData.nodes.forEach((n) => {
      if (n.type === 'external') return;
      const dir = n.id.includes('/') ? n.id.split('/')[0] : '(root)';
      dirs.add(dir);
    });
    return Array.from(dirs).sort();
  }, [graphData]);

  const { flowNodes, flowEdges, selectedNodeDetails, hiddenIsolatedCount } = useMemo(() => {
    if (!graphData) {
      return {
        flowNodes: [] as Node[],
        flowEdges: [] as Edge[],
        selectedNodeDetails: null,
        hiddenIsolatedCount: 0,
      };
    }

    const connectedIds = new Set<string>();
    graphData.edges.forEach((e) => {
      connectedIds.add(e.source);
      connectedIds.add(e.target);
    });

    let isolatedCount = 0;
    let filteredRawNodes = graphData.nodes.filter((n) => {
      if (hideIsolated && !connectedIds.has(n.id) && graphData.edges.length > 0) {
        isolatedCount += 1;
        return false;
      }
      if (selectedDir !== 'ALL' && n.type !== 'external') {
        const dir = n.id.includes('/') ? n.id.split('/')[0] : '(root)';
        if (dir !== selectedDir) return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        if (!n.id.toLowerCase().includes(q) && !n.label.toLowerCase().includes(q)) return false;
      }
      return true;
    });

    // Cap overly dense graphs cleanly at 100 nodes for crisp readability
    if (filteredRawNodes.length > 100) {
      filteredRawNodes = [...filteredRawNodes]
        .sort((a, b) => (b.in_degree ?? 0) + (b.out_degree ?? 0) - ((a.in_degree ?? 0) + (a.out_degree ?? 0)))
        .slice(0, 100);
    }

    const visibleSet = new Set(filteredRawNodes.map((n) => n.id));
    let filteredRawEdges = graphData.edges.filter(
      (e) => visibleSet.has(e.source) && visibleSet.has(e.target)
    );

    // Neighborhood focus mode
    let neighborSet: Set<string> | null = null;
    if (selectedNodeId && visibleSet.has(selectedNodeId)) {
      neighborSet = new Set<string>([selectedNodeId]);
      filteredRawEdges.forEach((e) => {
        if (e.source === selectedNodeId) neighborSet!.add(e.target);
        if (e.target === selectedNodeId) neighborSet!.add(e.source);
      });

      if (focusNeighborhood) {
        filteredRawNodes = filteredRawNodes.filter((n) => neighborSet!.has(n.id));
        filteredRawEdges = filteredRawEdges.filter(
          (e) => e.source === selectedNodeId || e.target === selectedNodeId
        );
      }
    }

    // Deterministic layered layout:
    // Column 0: entry / root callers (out > 0, in == 0)
    // Middle columns: internal modules sorted by directory & in_degree
    // Last column: external packages (if shown) or leaf modules (out == 0)
    const buckets: Record<number, DependencyGraphNode[]> = { 0: [], 1: [], 2: [], 3: [] };
    filteredRawNodes.forEach((n) => {
      if (n.type === 'external') {
        buckets[3].push(n);
      } else if ((n.in_degree ?? 0) === 0 && (n.out_degree ?? 0) > 0) {
        buckets[0].push(n);
      } else if ((n.out_degree ?? 0) === 0 && (n.in_degree ?? 0) > 0) {
        buckets[2].push(n);
      } else {
        buckets[1].push(n);
      }
    });

    // If everything landed in bucket 1, spread cleanly into a grid
    const nonEmptyBuckets = Object.values(buckets).filter((b) => b.length > 0).length;
    const positionedNodes: Node[] = [];

    if (nonEmptyBuckets <= 1) {
      const cols = Math.max(2, Math.ceil(Math.sqrt(filteredRawNodes.length)));
      filteredRawNodes.forEach((n, idx) => {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        positionedNodes.push({
          id: n.id,
          type: 'moduleNode',
          position: { x: col * 270, y: row * 115 },
          data: {
            ...n,
            isDimmed: neighborSet ? !neighborSet.has(n.id) : false,
          },
        });
      });
    } else {
      let currentX = 0;
      [0, 1, 2, 3].forEach((colIdx) => {
        const items = buckets[colIdx];
        if (!items || items.length === 0) return;

        // Sub-wrap tall columns into sub-columns of max 10 nodes
        const maxPerCol = 10;
        items.sort((a, b) => a.id.localeCompare(b.id));
        items.forEach((n, idx) => {
          const subCol = Math.floor(idx / maxPerCol);
          const row = idx % maxPerCol;
          positionedNodes.push({
            id: n.id,
            type: 'moduleNode',
            position: {
              x: currentX + subCol * 260,
              y: row * 110,
            },
            data: {
              ...n,
              isDimmed: neighborSet ? !neighborSet.has(n.id) : false,
            },
          });
        });
        const subColsUsed = Math.ceil(items.length / maxPerCol);
        currentX += subColsUsed * 300;
      });
    }

    const cycleNodesSet = new Set((graphData.circular_dependencies || []).flat());
    const flowEdgesList: Edge[] = filteredRawEdges.map((e) => {
      const isHighlighted =
        selectedNodeId && (e.source === selectedNodeId || e.target === selectedNodeId);
      const isCycleEdge = cycleNodesSet.has(e.source) && cycleNodesSet.has(e.target);

      return {
        id: e.id,
        source: e.source,
        target: e.target,
        animated: !!isHighlighted || isCycleEdge,
        label: e.symbols.slice(0, 2).join(', '),
        labelStyle: { fill: '#94A3B8', fontSize: 10 },
        labelBgStyle: { fill: '#0F172A', fillOpacity: 0.85 },
        style: {
          stroke: isCycleEdge
            ? '#F43F5E'
            : isHighlighted
            ? '#06B6D4'
            : e.is_internal
            ? '#6366F1'
            : '#F59E0B',
          strokeWidth: isHighlighted ? 2.4 : 1.4,
          opacity: neighborSet && !isHighlighted ? 0.15 : 0.85,
        },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: isCycleEdge ? '#F43F5E' : isHighlighted ? '#06B6D4' : '#6366F1',
        },
      };
    });

    const activeRaw = selectedNodeId
      ? graphData.nodes.find((n) => n.id === selectedNodeId) || null
      : null;

    const details = activeRaw
      ? {
          node: activeRaw,
          outgoing: graphData.edges.filter((e) => e.source === activeRaw.id),
          incoming: graphData.edges.filter((e) => e.target === activeRaw.id),
        }
      : null;

    return {
      flowNodes: positionedNodes,
      flowEdges: flowEdgesList,
      selectedNodeDetails: details,
      hiddenIsolatedCount: isolatedCount,
    };
  }, [graphData, hideIsolated, selectedDir, searchQuery, selectedNodeId, focusNeighborhood]);

  if (isLoading) {
    return (
      <div className="flex h-[600px] items-center justify-center rounded-2xl border border-slate-800 bg-slate-900/60 text-xs text-slate-400">
        <RefreshCw className="mr-2 h-4 w-4 animate-spin text-cyan-400" />
        Loading dependency graph...
      </div>
    );
  }

  if (!graphData || graphData.nodes.length === 0) {
    return (
      <div className="flex h-[480px] flex-col items-center justify-center rounded-2xl border border-slate-800 bg-slate-900/60 p-8 text-center">
        <Network className="h-10 w-10 text-slate-700 mb-3" />
        <h3 className="text-sm font-semibold text-slate-300">No Dependency Graph Data</h3>
        <p className="mt-1 text-xs text-slate-500 max-w-md">
          This repository did not contain resolvable module imports among the indexed files.
        </p>
      </div>
    );
  }

  const cycles = graphData.circular_dependencies || [];

  return (
    <div className="space-y-4">
      {/* Circular Dependency Alert */}
      {cycles.length > 0 && (
        <div className="flex items-start gap-3 rounded-xl border border-rose-500/30 bg-rose-950/20 px-4 py-3 text-xs text-rose-200">
          <AlertTriangle className="h-4 w-4 flex-shrink-0 text-rose-400 mt-0.5" />
          <div>
            <span className="font-semibold text-rose-300">
              {cycles.length} Circular Dependency Cycle(s) Detected:
            </span>{' '}
            <span className="font-mono text-rose-200/90">
              {cycles[0].join(' -> ')} {'->'} {cycles[0][0]}
            </span>
          </div>
        </div>
      )}

      {/* Graph Controls Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter nodes..."
              className="rounded-lg border border-slate-800 bg-slate-950 py-1.5 pl-8 pr-3 text-xs text-white placeholder-slate-500 focus:border-purple-500 focus:outline-none"
            />
          </div>

          {directories.length > 1 && (
            <div className="flex items-center gap-1.5">
              <Filter className="h-3.5 w-3.5 text-slate-500" />
              <select
                value={selectedDir}
                onChange={(e) => setSelectedDir(e.target.value)}
                className="rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none"
              >
                <option value="ALL">All Directories</option>
                {directories.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
          )}

          <button
            onClick={() => setHideIsolated((v) => !v)}
            className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs transition-colors ${
              hideIsolated
                ? 'border-purple-500/40 bg-purple-500/15 text-purple-200'
                : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-white'
            }`}
          >
            <Eye className="h-3.5 w-3.5" />
            <span>
              {hideIsolated ? `Connected Only (${hiddenIsolatedCount} isolated hidden)` : 'Show All Files'}
            </span>
          </button>

          <button
            onClick={() => onToggleInternalOnly(!internalOnly)}
            className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs transition-colors ${
              !internalOnly
                ? 'border-amber-500/40 bg-amber-500/15 text-amber-200'
                : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-white'
            }`}
          >
            <Globe className="h-3.5 w-3.5" />
            <span>{internalOnly ? 'Internal Modules Only' : 'Including Top External Packages'}</span>
          </button>
        </div>

        <div className="flex items-center gap-3 text-xs text-slate-400 font-mono">
          <span>{flowNodes.length} nodes</span>
          <span>•</span>
          <span>{flowEdges.length} edges</span>
        </div>
      </div>

      {/* Main Graph + Node Inspector Split */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div
          className={`${
            selectedNodeDetails ? 'lg:col-span-8' : 'lg:col-span-12'
          } h-[580px] overflow-hidden rounded-2xl border border-slate-800 bg-[#070B14] shadow-2xl`}
        >
          <ReactFlow
            nodes={flowNodes}
            edges={flowEdges}
            nodeTypes={nodeTypes}
            onNodeClick={(_, node) => setSelectedNodeId(node.id)}
            onPaneClick={() => {
              setSelectedNodeId(null);
              setFocusNeighborhood(false);
            }}
            fitView
            minZoom={0.2}
            maxZoom={2}
            proOptions={{ hideAttribution: true }}
          >
            <Background color="#1E293B" gap={20} size={1} />
            <Controls className="!bg-slate-900 !border-slate-800 !fill-slate-300" />
            <MiniMap
              nodeColor={(n) =>
                (n.data as any)?.in_cycle ? '#F43F5E' : (n.data as any)?.type === 'external' ? '#F59E0B' : '#8B5CF6'
              }
              maskColor="rgba(11, 15, 25, 0.8)"
              className="!bg-slate-900 !border-slate-800"
            />
          </ReactFlow>
        </div>

        {selectedNodeDetails && (
          <div className="lg:col-span-4 rounded-2xl border border-slate-800 bg-slate-900/80 p-4 shadow-xl flex flex-col max-h-[580px]">
            <div className="border-b border-slate-800 pb-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-bold text-cyan-300 truncate">
                  {selectedNodeDetails.node.id}
                </span>
                {selectedNodeDetails.node.type !== 'external' && (
                  <button
                    onClick={() => onOpenFileByPath(selectedNodeDetails.node.id)}
                    className="flex items-center gap-1 rounded-lg bg-purple-600/20 border border-purple-500/40 px-2.5 py-1 text-[11px] font-medium text-purple-200 hover:bg-purple-600/30"
                  >
                    <span>Open Code</span>
                    <ExternalLink className="h-3 w-3" />
                  </button>
                )}
              </div>

              <div className="mt-2 flex flex-wrap gap-2 text-[11px] text-slate-400">
                <span>Role: {selectedNodeDetails.node.role || selectedNodeDetails.node.type}</span>
                {selectedNodeDetails.node.lines > 0 && (
                  <span>• {selectedNodeDetails.node.lines} lines</span>
                )}
                <span>• Complexity: {selectedNodeDetails.node.complexity ?? 1}</span>
              </div>

              <button
                onClick={() => setFocusNeighborhood((v) => !v)}
                className={`mt-3 w-full rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                  focusNeighborhood
                    ? 'border-cyan-500/50 bg-cyan-500/15 text-cyan-200'
                    : 'border-slate-700 bg-slate-800/70 text-slate-300 hover:text-white'
                }`}
              >
                {focusNeighborhood ? 'Exit Neighborhood Focus' : 'Isolate Direct Neighbors'}
              </button>
            </div>

            <div className="flex-1 overflow-y-auto py-3 space-y-4 text-xs">
              <div>
                <h4 className="font-semibold text-slate-300 mb-1.5">
                  Imports ({selectedNodeDetails.outgoing.length})
                </h4>
                {selectedNodeDetails.outgoing.length === 0 ? (
                  <p className="text-slate-500">No outgoing imports shown.</p>
                ) : (
                  <div className="space-y-1.5">
                    {selectedNodeDetails.outgoing.map((edge) => (
                      <button
                        key={edge.id}
                        onClick={() => setSelectedNodeId(edge.target)}
                        className="w-full rounded-lg border border-slate-800 bg-slate-950/60 p-2 text-left hover:border-cyan-500/40"
                      >
                        <div className="font-mono text-cyan-300 truncate">{edge.target}</div>
                        {edge.symbols.length > 0 && (
                          <div className="mt-0.5 text-[10px] text-slate-500 truncate">
                            symbols: {edge.symbols.join(', ')}
                          </div>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <h4 className="font-semibold text-slate-300 mb-1.5">
                  Imported By ({selectedNodeDetails.incoming.length})
                </h4>
                {selectedNodeDetails.incoming.length === 0 ? (
                  <p className="text-slate-500">No internal modules import this node.</p>
                ) : (
                  <div className="space-y-1.5">
                    {selectedNodeDetails.incoming.map((edge) => (
                      <button
                        key={edge.id}
                        onClick={() => setSelectedNodeId(edge.source)}
                        className="w-full rounded-lg border border-slate-800 bg-slate-950/60 p-2 text-left hover:border-purple-500/40"
                      >
                        <div className="font-mono text-purple-300 truncate">{edge.source}</div>
                        {edge.symbols.length > 0 && (
                          <div className="mt-0.5 text-[10px] text-slate-500 truncate">
                            imports: {edge.symbols.join(', ')}
                          </div>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
