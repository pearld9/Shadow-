import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent,
} from 'react';
import { useReducedMotion } from 'motion/react';
import {
  AlertTriangle,
  Compass,
  ExternalLink,
  GitBranch,
  Maximize2,
  Move,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  ConfidenceLevel,
  ConstellationCategory,
  ConstellationNode,
  NavSection,
  ShadowWorkspaceData,
} from '../types/shadow.ts';

interface PrivacyConstellationViewProps {
  workspace: ShadowWorkspaceData;
  isAuthenticated: boolean;
  onSignIn: () => void;
  onAddNode: (node: {
    name: string;
    category: ConstellationCategory;
    relationshipRole: string;
    sharedDataTypes: string;
    visibilitySetting: 'Public' | 'Friends-Only' | 'Private';
  }) => Promise<void>;
  onUpdateVisibility: (
    nodeId: number,
    visibilitySetting: 'Public' | 'Friends-Only' | 'Private',
  ) => Promise<void>;
  onDeleteNode: (nodeId: number) => Promise<void>;
  onNavigate: (section: NavSection) => void;
}

const CATEGORIES: ConstellationCategory[] = [
  'Friends',
  'Family',
  'School',
  'Sports',
  'Organizations',
  'Online Communities',
];

const CATEGORY_ANGLES: Record<ConstellationCategory, number> = {
  Friends: -90,
  Family: -30,
  School: 30,
  Sports: 90,
  Organizations: 150,
  'Online Communities': 210,
};

const STOP_WORDS = new Set([
  'shared',
  'public',
  'private',
  'friends',
  'group',
  'club',
  'member',
  'data',
  'only',
  'photos',
  'albums',
  'tags',
  'your',
  'with',
  'from',
  'that',
  'this',
  'into',
  'list',
  'when',
  'even',
  'also',
  'over',
  'near',
]);

function extractSignalTokens(node: ConstellationNode, knownHandles: string[]): string[] {
  const raw = `${node.name} ${node.sharedDataTypes} ${node.reasoning} ${node.relationshipRole}`.toLowerCase();
  const tokens = raw
    .replace(/[^a-z0-9_.\- ]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !STOP_WORDS.has(w));
  const matchedHandles = knownHandles.filter((h) => h && raw.includes(h.toLowerCase()));
  return Array.from(new Set([...matchedHandles, ...tokens]));
}

interface CrossConnection {
  id: string;
  nodeA: ConstellationNode;
  nodeB: ConstellationNode;
  sharedSignals: string[];
  reason: string;
  isSensitive: boolean;
  isInferred: boolean;
}

type SelectedEdge =
  | {
      kind: 'hub-link';
      id: string;
      node: ConstellationNode;
      reason: string;
      isSensitive: boolean;
    }
  | {
      kind: 'cross-link';
      id: string;
      connection: CrossConnection;
    };

