import { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Eye,
  Fingerprint,
  Info,
  Lock,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react';
import type { NavSection, SecurityIndicator, ShadowWorkspaceData } from '../types/shadow.ts';

interface OverviewViewProps {
  workspace: ShadowWorkspaceData;
  isAuthenticated: boolean;
  onSignIn: () => void;
  onNavigate: (section: NavSection) => void;
  onResolveAlert: (eventId: number) => Promise<void> | void;
}

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

const INDICATOR_TARGETS: Record<SecurityIndicator['key'], NavSection> = {
  digitalExposure: 'digital-identity',
  identityProtection: 'digital-identity',
  privacy: 'privacy-constellation',
  deviceSecurity: 'privacy-center',
  onlineSafety: 'ai-guardian',
  aiThreatAwareness: 'content-protection',
};

export function OverviewView({
  workspace,
  isAuthenticated,
  onSignIn,
  onNavigate,
  onResolveAlert,
}: OverviewViewProps) {
  const {
    scorecard,
    scoreHistory,
    events,
    mode,
    profile,
    submissions,
    inferences,
    guardianAnalyses,
    contentScans,
  } = workspace;

  const [hoveredSnapIdx, setHoveredSnapIdx] = useState<number | null>(null);
  const [resolvingId, setResolvingId] = useState<number | null>(null);

  const userFirstName =
    mode === 'demo'
      ? 'Elena'
      : profile?.displayName?.split(' ')[0] || profile?.email.split('@')[0] || 'Operator';

  const alerts = events.filter((e) => e.isAlert && e.alertStatus !== 'resolved');
  const recentActivity = events.slice(0, 5);
  const isEmptyPersonalVault =
    mode === 'personal' &&
    submissions.length === 0 &&
    inferences.length === 0 &&
    guardianAnalyses.length === 0 &&
    contentScans.length === 0;

  const ringRadius = 56;
  const circumference = 2 * Math.PI * ringRadius;
  const strokeDashoffset = circumference - (scorecard.overallScore / 100) * circumference;

  const latestDelta =
    scoreHistory.length >= 2
      ? scorecard.overallScore - scoreHistory[scoreHistory.length - 2].overallScore
      : null;

  const chartSnaps = scoreHistory.slice(-10);
  const inspectedSnap =
    hoveredSnapIdx !== null && chartSnaps[hoveredSnapIdx]
      ? chartSnaps[hoveredSnapIdx]
      : chartSnaps[chartSnaps.length - 1] ?? null;

  const handleResolveClick = async (eventId: number) => {
    setResolvingId(eventId);
    try {
      await onResolveAlert(eventId);
    } finally {
      setResolvingId(null);
    }
  };

  const quickActions: Array<{
    label: string;
    detail: string;
    section: NavSection;
    icon: typeof Fingerprint;
  }> = [
    {
      label: 'Analyze My Digital Footprint',
      detail: 'Web grounding, handles & Digital Twin',
      section: 'digital-identity',
      icon: Fingerprint,
    },
    {
      label: 'Ask Guardian AI',
      detail: 'Threat reasoning, Trust Analyzer & Vault',
      section: 'ai-guardian',
      icon: ShieldAlert,
    },
    {
      label: 'Check Suspicious Content',
      detail: 'Pre-share PII & media integrity check',
      section: 'content-protection',
      icon: Eye,
    },
    {
      label: 'Check My Privacy',
      detail: 'Hygiene checklist & Breach Monitor',
      section: 'privacy-center',
      icon: Lock,
    },
    {
      label: 'Explore Constellation',
      detail: 'Interactive relationship & exposure graph',
      section: 'privacy-constellation',
      icon: Activity,
    },
  ];

  // Build SVG polyline coordinates for Guardian Score Trend
  const chartW = 540;
  const chartH = 120;
  const padX = 18;
  const padY = 16;
  const minScore = Math.max(20, Math.min(...chartSnaps.map((s) => s.overallScore), scorecard.overallScore) - 8);
  const maxScore = Math.min(100, Math.max(...chartSnaps.map((s) => s.overallScore), scorecard.overallScore) + 6);
  const scoreRange = Math.max(12, maxScore - minScore);

  const chartPoints = chartSnaps.map((snap, idx) => {
    const x =
      chartSnaps.length === 1
        ? chartW / 2
        : padX + (idx / (chartSnaps.length - 1)) * (chartW - padX * 2);
    const y = padY + (1 - (snap.overallScore - minScore) / scoreRange) * (chartH - padY * 2);
    return { x, y, snap, idx };
  });

  const polylineStr = chartPoints.map((p) => `${p.x},${p.y}`).join(' ');
  const areaStr =
    chartPoints.length >= 2
      ? `${chartPoints[0].x},${chartH - padY} ${polylineStr} ${chartPoints[chartPoints.length - 1].x},${chartH - padY}`
      : '';

  return (
    <div className="space-y-8">
      {/* Greeting & Dataset Transparency */}
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-white/[0.08]">
        <div className="space-y-1.5">
          <div className="text-xs text-zinc-400">
            {mode === 'demo'
              ? 'DEMO DATA · Fictional identity profile (Elena Vance)'
              : 'PERSONAL VAULT · User-scoped intelligence'}
            <span className="mx-2 text-zinc-600">·</span>
            <span>The unseen, understood.</span>
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-white">
            {getTimeGreeting()}, {userFirstName}.
          </h1>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('digital-identity')}
          className="self-start sm:self-auto px-4 py-2 rounded-lg bg-[#7C6CF6] hover:bg-[#6D5CE7] text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-2"
        >
          <span>Analyze Digital Footprint</span>
          <ArrowUpRight className="h-4 w-4" />
        </button>
      </section>

      {isEmptyPersonalVault && (
        <section className="rounded-xl bg-[#101117] border border-[#7C6CF6]/35 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-sm font-medium text-white">
              {isAuthenticated
                ? 'Your Personal Vault is ready'
                : 'Sign in required for Personal Vault'}
            </div>
            <p className="text-xs text-zinc-400 max-w-2xl leading-relaxed">
              {isAuthenticated
                ? 'Your personal PostgreSQL workspace is isolated and starts clean without demo records. Analyze a footprint, inspect a message in AI Guardian, or upload media in Content Protection to build your live posture.'
                : 'Personal Vault stores your real analyses in PostgreSQL scoped strictly to your account. Sign in with Google to create your private workspace, or switch back to Demo Data.'}
            </p>
          </div>
          {isAuthenticated ? (
            <button
              type="button"
              onClick={() => onNavigate('digital-identity')}
              className="px-4 py-2 rounded-lg bg-[#7C6CF6] hover:bg-[#6D5CE7] text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Start First Analysis
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              className="px-4 py-2 rounded-lg bg-[#7C6CF6] hover:bg-[#6D5CE7] text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign in with Google
            </button>
          )}
        </section>
      )}

      {/* Primary Focal Anchor: Overall Guardian Score + Daily Guardian Briefing */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-5 rounded-xl bg-[#101117] border border-white/[0.08] p-6 flex flex-col justify-between relative overflow-hidden">
          <div
            className="pointer-events-none absolute -top-20 -right-20 h-56 w-56 rounded-full opacity-25 blur-3xl"
            style={{ background: 'radial-gradient(circle, #7C6CF6 0%, transparent 70%)' }}
          />
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="text-xs text-zinc-400">Overall Guardian Score</div>
              <div className="text-lg font-medium text-white mt-1">{scorecard.statusLabel}</div>
            </div>
            <div className="text-right font-mono-tabular text-xs text-zinc-400">
              <span>{mode === 'demo' ? 'DEMO' : 'LIVE'}</span>
              {latestDelta !== null && latestDelta !== 0 && (
                <div className={latestDelta > 0 ? 'text-emerald-400' : 'text-amber-300'}>
                  {latestDelta > 0 ? `+${latestDelta}` : latestDelta} pts
                </div>
              )}
            </div>
          </div>

          <div className="my-6 flex items-center gap-6">
            <div className="relative h-32 w-32 shrink-0 flex items-center justify-center">
              <svg className="h-32 w-32 -rotate-90" viewBox="0 0 132 132" aria-hidden="true">
                <circle
                  cx="66"
                  cy="66"
                  r={ringRadius}
                  fill="none"
                  stroke="rgba(255,255,255,0.08)"
                  strokeWidth="8"
                />
                <circle
                  cx="66"
                  cy="66"
                  r={ringRadius}
                  fill="none"
                  stroke="#7C6CF6"
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeDashoffset}
                  style={{ transition: 'stroke-dashoffset 450ms cubic-bezier(0.16, 1, 0.3, 1)' }}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="font-mono-tabular text-3xl font-semibold text-white">
                  {scorecard.overallScore}
                </span>
                <span className="text-[11px] text-zinc-400">of 100</span>
              </div>
            </div>

            <p className="text-sm text-zinc-300 leading-relaxed">{scorecard.explanation}</p>
          </div>

          <div className="pt-4 border-t border-white/[0.06] flex items-center justify-between text-xs text-zinc-400">
            <span className="font-mono-tabular">
              {scoreHistory.length} recorded {scoreHistory.length === 1 ? 'snapshot' : 'snapshots'}
            </span>
            <button
              type="button"
              onClick={() => onNavigate('privacy-constellation')}
              className="text-[#9D91FF] hover:text-white transition-colors whitespace-nowrap cursor-pointer"
            >
              Inspect Constellation
            </button>
          </div>
        </div>

        <div className="lg:col-span-7 rounded-xl bg-[#101117] border border-white/[0.08] p-6 flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2 text-xs text-zinc-400">
              <span>Daily Guardian Briefing</span>
              <span>{scorecard.briefing.generatedLabel}</span>
            </div>

            <h2 className="font-display text-2xl font-semibold text-white">
              {scorecard.briefing.headline}
            </h2>

            <p className="text-sm text-zinc-300 leading-relaxed max-w-2xl">
              {scorecard.briefing.summary}
            </p>

            <div className="pt-2 text-xs text-zinc-400">
              Primary signal: <span className="text-zinc-200">{scorecard.briefing.keyDriver}</span>
            </div>
          </div>

          <div className="pt-6 mt-6 border-t border-white/[0.06]">
            <div className="text-xs text-zinc-400 mb-3">Quick actions</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5">
              {quickActions.map((action) => {
                const Icon = action.icon;
                return (
                  <button
                    key={action.label}
                    type="button"
                    onClick={() => onNavigate(action.section)}
                    className="text-left p-3 rounded-lg bg-[#151722] hover:bg-[#1B1E2D] border border-white/[0.07] hover:border-[#7C6CF6]/40 transition-all cursor-pointer group"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Icon className="h-4 w-4 text-[#9D91FF] shrink-0" />
                      <ArrowUpRight className="h-3.5 w-3.5 text-zinc-500 group-hover:text-zinc-200 transition-colors shrink-0" />
                    </div>
                    <div className="mt-2 text-xs font-medium text-zinc-100 leading-snug">
                      {action.label}
                    </div>
                    <div className="mt-0.5 text-[11px] text-zinc-400 truncate">{action.detail}</div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Six Clickable Security Indicators */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h2 className="font-display text-xl font-semibold text-white">
            Security Posture Breakdown
          </h2>
          <span className="text-xs text-zinc-400">
            Click any indicator to jump to its live control module
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {scorecard.indicators.map((indicator) => {
            const isStrong = indicator.status === 'Strong';
            const isModerate = indicator.status === 'Moderate';
            const target = INDICATOR_TARGETS[indicator.key];
            return (
              <button
                key={indicator.key}
                type="button"
                onClick={() => onNavigate(target)}
                className="text-left rounded-xl bg-[#101117] hover:bg-[#141620] border border-white/[0.08] hover:border-white/[0.15] p-5 flex flex-col justify-between gap-4 transition-all cursor-pointer group"
              >
                <div className="space-y-2 w-full">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-zinc-100 group-hover:text-white">
                      {indicator.label}
                    </span>
                    <span className="font-mono-tabular text-lg font-semibold text-white">
                      {indicator.score}
                    </span>
                  </div>

                  <div className="h-1.5 w-full rounded-full bg-white/[0.06] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        isStrong
                          ? 'bg-[#7C6CF6]'
                          : isModerate
                            ? 'bg-amber-400'
                            : 'bg-rose-400'
                      }`}
                      style={{ width: `${indicator.score}%` }}
                    />
                  </div>

                  <p className="text-xs text-zinc-400 leading-relaxed pt-1">
                    {indicator.explanation}
                  </p>
                </div>

                <div className="flex items-center justify-between text-xs pt-2 border-t border-white/[0.06] w-full">
                  <span
                    className={`flex items-center gap-1.5 ${
                      isStrong
                        ? 'text-emerald-400'
                        : isModerate
                          ? 'text-amber-300'
                          : 'text-rose-300'
                    }`}
                  >
                    {isStrong ? (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    ) : isModerate ? (
                      <Info className="h-3.5 w-3.5" />
                    ) : (
                      <AlertTriangle className="h-3.5 w-3.5" />
                    )}
                    <span>{indicator.status}</span>
                  </span>
                  <span className="text-zinc-500 flex items-center gap-1">
                    <span>{indicator.basis}</span>
                    <ArrowUpRight className="h-3 w-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Guardian Score History Trend + Strengths / Weaknesses */}
      {(scoreHistory.length > 0 || scorecard.strengths.length > 0 || scorecard.weaknesses.length > 0) && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {scoreHistory.length > 0 && (
            <div className="lg:col-span-7 rounded-xl bg-[#101117] border border-white/[0.08] p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <TrendingUp className="h-4 w-4 text-[#9D91FF]" />
                  <div>
                    <h2 className="font-display text-lg font-semibold text-white">
                      Guardian Score Trend
                    </h2>
                    <p className="text-xs text-zinc-400">
                      Automatic PostgreSQL snapshots across analyses and hardening steps
                    </p>
                  </div>
                </div>
                {inspectedSnap && (
                  <div className="text-right text-xs">
                    <span className="font-mono-tabular text-white font-semibold">
                      {inspectedSnap.overallScore}/100
                    </span>
                    <span className="mx-1.5 text-zinc-600">·</span>
                    <span className="font-mono-tabular text-zinc-400">
                      {new Date(inspectedSnap.recordedAt).toLocaleDateString()}
                    </span>
                  </div>
                )}
              </div>

              {chartPoints.length >= 2 && (
                <div className="rounded-lg bg-[#08080C] border border-white/[0.06] p-3">
                  <svg
                    viewBox={`0 0 ${chartW} ${chartH}`}
                    className="w-full h-28 overflow-visible"
                    role="img"
                    aria-label="Guardian Score History Chart"
                  >
                    <defs>
                      <linearGradient id="scoreTrendFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#7C6CF6" stopOpacity="0.32" />
                        <stop offset="100%" stopColor="#7C6CF6" stopOpacity="0" />
                      </linearGradient>
                    </defs>
                    <polygon points={areaStr} fill="url(#scoreTrendFill)" />
                    <polyline
                      points={polylineStr}
                      fill="none"
                      stroke="#9D91FF"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    {chartPoints.map((pt) => {
                      const active = hoveredSnapIdx === pt.idx;
                      return (
                        <g
                          key={pt.snap.id}
                          onMouseEnter={() => setHoveredSnapIdx(pt.idx)}
                          onMouseLeave={() => setHoveredSnapIdx(null)}
                          className="cursor-pointer"
                        >
                          <circle cx={pt.x} cy={pt.y} r="10" fill="transparent" />
                          <circle
                            cx={pt.x}
                            cy={pt.y}
                            r={active ? '5' : '3.5'}
                            fill={active ? '#FFFFFF' : '#7C6CF6'}
                            stroke="#08080C"
                            strokeWidth="1.5"
                          />
                        </g>
                      );
                    })}
                  </svg>
                  {inspectedSnap && (
                    <div className="mt-1 text-[11px] text-zinc-400 truncate">
                      Snapshot trigger: <span className="text-zinc-200">{inspectedSnap.triggerReason}</span>
                    </div>
                  )}
                </div>
              )}

              <div className="divide-y divide-white/[0.06]">
                {scoreHistory.slice(-4).reverse().map((snap) => (
                  <div key={snap.id} className="py-2.5 flex items-center justify-between gap-4 text-xs">
                    <div className="min-w-0 flex items-center gap-3">
                      <span className="font-mono-tabular text-white font-medium shrink-0">
                        {snap.overallScore}/100
                      </span>
                      <span className="text-zinc-300 truncate">{snap.triggerReason}</span>
                    </div>
                    <span className="font-mono-tabular text-zinc-500 shrink-0">
                      {new Date(snap.recordedAt).toLocaleDateString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div
            className={`${
              scoreHistory.length > 0 ? 'lg:col-span-5' : 'lg:col-span-12'
            } rounded-xl bg-[#101117] border border-white/[0.08] p-6 space-y-5`}
          >
            <div>
              <h2 className="font-display text-lg font-semibold text-white">
                Posture Strengths & Gaps
              </h2>
              <p className="text-xs text-zinc-400">
                Direct telemetry from your active workspace indicators
              </p>
            </div>

            <div className="space-y-4 text-xs leading-relaxed">
              <div className="space-y-2">
                <div className="text-emerald-400 font-medium">
                  Active Strengths ({scorecard.strengths.length})
                </div>
                {scorecard.strengths.length === 0 ? (
                  <p className="text-zinc-500">Complete checklist controls or resolve open items to elevate scores above 75.</p>
                ) : (
                  <ul className="space-y-1.5 text-zinc-300 list-disc list-inside">
                    {scorecard.strengths.slice(0, 3).map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="pt-3 border-t border-white/[0.06] space-y-2">
                <div className="text-amber-300 font-medium">
                  Priority Areas ({scorecard.weaknesses.length})
                </div>
                {scorecard.weaknesses.length === 0 ? (
                  <p className="text-emerald-400">All six posture domains are scoring 76 or above.</p>
                ) : (
                  <ul className="space-y-1.5 text-zinc-300 list-disc list-inside">
                    {scorecard.weaknesses.slice(0, 3).map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Exposure Alerts, Recommendations & Recent Activity */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 rounded-xl bg-[#101117] border border-white/[0.08] p-6 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-semibold text-white">Exposure Alerts</h2>
              <p className="text-xs text-zinc-400">
                {mode === 'demo' ? 'DEMO DATA · Simulated exposure shifts' : 'Active posture alerts'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('exposure-timeline')}
              className="text-xs text-[#9D91FF] hover:text-white transition-colors whitespace-nowrap cursor-pointer"
            >
              Open Timeline
            </button>
          </div>

          {alerts.length === 0 ? (
            <div className="py-8 text-center text-sm text-zinc-400">
              No unresolved exposure alerts. Your monitored items are triaged.
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {alerts.slice(0, 4).map((alert) => (
                <div key={alert.id} className="py-4 first:pt-0 last:pb-0 space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="text-xs text-zinc-400">
                        <span
                          className={
                            alert.severity === 'Critical'
                              ? 'text-rose-300 font-medium'
                              : alert.severity === 'Elevated'
                                ? 'text-amber-300 font-medium'
                                : 'text-zinc-300'
                          }
                        >
                          {alert.severity}
                        </span>
                        <span className="mx-1.5 text-zinc-600">·</span>
                        <span>{alert.category}</span>
                        <span className="mx-1.5 text-zinc-600">·</span>
                        <span>{alert.source}</span>
                      </div>
                      <div className="text-sm font-medium text-white">{alert.title}</div>
                      <p className="text-xs text-zinc-400 leading-relaxed">{alert.description}</p>
                    </div>
                    <button
                      type="button"
                      disabled={resolvingId === alert.id}
                      onClick={() => void handleResolveClick(alert.id)}
                      className="px-2.5 py-1.5 rounded-md bg-white/[0.07] hover:bg-white/[0.14] text-xs text-zinc-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      {resolvingId === alert.id ? 'Resolving...' : 'Resolve'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-6 space-y-6">
          <div className="rounded-xl bg-[#101117] border border-white/[0.08] p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-semibold text-white">
                Personalized AI Recommendations
              </h2>
              <span className="text-xs text-zinc-400">Prioritized by impact</span>
            </div>

            <div className="divide-y divide-white/[0.06]">
              {scorecard.recommendations.map((rec) => (
                <div key={rec.id} className="py-3.5 first:pt-0 last:pb-0 flex items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="text-xs text-zinc-400">
                      <span>{rec.priority} priority</span>
                      <span className="mx-1.5 text-zinc-600">·</span>
                      <span className="font-mono-tabular text-[#9D91FF]">+{rec.impactPoints} pts potential</span>
                    </div>
                    <div className="text-sm font-medium text-zinc-100">{rec.title}</div>
                    <p className="text-xs text-zinc-400 leading-relaxed">{rec.rationale}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate(rec.targetSection)}
                    className="px-3 py-1.5 rounded-md border border-white/[0.1] hover:bg-white/[0.06] text-xs text-zinc-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Review
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl bg-[#101117] border border-white/[0.08] p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-semibold text-white">Recent Activity</h2>
              <button
                type="button"
                onClick={() => onNavigate('exposure-timeline')}
                className="text-xs text-zinc-400 hover:text-zinc-200 cursor-pointer"
              >
                Chronological feed
              </button>
            </div>

            {recentActivity.length === 0 ? (
              <p className="text-sm text-zinc-400">
                No activity recorded yet. Analyze a footprint submission or Guardian message to log your first event.
              </p>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {recentActivity.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onNavigate('exposure-timeline')}
                    className="w-full text-left py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-4 hover:bg-white/[0.02] rounded px-1 -mx-1 transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-sm text-zinc-200 truncate">{item.title}</div>
                      <div className="text-xs text-zinc-500 truncate">
                        {item.category} · {item.source}
                      </div>
                    </div>
                    <span className="font-mono-tabular text-xs text-zinc-400 whitespace-nowrap shrink-0">
                      {new Date(item.occurredAt).toLocaleDateString()}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
