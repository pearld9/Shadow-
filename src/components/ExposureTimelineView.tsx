import { useState } from 'react';
import { CheckCircle2, Search, X } from 'lucide-react';
import type { ExposureEvent, SeverityLevel, ShadowWorkspaceData } from '../types/shadow.ts';

interface ExposureTimelineViewProps {
  workspace: ShadowWorkspaceData;
  onUpdateAlertStatus: (eventId: number, status: 'acknowledged' | 'resolved') => Promise<void>;
}

const CATEGORIES: Array<'All' | ExposureEvent['category']> = [
  'All',
  'Alert',
  'Footprint',
  'Identity',
  'Location',
  'Social Graph',
  'Privacy',
];

const SEVERITIES: Array<'All' | SeverityLevel> = [
  'All',
  'Critical',
  'Elevated',
  'Moderate',
  'Low',
];

export function ExposureTimelineView({
  workspace,
  onUpdateAlertStatus,
}: ExposureTimelineViewProps) {
  const [selectedCategory, setSelectedCategory] = useState<'All' | ExposureEvent['category']>('All');
  const [selectedSeverity, setSelectedSeverity] = useState<'All' | SeverityLevel>('All');
  const [alertsOnly, setAlertsOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedEventId, setSelectedEventId] = useState<number | null>(
    workspace.events[0]?.id ?? null,
  );
  const [updatingStatus, setUpdatingStatus] = useState<'acknowledged' | 'resolved' | null>(null);

  const filtered = workspace.events.filter((evt) => {
    const matchCat = selectedCategory === 'All' || evt.category === selectedCategory;
    const matchSeverity = selectedSeverity === 'All' || evt.severity === selectedSeverity;
    const matchAlert = !alertsOnly || evt.isAlert;
    const q = search.trim().toLowerCase();
    const matchSearch =
      !q ||
      evt.title.toLowerCase().includes(q) ||
      evt.description.toLowerCase().includes(q) ||
      evt.source.toLowerCase().includes(q);
    return matchCat && matchSeverity && matchAlert && matchSearch;
  });

  const activeEvent =
    filtered.find((e) => e.id === selectedEventId) ?? filtered[0] ?? null;

  const hasFilters =
    selectedCategory !== 'All' ||
    selectedSeverity !== 'All' ||
    alertsOnly ||
    search.trim() !== '';

  const clearFilters = () => {
    setSelectedCategory('All');
    setSelectedSeverity('All');
    setAlertsOnly(false);
    setSearch('');
  };

  const handleStatusUpdate = async (
    eventId: number,
    status: 'acknowledged' | 'resolved',
  ) => {
    setUpdatingStatus(status);
    try {
      await onUpdateAlertStatus(eventId, status);
    } finally {
      setUpdatingStatus(null);
    }
  };

  const severityCounts = {
    Critical: workspace.events.filter((e) => e.severity === 'Critical').length,
    Elevated: workspace.events.filter((e) => e.severity === 'Elevated').length,
    Moderate: workspace.events.filter((e) => e.severity === 'Moderate').length,
    Low: workspace.events.filter((e) => e.severity === 'Low' || e.severity === 'Info').length,
  };

  return (
    <div className="space-y-6">
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-white/[0.08]">
        <div className="space-y-1.5">
          <div className="text-xs text-zinc-400">
            Exposure Timeline · {workspace.isDemoData ? 'DEMO DATA' : 'PERSONAL VAULT'}
            <span className="mx-1.5 text-zinc-600">·</span>
            <span className="font-mono-tabular text-zinc-300">
              {workspace.events.length} logged events
            </span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-white">
            Chronological Exposure Ledger
          </h1>
          <p className="text-sm text-zinc-400 max-w-2xl">
            Every footprint analysis, Guardian escalation, and posture remediation is logged in chronological order with explicit reasoning.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search events..."
              className="pl-8 pr-3 py-2 rounded-lg bg-[#101117] border border-white/[0.08] text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#7C6CF6] w-48 sm:w-56"
            />
          </div>
          <button
            type="button"
            onClick={() => setAlertsOnly((prev) => !prev)}
            className={`px-3 py-2 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              alertsOnly
                ? 'bg-[#7C6CF6] border-[#7C6CF6] text-white'
                : 'bg-[#101117] border-white/[0.08] text-zinc-300 hover:text-white'
            }`}
          >
            Alerts Only
          </button>
        </div>
      </section>

      {/* Severity Distribution + Category Filter Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1.5 rounded-md text-xs transition-colors cursor-pointer whitespace-nowrap ${
                selectedCategory === cat
                  ? 'bg-white/[0.12] text-white font-medium'
                  : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.04]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {SEVERITIES.map((sev) => {
            const count =
              sev === 'All'
                ? workspace.events.length
                : severityCounts[sev as keyof typeof severityCounts] ?? 0;
            return (
              <button
                key={sev}
                type="button"
                onClick={() => setSelectedSeverity(sev)}
                className={`px-2.5 py-1 rounded-md text-xs transition-colors cursor-pointer whitespace-nowrap font-mono-tabular ${
                  selectedSeverity === sev
                    ? 'bg-[#7C6CF6] text-white font-medium'
                    : 'bg-[#101117] border border-white/[0.07] text-zinc-400 hover:text-zinc-100'
                }`}
              >
                {sev} ({count})
              </button>
            );
          })}
          {hasFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="px-2 py-1 text-xs text-[#9D91FF] hover:text-white flex items-center gap-1 cursor-pointer"
            >
              <X className="h-3 w-3" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl bg-[#101117] border border-white/[0.08] p-12 text-center space-y-3">
          <div className="text-sm font-medium text-white">No timeline events found</div>
          <p className="text-xs text-zinc-400 max-w-md mx-auto">
            {hasFilters
              ? 'No events match your current search, severity, or category filters.'
              : 'Submit a profile context in Digital Identity or run AI Guardian to log new posture events.'}
          </p>
          {hasFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="px-3.5 py-1.5 rounded-lg bg-[#7C6CF6] hover:bg-[#6D5CE7] text-xs font-medium text-white cursor-pointer"
            >
              Reset Filters
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Chronological List */}
          <div className="lg:col-span-7 rounded-xl bg-[#101117] border border-white/[0.08] divide-y divide-white/[0.06]">
            {filtered.map((evt) => {
              const isSelected = activeEvent?.id === evt.id;
              return (
                <button
                  key={evt.id}
                  type="button"
                  onClick={() => setSelectedEventId(evt.id)}
                  className={`w-full text-left p-5 transition-colors cursor-pointer first:rounded-t-xl last:rounded-b-xl ${
                    isSelected ? 'bg-white/[0.06]' : 'hover:bg-white/[0.03]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3 text-xs text-zinc-400">
                    <div>
                      <span
                        className={
                          evt.severity === 'Critical'
                            ? 'text-rose-300 font-medium'
                            : evt.severity === 'Elevated'
                              ? 'text-amber-300 font-medium'
                              : 'text-zinc-200'
                        }
                      >
                        {evt.severity}
                      </span>
                      <span className="mx-1.5 text-zinc-600">·</span>
                      <span>{evt.category}</span>
                      {evt.isAlert && (
                        <>
                          <span className="mx-1.5 text-zinc-600">·</span>
                          <span className="text-[#9D91FF]">
                            {evt.alertStatus === 'resolved'
                              ? 'Resolved'
                              : evt.alertStatus === 'acknowledged'
                                ? 'Acknowledged'
                                : 'Unread Alert'}
                          </span>
                        </>
                      )}
                    </div>
                    <span className="font-mono-tabular text-zinc-500 whitespace-nowrap">
                      {new Date(evt.occurredAt).toLocaleString([], {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <div className="mt-1.5 text-sm font-medium text-white">{evt.title}</div>
                  <p className="mt-1 text-xs text-zinc-400 line-clamp-2">{evt.description}</p>
                </button>
              );
            })}
          </div>

          {/* Event Detail Inspector */}
          {activeEvent && (
            <div className="lg:col-span-5 rounded-xl bg-[#101117] border border-white/[0.08] p-6 space-y-5 lg:sticky lg:top-20">
              <div className="space-y-1.5 pb-4 border-b border-white/[0.06]">
                <div className="text-xs text-zinc-400">
                  {activeEvent.category} · {activeEvent.severity} · {activeEvent.source}
                </div>
                <h2 className="font-display text-lg font-semibold text-white">
                  {activeEvent.title}
                </h2>
                <div className="font-mono-tabular text-xs text-zinc-500">
                  {new Date(activeEvent.occurredAt).toLocaleString()}
                </div>
              </div>

              <div className="space-y-3 text-xs leading-relaxed">
                <div>
                  <div className="text-zinc-500 mb-1">Observed details</div>
                  <p className="text-zinc-200">{activeEvent.description}</p>
                </div>
                <div>
                  <div className="text-zinc-500 mb-1">Reasoning</div>
                  <p className="text-zinc-300">{activeEvent.reasoning}</p>
                </div>
                <div>
                  <div className="text-zinc-500 mb-1">Recommended action</div>
                  <p className="text-[#C4BDFF]">{activeEvent.recommendedAction}</p>
                </div>
              </div>

              <div className="pt-4 border-t border-white/[0.06] flex items-center gap-2.5">
                {activeEvent.alertStatus !== 'resolved' ? (
                  <>
                    {activeEvent.alertStatus === 'unread' && (
                      <button
                        type="button"
                        disabled={updatingStatus !== null}
                        onClick={() => void handleStatusUpdate(activeEvent.id, 'acknowledged')}
                        className="px-3.5 py-2 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-xs font-medium text-white transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {updatingStatus === 'acknowledged' ? 'Saving...' : 'Acknowledge'}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={updatingStatus !== null}
                      onClick={() => void handleStatusUpdate(activeEvent.id, 'resolved')}
                      className="px-3.5 py-2 rounded-lg bg-[#7C6CF6] hover:bg-[#6D5CE7] text-xs font-medium text-white transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>{updatingStatus === 'resolved' ? 'Resolving...' : 'Mark Resolved'}</span>
                    </button>
                  </>
                ) : (
                  <span className="text-xs text-emerald-400 flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4" />
                    <span>Resolved in posture ledger</span>
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