export function PrivacyConstellationView({
  workspace,
  isAuthenticated,
  onSignIn,
  onAddNode,
  onUpdateVisibility,
  onDeleteNode,
  onNavigate,
}: PrivacyConstellationViewProps) {
  const prefersReducedMotion = useReducedMotion();
  const svgRef = useRef<SVGSVGElement | null>(null);

  // Filters & search
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCat, setFilterCat] = useState<'All' | ConstellationCategory>('All');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'verified' | 'inferred' | 'curated'>('all');
  const [confidenceFilter, setConfidenceFilter] = useState<'All' | ConfidenceLevel>('All');
  const [riskFilter, setRiskFilter] = useState<'All' | 'High' | 'Moderate' | 'Low'>('All');

  // Selection & expandable node state
  const [selectedNodeId, setSelectedNodeId] = useState<number | null>(
    workspace.constellation[0]?.id ?? null,
  );
  const [expandedNodeId, setExpandedNodeId] = useState<number | null>(null);
  const [selectedEdge, setSelectedEdge] = useState<SelectedEdge | null>(null);

  // Form state
  const [showAddForm, setShowAddForm] = useState(false);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<ConstellationCategory>('Friends');
  const [role, setRole] = useState('');
  const [sharedData, setSharedData] = useState('');
  const [visibility, setVisibility] = useState<'Public' | 'Friends-Only' | 'Private'>('Friends-Only');
  const [saving, setSaving] = useState(false);
  const [updatingVis, setUpdatingVis] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  // Viewport zoom, pan, and draggable node offsets
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [nodeOffsets, setNodeOffsets] = useState<Record<number, { dx: number; dy: number }>>({});
  const [panning, setPanning] = useState(false);
  const [draggingNode, setDraggingNode] = useState<{
    id: number;
    startClientX: number;
    startClientY: number;
    origDx: number;
    origDy: number;
    moved: boolean;
  } | null>(null);
  const panOriginRef = useRef({ x: 0, y: 0 });

  // Auto-select newest node when constellation updates (e.g. after Footprint Analysis or adding node)
  useEffect(() => {
    if (workspace.constellation.length === 0) {
      setSelectedNodeId(null);
      setExpandedNodeId(null);
      setSelectedEdge(null);
      return;
    }
    setSelectedNodeId((prev) =>
      prev && workspace.constellation.some((n) => n.id === prev)
        ? prev
        : workspace.constellation[0].id,
    );
  }, [workspace.constellation]);

  const visibleNodes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return workspace.constellation.filter((n) => {
      const matchesCat = filterCat === 'All' || n.category === filterCat;
      const matchesSource =
        sourceFilter === 'all'
          ? true
          : sourceFilter === 'verified'
            ? n.verificationType === 'grounded_web' || n.verificationType === 'user_supplied'
            : sourceFilter === 'inferred'
              ? n.verificationType === 'ai_inference'
              : n.sourceModule === 'user_curated';
      const matchesConfidence = confidenceFilter === 'All' || n.confidence === confidenceFilter;
      const matchesRisk = riskFilter === 'All' || n.exposureLevel === riskFilter;
      const matchesSearch =
        !q ||
        n.name.toLowerCase().includes(q) ||
        n.relationshipRole.toLowerCase().includes(q) ||
        n.sharedDataTypes.toLowerCase().includes(q) ||
        n.reasoning.toLowerCase().includes(q) ||
        n.category.toLowerCase().includes(q);
      return matchesCat && matchesSource && matchesConfidence && matchesRisk && matchesSearch;
    });
  }, [workspace.constellation, filterCat, sourceFilter, confidenceFilter, riskFilter, searchQuery]);

  // Real data-driven cross-node correlations derived strictly from workspace tokens, URLs, and shared handles
  const crossConnections = useMemo<CrossConnection[]>(() => {
    const knownHandles = workspace.submissions
      .map((s) => s.username?.trim())
      .filter((u): u is string => Boolean(u));

    const connections: CrossConnection[] = [];
    for (let i = 0; i < visibleNodes.length; i++) {
      for (let j = i + 1; j < visibleNodes.length; j++) {
        const a = visibleNodes[i];
        const b = visibleNodes[j];

        const tokensA = extractSignalTokens(a, knownHandles);
        const tokensB = new Set(extractSignalTokens(b, knownHandles));
        const overlap = tokensA.filter((t) => tokensB.has(t));

        let sameDomain: string | null = null;
        if (a.sourceUrl && b.sourceUrl) {
          try {
            const domA = new URL(a.sourceUrl).hostname;
            const domB = new URL(b.sourceUrl).hostname;
            if (domA && domA === domB) sameDomain = domA;
          } catch {
            // ignore malformed URL
          }
        }

        const dualPublicBridge =
          a.category !== b.category &&
          a.visibilitySetting === 'Public' &&
          b.visibilitySetting === 'Public' &&
          a.exposureLevel === 'High' &&
          b.exposureLevel === 'High';

        if (overlap.length > 0 || sameDomain || dualPublicBridge) {
          const signals = Array.from(
            new Set([
              ...overlap.slice(0, 3),
              ...(sameDomain ? [`domain: ${sameDomain}`] : []),
              ...(dualPublicBridge && overlap.length === 0 ? ['Simultaneous Public High-Exposure tie'] : []),
            ]),
          );
          const isSensitive =
            a.exposureLevel === 'High' ||
            b.exposureLevel === 'High' ||
            (a.visibilitySetting === 'Public' && b.visibilitySetting === 'Public');
          const isInferred =
            a.verificationType === 'ai_inference' ||
            b.verificationType === 'ai_inference' ||
            overlap.length === 0;

          const reason =
            overlap.length > 0
              ? `Both "${a.name}" (${a.category}) and "${b.name}" (${b.category}) expose overlapping identifiers/signals (${overlap.slice(0, 3).join(', ')}), enabling an observer to bridge separate life contexts.`
              : sameDomain
                ? `Both ties reference sources hosted on ${sameDomain}, creating a shared technical provenance anchor.`
                : `Both "${a.name}" and "${b.name}" are publicly visible with High exposure across ${a.category} and ${b.category}, compounding cross-domain triangulation risk.`;

          connections.push({
            id: `cross-${Math.min(a.id, b.id)}-${Math.max(a.id, b.id)}`,
            nodeA: a,
            nodeB: b,
            sharedSignals: signals,
            reason,
            isSensitive,
            isInferred,
          });
        }
      }
    }
    return connections.slice(0, 12);
  }, [visibleNodes, workspace.submissions]);

  const positioned = useMemo(() => {
    const cx = 380;
    const cy = 260;
    const catOrbit = 126;
    const nodeOrbit = 212;

    const categoryHubs = CATEGORIES.map((cat) => {
      const rad = (CATEGORY_ANGLES[cat] * Math.PI) / 180;
      const count = visibleNodes.filter((n) => n.category === cat).length;
      return {
        category: cat,
        count,
        x: cx + Math.cos(rad) * catOrbit,
        y: cy + Math.sin(rad) * catOrbit,
      };
    });

    const grouped: Record<string, ConstellationNode[]> = {};
    for (const n of visibleNodes) {
      grouped[n.category] = grouped[n.category] ?? [];
      grouped[n.category].push(n);
    }

    const leaves = visibleNodes.map((node) => {
      const siblings = grouped[node.category] || [node];
      const idx = siblings.findIndex((s) => s.id === node.id);
      const baseAngle = CATEGORY_ANGLES[node.category] ?? 0;
      const spread = siblings.length > 1 ? (idx - (siblings.length - 1) / 2) * 26 : 0;
      const rad = ((baseAngle + spread) * Math.PI) / 180;
      const hub = categoryHubs.find((h) => h.category === node.category)!;
      const offset = nodeOffsets[node.id] ?? { dx: 0, dy: 0 };

      return {
        node,
        hub,
        x: cx + Math.cos(rad) * nodeOrbit + offset.dx,
        y: cy + Math.sin(rad) * nodeOrbit + offset.dy,
      };
    });

    const leafMap = new Map(leaves.map((l) => [l.node.id, l]));
    return { cx, cy, categoryHubs, leaves, leafMap };
  }, [visibleNodes, nodeOffsets]);

  const selectedNode: ConstellationNode | null =
    visibleNodes.find((n) => n.id === selectedNodeId) ?? visibleNodes[0] ?? null;

  const relatedNodeIds = useMemo(() => {
    const set = new Set<number>();
    if (!selectedNode) return set;
    set.add(selectedNode.id);
    for (const c of crossConnections) {
      if (c.nodeA.id === selectedNode.id) set.add(c.nodeB.id);
      if (c.nodeB.id === selectedNode.id) set.add(c.nodeA.id);
    }
    return set;
  }, [selectedNode, crossConnections]);

  // Supporting workspace inferences linked to selected node
  const nodeCorrelatedInferences = useMemo(() => {
    if (!selectedNode) return [];
    const tokens = extractSignalTokens(
      selectedNode,
      workspace.submissions.map((s) => s.username?.trim() || '').filter(Boolean),
    );
    return workspace.inferences.filter((inf) => {
      const hay = `${inf.identifiedInfo} ${inf.potentialInference} ${inf.sourceAttribution}`.toLowerCase();
      return (
        hay.includes(selectedNode.name.toLowerCase()) ||
        tokens.some((t) => t.length >= 5 && hay.includes(t))
      );
    });
  }, [selectedNode, workspace.inferences, workspace.submissions]);

  const handleSvgPointerDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    if ((e.target as Element).closest('[data-constellation-interactive="true"]')) return;
    setPanning(true);
    panOriginRef.current = { x: e.clientX - pan.x, y: e.clientY - pan.y };
  };

  const handleSvgPointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (draggingNode) {
      const rect = svgRef.current?.getBoundingClientRect();
      const scaleToViewBoxX = rect ? (760 / rect.width) / zoom : 1 / zoom;
      const scaleToViewBoxY = rect ? (520 / rect.height) / zoom : 1 / zoom;
      const deltaX = (e.clientX - draggingNode.startClientX) * scaleToViewBoxX;
      const deltaY = (e.clientY - draggingNode.startClientY) * scaleToViewBoxY;
      const moved = Math.hypot(e.clientX - draggingNode.startClientX, e.clientY - draggingNode.startClientY) > 4;
      if (moved && !draggingNode.moved) {
        setDraggingNode((prev) => (prev ? { ...prev, moved: true } : null));
      }
      setNodeOffsets((prev) => ({
        ...prev,
        [draggingNode.id]: {
          dx: Math.max(-220, Math.min(220, draggingNode.origDx + deltaX)),
          dy: Math.max(-180, Math.min(180, draggingNode.origDy + deltaY)),
        },
      }));
      return;
    }

    if (panning) {
      setPan({ x: e.clientX - panOriginRef.current.x, y: e.clientY - panOriginRef.current.y });
    }
  };

  const handleSvgPointerUp = () => {
    if (draggingNode && !draggingNode.moved) {
      setSelectedEdge(null);
      setSelectedNodeId(draggingNode.id);
    }
    setDraggingNode(null);
    setPanning(false);
  };

  const handleWheel = (e: WheelEvent<HTMLDivElement>) => {
    if (!e.ctrlKey && Math.abs(e.deltaY) < 4) return;
    const factor = e.deltaY < 0 ? 1.08 : 0.92;
    setZoom((z) => Math.max(0.6, Math.min(2.1, Number((z * factor).toFixed(2)))));
  };

  const fitToScreen = () => {
    if (positioned.leaves.length === 0) {
      setZoom(1);
      setPan({ x: 0, y: 0 });
      return;
    }
    const xs = [positioned.cx, ...positioned.leaves.map((l) => l.x)];
    const ys = [positioned.cy, ...positioned.leaves.map((l) => l.y)];
    const minX = Math.min(...xs) - 70;
    const maxX = Math.max(...xs) + 70;
    const minY = Math.min(...ys) - 60;
    const maxY = Math.max(...ys) + 60;
    const spanX = Math.max(240, maxX - minX);
    const spanY = Math.max(200, maxY - minY);
    const targetZoom = Math.max(0.65, Math.min(1.55, Math.min(760 / spanX, 520 / spanY)));
    const midX = (minX + maxX) / 2;
    const midY = (minY + maxY) / 2;
    setZoom(Number(targetZoom.toFixed(2)));
    setPan({
      x: Math.round((positioned.cx - midX) * targetZoom),
      y: Math.round((positioned.cy - midY) * targetZoom),
    });
  };

  const resetAll = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setNodeOffsets({});
  };

  const clearFilters = () => {
    setSearchQuery('');
    setFilterCat('All');
    setSourceFilter('all');
    setConfidenceFilter('All');
    setRiskFilter('All');
  };

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    filterCat !== 'All' ||
    sourceFilter !== 'all' ||
    confidenceFilter !== 'All' ||
    riskFilter !== 'All';

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !role.trim() || !sharedData.trim()) return;
    setSaving(true);
    try {
      await onAddNode({
        name: name.trim(),
        category,
        relationshipRole: role.trim(),
        sharedDataTypes: sharedData.trim(),
        visibilitySetting: visibility,
      });
      setName('');
      setRole('');
      setSharedData('');
      setShowAddForm(false);
    } finally {
      setSaving(false);
    }
  };

  const handleVisibilityChange = async (
    nodeId: number,
    vis: 'Public' | 'Friends-Only' | 'Private',
  ) => {
    setUpdatingVis(true);
    try {
      await onUpdateVisibility(nodeId, vis);
    } finally {
      setUpdatingVis(false);
    }
  };

  const handleDelete = async (nodeId: number) => {
    setDeletingId(nodeId);
    try {
      await onDeleteNode(nodeId);
      if (expandedNodeId === nodeId) setExpandedNodeId(null);
      if (selectedEdge?.kind === 'hub-link' && selectedEdge.node.id === nodeId) {
        setSelectedEdge(null);
      }
    } finally {
      setDeletingId(null);
    }
  };

  const highRiskCount = visibleNodes.filter((n) => n.exposureLevel === 'High').length;
  const verifiedCount = visibleNodes.filter(
    (n) => n.verificationType === 'grounded_web' || n.verificationType === 'user_supplied',
  ).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-white/[0.08]">
        <div className="space-y-1.5">
          <div className="text-xs text-zinc-400">
            Privacy Constellation · {workspace.isDemoData ? 'DEMO DATA · Fictional relationships' : 'PERSONAL NETWORK'}
            <span className="mx-1.5 text-zinc-600">·</span>
            <span className="font-mono-tabular text-zinc-300">
              {visibleNodes.length} nodes · {crossConnections.length} cross-links · {highRiskCount} high exposure
            </span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-white">
            Interactive Exposure Intelligence Network
          </h1>
          <p className="text-sm text-zinc-400 max-w-2xl">
            Explore how social ties, clubs, and discovered web sources interconnect around your Digital Twin. Drag nodes to rearrange, double-click to expand on canvas, or click any edge to inspect why two signals link.
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start md:self-auto">
          <button
            type="button"
            onClick={() => onNavigate('digital-identity')}
            className="px-3.5 py-2 rounded-lg bg-[#151722] hover:bg-[#1C1F2E] border border-white/[0.08] text-xs font-medium text-zinc-200 transition-colors whitespace-nowrap cursor-pointer"
          >
            Analyze New Source
          </button>
          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="px-3.5 py-2 rounded-lg bg-[#7C6CF6] hover:bg-[#6D5CE7] text-xs font-medium text-white transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{showAddForm ? 'Close Form' : 'Add Tie'}</span>
          </button>
        </div>
      </section>

      {showAddForm && (
        <form
          onSubmit={handleCreate}
          className="rounded-xl bg-[#101117] border border-white/[0.09] p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 items-end"
        >
          <div>
            <label className="block text-xs text-zinc-400 mb-1.5">Entity or Relationship Label</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Campus Robotics Club"
              className="w-full rounded-lg bg-[#08080C] border border-white/[0.1] px-3 py-2 text-xs text-white focus:outline-none focus:border-[#7C6CF6]"
            />
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1.5">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as ConstellationCategory)}
              className="w-full rounded-lg bg-[#08080C] border border-white/[0.1] px-3 py-2 text-xs text-white focus:outline-none focus:border-[#7C6CF6]"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1.5">Relationship Role</label>
            <input
              type="text"
              required
              value={role}
              onChange={(e) => setRole(e.target.value)}
              placeholder="e.g., Team member"
              className="w-full rounded-lg bg-[#08080C] border border-white/[0.1] px-3 py-2 text-xs text-white focus:outline-none focus:border-[#7C6CF6]"
            />
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1.5">Shared Data Types</label>
            <input
              type="text"
              required
              value={sharedData}
              onChange={(e) => setSharedData(e.target.value)}
              placeholder="e.g., Event photos, city, handle"
              className="w-full rounded-lg bg-[#08080C] border border-white/[0.1] px-3 py-2 text-xs text-white focus:outline-none focus:border-[#7C6CF6]"
            />
          </div>
          <div className="flex items-center gap-2">
            <select
              value={visibility}
              onChange={(e) => setVisibility(e.target.value as 'Public' | 'Friends-Only' | 'Private')}
              aria-label="Visibility boundary"
              className="flex-1 rounded-lg bg-[#08080C] border border-white/[0.1] px-3 py-2 text-xs text-white focus:outline-none focus:border-[#7C6CF6]"
            >
              <option value="Public">Public</option>
              <option value="Friends-Only">Friends-Only</option>
              <option value="Private">Private</option>
            </select>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-[#7C6CF6] hover:bg-[#6D5CE7] text-xs font-medium text-white cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              {saving ? 'Adding...' : 'Save Tie'}
            </button>
          </div>
        </form>
      )}

      {/* Search & Multi-Dimensional Filter Toolbar */}
      <div className="rounded-xl bg-[#101117] border border-white/[0.08] p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 flex-1">
            <div className="relative flex-1 min-w-[200px] max-w-xs">
              <Search className="h-3.5 w-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search nodes, shared metadata, roles..."
                className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[#08080C] border border-white/[0.1] text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#7C6CF6]"
              />
            </div>

            <select
              aria-label="Filter by source provenance"
              value={sourceFilter}
              onChange={(e) =>
                setSourceFilter(e.target.value as 'all' | 'verified' | 'inferred' | 'curated')
              }
              className="rounded-lg bg-[#08080C] border border-white/[0.1] px-3 py-1.5 text-xs text-zinc-200 focus:outline-none focus:border-[#7C6CF6]"
            >
              <option value="all">Source: All ({workspace.constellation.length})</option>
              <option value="verified">Grounded / User-Supplied ({verifiedCount})</option>
              <option value="inferred">AI Inferred Only</option>
              <option value="curated">User Curated</option>
            </select>

            <select
              aria-label="Filter by confidence level"
              value={confidenceFilter}
              onChange={(e) => setConfidenceFilter(e.target.value as 'All' | ConfidenceLevel)}
              className="rounded-lg bg-[#08080C] border border-white/[0.1] px-3 py-1.5 text-xs text-zinc-200 focus:outline-none focus:border-[#7C6CF6]"
            >
              <option value="All">Confidence: All</option>
              <option value="High">High Confidence</option>
              <option value="Medium">Medium Confidence</option>
              <option value="Low">Low Confidence</option>
            </select>

            <select
              aria-label="Filter by exposure risk level"
              value={riskFilter}
              onChange={(e) => setRiskFilter(e.target.value as 'All' | 'High' | 'Moderate' | 'Low')}
              className="rounded-lg bg-[#08080C] border border-white/[0.1] px-3 py-1.5 text-xs text-zinc-200 focus:outline-none focus:border-[#7C6CF6]"
            >
              <option value="All">Risk: All</option>
              <option value="High">High Exposure</option>
              <option value="Moderate">Moderate Exposure</option>
              <option value="Low">Low Exposure</option>
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="px-2.5 py-1.5 rounded-lg text-xs text-[#9D91FF] hover:text-white hover:bg-white/[0.05] flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <X className="h-3 w-3" />
                <span>Clear filters</span>
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5 pt-2 border-t border-white/[0.06]">
          {(['All', ...CATEGORIES] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setFilterCat(cat)}
              className={`px-3 py-1 rounded-md text-xs transition-colors cursor-pointer whitespace-nowrap ${
                filterCat === cat
                  ? 'bg-white/[0.12] text-white font-medium'
                  : 'text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.04]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Main Network Graph + Intelligence Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Interactive Network Viewport */}
        <div className="lg:col-span-7 xl:col-span-8 rounded-xl bg-[#101117] border border-white/[0.08] p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
            <div className="flex items-center gap-2">
              <Move className="h-3.5 w-3.5 text-[#9D91FF]" />
              <span>Drag nodes to reposition · Drag background to pan · Scroll or use controls</span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Zoom out"
                onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.15).toFixed(2))))}
                className="p-1.5 rounded-md bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 transition-colors cursor-pointer"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <span className="font-mono-tabular w-11 text-center text-zinc-300">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                aria-label="Zoom in"
                onClick={() => setZoom((z) => Math.min(2.1, Number((z + 0.15).toFixed(2))))}
                className="p-1.5 rounded-md bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 transition-colors cursor-pointer"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={fitToScreen}
                aria-label="Fit network to screen"
                className="px-2.5 py-1 rounded-md bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Maximize2 className="h-3 w-3" />
                <span>Fit</span>
              </button>
              <button
                type="button"
                onClick={resetAll}
                aria-label="Reset zoom, pan, and node positions"
                className="px-2.5 py-1 rounded-md bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Reset</span>
              </button>
            </div>
          </div>

          <div
            onWheel={handleWheel}
            className="relative overflow-hidden rounded-xl bg-[#07080C] border border-white/[0.07]"
          >
            <svg
              ref={svgRef}
              viewBox="0 0 760 520"
              onPointerDown={handleSvgPointerDown}
              onPointerMove={handleSvgPointerMove}
              onPointerUp={handleSvgPointerUp}
              onPointerLeave={handleSvgPointerUp}
              className={`w-full h-auto select-none touch-none ${
                draggingNode ? 'cursor-grabbing' : panning ? 'cursor-grabbing' : 'cursor-grab'
              }`}
              role="img"
              aria-label="Interactive Privacy Constellation Intelligence Network"
            >
              <defs>
                <radialGradient id="constellationCoreHalo" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#7C6CF6" stopOpacity="0.24" />
                  <stop offset="55%" stopColor="#38BDF8" stopOpacity="0.06" />
                  <stop offset="100%" stopColor="#07080C" stopOpacity="0" />
                </radialGradient>
                <pattern
                  id="tacticalGrid"
                  width="32"
                  height="32"
                  patternUnits="userSpaceOnUse"
                >
                  <circle cx="1" cy="1" r="0.85" fill="rgba(255,255,255,0.06)" />
                </pattern>
                <filter id="nodeSoftGlow" x="-40%" y="-40%" width="180%" height="180%">
                  <feGaussianBlur stdDeviation="3.2" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>

              {/* Ambient Backdrop Grid */}
              <rect width="760" height="520" fill="url(#tacticalGrid)" />
              <circle
                cx={positioned.cx}
                cy={positioned.cy}
                r={240}
                fill="url(#constellationCoreHalo)"
              />

              <g
                style={{
                  transition:
                    panning || draggingNode
                      ? 'none'
                      : 'transform 200ms cubic-bezier(0.16, 1, 0.3, 1)',
                }}
                transform={`translate(${pan.x}, ${pan.y}) translate(${positioned.cx}, ${positioned.cy}) scale(${zoom}) translate(${-positioned.cx}, ${-positioned.cy})`}
              >
                {/* Orbital Structural Rings */}
                <circle
                  cx={positioned.cx}
                  cy={positioned.cy}
                  r={126}
                  fill="none"
                  stroke="rgba(255,255,255,0.06)"
                  strokeDasharray="3 5"
                />
                <circle
                  cx={positioned.cx}
                  cy={positioned.cy}
                  r={212}
                  fill="none"
                  stroke="rgba(255,255,255,0.05)"
                />

                {/* Core-to-Category Hub Conduits */}
                {positioned.categoryHubs.map((hub) => {
                  const hasVisible = hub.count > 0;
                  return (
                    <line
                      key={`hub-edge-${hub.category}`}
                      x1={positioned.cx}
                      y1={positioned.cy}
                      x2={hub.x}
                      y2={hub.y}
                      stroke={hasVisible ? 'rgba(157, 145, 255, 0.24)' : 'rgba(255,255,255,0.06)'}
                      strokeWidth={hasVisible ? '1.3' : '1'}
                    />
                  );
                })}

                {/* Layer 2: Real Data-Driven Cross-Node Correlations */}
                {crossConnections.map((conn) => {
                  const posA = positioned.leafMap.get(conn.nodeA.id);
                  const posB = positioned.leafMap.get(conn.nodeB.id);
                  if (!posA || !posB) return null;

                  const midX = (posA.x + posB.x) / 2;
                  const midY = (posA.y + posB.y) / 2;
                  // Pull curve gently toward/away from center so arcs never sit directly atop straight lines
                  const ctrlX = midX + (positioned.cx - midX) * 0.28;
                  const ctrlY = midY + (positioned.cy - midY) * 0.28;
                  const pathD = `M ${posA.x} ${posA.y} Q ${ctrlX} ${ctrlY} ${posB.x} ${posB.y}`;

                  const isEdgeSelected =
                    selectedEdge?.kind === 'cross-link' && selectedEdge.id === conn.id;
                  const isHighlighted =
                    isEdgeSelected ||
                    selectedNode?.id === conn.nodeA.id ||
                    selectedNode?.id === conn.nodeB.id;

                  return (
                    <g
                      key={conn.id}
                      data-constellation-interactive="true"
                      onClick={() => {
                        setSelectedEdge({
                          kind: 'cross-link',
                          id: conn.id,
                          connection: conn,
                        });
                        setSelectedNodeId(conn.nodeA.id);
                      }}
                      className="cursor-pointer"
                    >
                      {/* Wide transparent hit target */}
                      <path d={pathD} fill="none" stroke="transparent" strokeWidth="14" />
                      <path
                        d={pathD}
                        fill="none"
                        stroke={
                          isEdgeSelected
                            ? '#FFFFFF'
                            : conn.isSensitive
                              ? 'rgba(251, 113, 133, 0.48)'
                              : 'rgba(56, 189, 248, 0.4)'
                        }
                        strokeWidth={isEdgeSelected ? '2.4' : isHighlighted ? '1.7' : '1.1'}
                        strokeDasharray={conn.isInferred ? '4 4' : undefined}
                        opacity={selectedNode && !isHighlighted ? 0.25 : 0.95}
                      />
                      {!prefersReducedMotion && isHighlighted && (
                        <circle
                          r="2.4"
                          fill={conn.isSensitive ? '#FB7185' : '#38BDF8'}
                          opacity="0.9"
                        >
                          <animateMotion dur="3.4s" repeatCount="indefinite" path={pathD} />
                        </circle>
                      )}
                    </g>
                  );
                })}

                {/* Layer 1: Hub-to-Node Relationship Conduits */}
                {positioned.leaves.map(({ node, hub, x, y }) => {
                  const isInferred = node.verificationType === 'ai_inference';
                  const isSensitive =
                    node.exposureLevel === 'High' || node.visibilitySetting === 'Public';
                  const isHighlighted =
                    selectedEdge?.id === `hub-${node.id}` || relatedNodeIds.has(node.id);
                  const dim = Boolean(selectedNode) && !isHighlighted;

                  const ctrlX = (hub.x + x) / 2 + (y - hub.y) * 0.08;
                  const ctrlY = (hub.y + y) / 2 - (x - hub.x) * 0.08;
                  const pathD = `M ${x} ${y} Q ${ctrlX} ${ctrlY} ${hub.x} ${hub.y}`;

                  const strokeColor =
                    selectedEdge?.id === `hub-${node.id}`
                      ? '#FFFFFF'
                      : node.exposureLevel === 'High'
                        ? 'rgba(251, 113, 133, 0.65)'
                        : node.exposureLevel === 'Moderate'
                          ? 'rgba(251, 191, 36, 0.52)'
                          : 'rgba(124, 108, 246, 0.55)';

                  return (
                    <g
                      key={`leaf-edge-${node.id}`}
                      data-constellation-interactive="true"
                      onClick={() => {
                        setSelectedNodeId(node.id);
                        setSelectedEdge({
                          kind: 'hub-link',
                          id: `hub-${node.id}`,
                          node,
                          isSensitive,
                          reason: `${node.category} connection (${node.relationshipRole}): ${node.reasoning}`,
                        });
                      }}
                      className="cursor-pointer"
                    >
                      <path d={pathD} fill="none" stroke="transparent" strokeWidth="14" />
                      <path
                        d={pathD}
                        fill="none"
                        stroke={strokeColor}
                        strokeWidth={isHighlighted ? '2.1' : '1.3'}
                        strokeDasharray={isInferred ? '5 4' : undefined}
                        className={
                          !prefersReducedMotion && isInferred && isHighlighted
                            ? 'constellation-flow'
                            : undefined
                        }
                        opacity={dim ? 0.25 : 1}
                      />
                      {!prefersReducedMotion && isSensitive && !dim && (
                        <circle
                          r={selectedNode?.id === node.id ? '2.8' : '2.1'}
                          fill={node.exposureLevel === 'High' ? '#FB7185' : '#9D91FF'}
                        >
                          <animateMotion dur="2.8s" repeatCount="indefinite" path={pathD} />
                        </circle>
                      )}
                    </g>
                  );
                })}

                {/* Category Hubs */}
                {positioned.categoryHubs.map((hub) => {
                  const activeCat = filterCat === hub.category;
                  return (
                    <g
                      key={`hub-${hub.category}`}
                      data-constellation-interactive="true"
                      onClick={() =>
                        setFilterCat(hub.category === filterCat ? 'All' : hub.category)
                      }
                      className="cursor-pointer"
                    >
                      <circle
                        cx={hub.x}
                        cy={hub.y}
                        r={19}
                        fill="#141620"
                        stroke={activeCat ? '#9D91FF' : 'rgba(255,255,255,0.18)'}
                        strokeWidth={activeCat ? '1.8' : '1.1'}
                      />
                      <text
                        x={hub.x}
                        y={hub.y + 3.5}
                        textAnchor="middle"
                        fill="#D4D4D8"
                        fontSize="10"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {hub.count}
                      </text>
                      <text
                        x={hub.x}
                        y={hub.y + 33}
                        textAnchor="middle"
                        fill={activeCat ? '#FFFFFF' : '#A1A1AA'}
                        fontSize="10.5"
                        fontWeight={activeCat ? '600' : '400'}
                        fontFamily="Plus Jakarta Sans, sans-serif"
                      >
                        {hub.category}
                      </text>
                    </g>
                  );
                })}

                {/* Draggable, Selectable, Expandable Leaf Nodes */}
                {positioned.leaves.map(({ node, x, y }) => {
                  const isSelected = selectedNode?.id === node.id;
                  const isExpanded = expandedNodeId === node.id;
                  const isRelated = relatedNodeIds.has(node.id);
                  const dim = Boolean(selectedNode) && !isRelated;

                  const nodeColor =
                    node.exposureLevel === 'High'
                      ? '#FB7185'
                      : node.exposureLevel === 'Moderate'
                        ? '#FBBF24'
                        : '#34D399';

                  const isGrounded =
                    node.verificationType === 'grounded_web' ||
                    node.verificationType === 'user_supplied';

                  return (
                    <g
                      key={`node-${node.id}`}
                      data-constellation-interactive="true"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        const current = nodeOffsets[node.id] ?? { dx: 0, dy: 0 };
                        setDraggingNode({
                          id: node.id,
                          startClientX: e.clientX,
                          startClientY: e.clientY,
                          origDx: current.dx,
                          origDy: current.dy,
                          moved: false,
                        });
                      }}
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        setExpandedNodeId((prev) => (prev === node.id ? null : node.id));
                        setSelectedNodeId(node.id);
                      }}
                      opacity={dim ? 0.35 : 1}
                      className="cursor-grab active:cursor-grabbing"
                    >
                      {/* Outer sensitivity / selection ring */}
                      {(isSelected || node.exposureLevel === 'High') && (
                        <circle
                          cx={x}
                          cy={y}
                          r={isSelected ? 21 : 17}
                          fill="none"
                          stroke={isSelected ? '#9D91FF' : nodeColor}
                          strokeOpacity={isSelected ? 0.65 : 0.32}
                          strokeWidth="1.2"
                          strokeDasharray={isGrounded ? undefined : '3 3'}
                        />
                      )}

                      <circle
                        cx={x}
                        cy={y}
                        r={isSelected ? 14 : 11}
                        fill="#12141E"
                        stroke={isSelected ? '#FFFFFF' : nodeColor}
                        strokeWidth={isSelected ? 2 : 1.5}
                        filter={isSelected ? 'url(#nodeSoftGlow)' : undefined}
                      />
                      <circle cx={x} cy={y} r={4.2} fill={nodeColor} />

                      <text
                        x={x}
                        y={y + 26}
                        textAnchor="middle"
                        fill={isSelected ? '#FFFFFF' : '#E4E4E7'}
                        fontSize="11"
                        fontWeight={isSelected ? '600' : '400'}
                        fontFamily="Plus Jakarta Sans, sans-serif"
                      >
                        {node.name}
                      </text>

                      {/* Expandable On-Canvas Detail Overlay */}
                      {isExpanded && (
                        <g transform={`translate(${x > 540 ? x - 196 : x + 18}, ${y > 390 ? y - 82 : y - 34})`}>
                          <rect
                            width="180"
                            height="74"
                            rx="8"
                            fill="#10121A"
                            fillOpacity="0.96"
                            stroke="rgba(157, 145, 255, 0.55)"
                            strokeWidth="1"
                          />
                          <text x="10" y="18" fill="#FFFFFF" fontSize="10" fontWeight="600">
                            {node.visibilitySetting} · {node.exposureLevel} Risk
                          </text>
                          <text x="10" y="34" fill="#A1A1AA" fontSize="9">
                            {node.confidence} confidence · {isGrounded ? 'Verified' : 'AI Inferred'}
                          </text>
                          <text x="10" y="50" fill="#D4D4D8" fontSize="9">
                            {node.sharedDataTypes.slice(0, 29)}
                            {node.sharedDataTypes.length > 29 ? '…' : ''}
                          </text>
                          <text x="10" y="64" fill="#9D91FF" fontSize="8.5">
                            Double-click node to collapse
                          </text>
                        </g>
                      )}
                    </g>
                  );
                })}

                {/* Center Digital Twin Core */}
                <g
                  data-constellation-interactive="true"
                  onClick={() => {
                    setSelectedEdge(null);
                    setExpandedNodeId(null);
                  }}
                  className="cursor-pointer"
                >
                  <circle
                    cx={positioned.cx}
                    cy={positioned.cy}
                    r={35}
                    fill="#7C6CF6"
                    fillOpacity="0.16"
                    stroke="rgba(124, 108, 246, 0.55)"
                    strokeWidth="1.2"
                  />
                  <circle
                    cx={positioned.cx}
                    cy={positioned.cy}
                    r={20}
                    fill="#7C6CF6"
                    filter="url(#nodeSoftGlow)"
                  />
                  <text
                    x={positioned.cx}
                    y={positioned.cy + 4}
                    textAnchor="middle"
                    fill="#FFFFFF"
                    fontSize="10.5"
                    fontWeight="600"
                    fontFamily="Outfit, sans-serif"
                  >
                    YOU
                  </text>
                </g>
              </g>
            </svg>

            {visibleNodes.length === 0 && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#07080C]/85 p-6 text-center space-y-3">
                <Compass className="h-7 w-7 text-zinc-500" />
                <div className="text-sm font-medium text-white">
                  No constellation nodes match your current filters
                </div>
                <p className="text-xs text-zinc-400 max-w-sm">
                  {workspace.constellation.length === 0
                    ? 'Your Personal Network is clean. Add a relationship tie or run a Digital Footprint analysis to populate your network.'
                    : 'Try clearing category, source, or search filters to view all mapped relationships.'}
                </p>
                {hasActiveFilters ? (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="px-3.5 py-1.5 rounded-lg bg-[#7C6CF6] hover:bg-[#6D5CE7] text-xs font-medium text-white cursor-pointer"
                  >
                    Reset Filters
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowAddForm(true)}
                    className="px-3.5 py-1.5 rounded-lg bg-[#7C6CF6] hover:bg-[#6D5CE7] text-xs font-medium text-white cursor-pointer"
                  >
                    Add First Relationship Tie
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 text-[11px] text-zinc-400 pt-0.5">
            <span>
              Solid lines: Verified / User-supplied · Dashed lines: AI Inferred · Arcs: Shared-signal correlations
            </span>
            <span>Rose: High Exposure · Amber: Moderate · Emerald: Low</span>
          </div>
        </div>

        {/* Right Side Intelligence Panel: Edge Explainer + Node Inspector */}
        <div className="lg:col-span-5 xl:col-span-4 rounded-xl bg-[#101117] border border-white/[0.08] p-6 space-y-5 lg:sticky lg:top-20">
          {selectedEdge ? (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-2 pb-3 border-b border-white/[0.07]">
                <div>
                  <div className="text-xs text-[#9D91FF] flex items-center gap-1.5 font-medium">
                    <GitBranch className="h-3.5 w-3.5" />
                    <span>
                      {selectedEdge.kind === 'cross-link'
                        ? 'Cross-Node Correlation'
                        : 'Identity Link Path'}
                    </span>
                  </div>
                  <h2 className="font-display text-lg font-semibold text-white mt-1">
                    {selectedEdge.kind === 'cross-link'
                      ? `${selectedEdge.connection.nodeA.name} ↔ ${selectedEdge.connection.nodeB.name}`
                      : `${selectedEdge.node.category} ↔ ${selectedEdge.node.name}`}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedEdge(null)}
                  className="text-xs text-zinc-400 hover:text-white cursor-pointer"
                >
                  Inspect Node
                </button>
              </div>

              {(selectedEdge.kind === 'cross-link'
                ? selectedEdge.connection.isSensitive
                : selectedEdge.isSensitive) && (
                <div className="rounded-lg bg-rose-500/10 border border-rose-500/25 p-3 flex items-start gap-2 text-xs text-rose-200">
                  <AlertTriangle className="h-4 w-4 text-rose-300 shrink-0 mt-0.5" />
                  <span>
                    Sensitive connection: public visibility along this path increases cross-context correlation risk.
                  </span>
                </div>
              )}

              <div className="space-y-3 text-xs leading-relaxed">
                <div>
                  <div className="text-zinc-500 mb-1">Why these items connect</div>
                  <p className="text-zinc-200">
                    {selectedEdge.kind === 'cross-link'
                      ? selectedEdge.connection.reason
                      : selectedEdge.reason}
                  </p>
                </div>

                {selectedEdge.kind === 'cross-link' && (
                  <>
                    <div>
                      <div className="text-zinc-500 mb-1">Shared signals detected</div>
                      <p className="text-[#C4BDFF] font-mono-tabular">
                        {selectedEdge.connection.sharedSignals.join(' · ')}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedNodeId(selectedEdge.connection.nodeA.id);
                          setSelectedEdge(null);
                        }}
                        className="px-3 py-1.5 rounded-md bg-white/[0.07] hover:bg-white/[0.12] text-zinc-100 cursor-pointer"
                      >
                        Focus {selectedEdge.connection.nodeA.name}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedNodeId(selectedEdge.connection.nodeB.id);
                          setSelectedEdge(null);
                        }}
                        className="px-3 py-1.5 rounded-md bg-white/[0.07] hover:bg-white/[0.12] text-zinc-100 cursor-pointer"
                      >
                        Focus {selectedEdge.connection.nodeB.name}
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          ) : selectedNode ? (
            <>
              <div className="flex items-start justify-between gap-3 pb-4 border-b border-white/[0.07]">
                <div className="min-w-0">
                  <div className="text-xs text-zinc-400">
                    {selectedNode.category}
                    <span className="mx-1.5 text-zinc-600">·</span>
                    <span>{selectedNode.relationshipRole}</span>
                  </div>
                  <h2 className="font-display text-xl font-semibold text-white mt-1 truncate">
                    {selectedNode.name}
                  </h2>
                </div>
                <span
                  className={`text-xs font-medium whitespace-nowrap shrink-0 ${
                    selectedNode.exposureLevel === 'High'
                      ? 'text-rose-300'
                      : selectedNode.exposureLevel === 'Moderate'
                        ? 'text-amber-300'
                        : 'text-emerald-400'
                  }`}
                >
                  {selectedNode.exposureLevel} Exposure
                </span>
              </div>

              <div className="text-xs text-zinc-400 flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="text-zinc-200 font-medium">
                  {selectedNode.verificationType === 'grounded_web'
                    ? 'Grounded Web Source'
                    : selectedNode.verificationType === 'user_supplied'
                      ? 'User-Supplied Tie'
                      : 'AI Inferred Connection'}
                </span>
                <span className="text-zinc-600">·</span>
                <span>{selectedNode.confidence} confidence</span>
                {selectedNode.sourceUrl && /^https?:\/\//i.test(selectedNode.sourceUrl) && (
                  <>
                    <span className="text-zinc-600">·</span>
                    <a
                      href={selectedNode.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#9D91FF] hover:text-white inline-flex items-center gap-1"
                    >
                      <span>Source link</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </>
                )}
              </div>

              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setExpandedNodeId((prev) =>
                      prev === selectedNode.id ? null : selectedNode.id,
                    )
                  }
                  className="px-3 py-1.5 rounded-md bg-white/[0.07] hover:bg-white/[0.12] text-xs text-zinc-100 flex items-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5 text-[#9D91FF]" />
                  <span>
                    {expandedNodeId === selectedNode.id
                      ? 'Collapse Canvas Card'
                      : 'Expand on Canvas'}
                  </span>
                </button>
                <span className="text-[11px] text-zinc-500">
                  {relatedNodeIds.size - 1} connected {relatedNodeIds.size - 1 === 1 ? 'peer' : 'peers'}
                </span>
              </div>

              <div className="space-y-3 text-xs leading-relaxed">
                <div>
                  <div className="text-zinc-500 mb-1">Shared data types & link basis</div>
                  <div className="text-zinc-200">{selectedNode.sharedDataTypes}</div>
                </div>
                <div>
                  <div className="text-zinc-500 mb-1">Why this connects to your identity</div>
                  <div className="text-zinc-300">{selectedNode.reasoning}</div>
                </div>
              </div>

              {nodeCorrelatedInferences.length > 0 && (
                <div className="pt-3 border-t border-white/[0.06] space-y-2 text-xs">
                  <div className="text-zinc-400 font-medium">
                    Correlated Digital Twin Evidence ({nodeCorrelatedInferences.length})
                  </div>
                  <div className="space-y-2">
                    {nodeCorrelatedInferences.slice(0, 2).map((inf) => (
                      <div key={inf.id} className="p-2.5 rounded-lg bg-[#08080C] border border-white/[0.06] space-y-1">
                        <div className="text-zinc-200 font-medium">{inf.identifiedInfo}</div>
                        <div className="text-zinc-400 text-[11px]">{inf.sourceAttribution}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-2 pt-3 border-t border-white/[0.07]">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-zinc-400">Visibility simulation boundary</span>
                  {updatingVis && <span className="text-[#9D91FF]">Updating...</span>}
                </div>
                <div className="grid grid-cols-3 gap-1.5 p-1 rounded-lg bg-[#08080C] border border-white/[0.08]">
                  {(['Public', 'Friends-Only', 'Private'] as const).map((vis) => (
                    <button
                      key={vis}
                      type="button"
                      disabled={updatingVis}
                      onClick={() => void handleVisibilityChange(selectedNode.id, vis)}
                      className={`py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60 ${
                        selectedNode.visibilitySetting === vis
                          ? 'bg-[#7C6CF6] text-white'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      {vis}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-zinc-500">
                  Tightening visibility immediately updates your Privacy score and records a snapshot.
                </p>
              </div>

              <div className="pt-2 flex items-center justify-between gap-2 border-t border-white/[0.06]">
                {isAuthenticated ? (
                  <button
                    type="button"
                    disabled={deletingId === selectedNode.id}
                    onClick={() => void handleDelete(selectedNode.id)}
                    className="text-xs text-zinc-400 hover:text-rose-300 transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>
                      {deletingId === selectedNode.id ? 'Removing...' : 'Remove relationship tie'}
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onSignIn}
                    className="text-xs text-[#9D91FF] hover:text-white cursor-pointer"
                  >
                    Sign in to persist custom nodes
                  </button>
                )}
              </div>
            </>
          ) : (
            <div className="py-12 text-center text-sm text-zinc-400 space-y-2">
              <div>Select a node or connection edge on the network graph to inspect evidence and adjust visibility.</div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
