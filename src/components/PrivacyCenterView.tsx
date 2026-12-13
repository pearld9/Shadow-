import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CheckSquare,
  Download,
  Lock,
  Search,
  ShieldCheck,
  Square,
} from 'lucide-react';
import type {
  BreachCheckResult,
  NavSection,
  PrivacyChecklistItem,
  ShadowWorkspaceData,
} from '../types/shadow.ts';

interface PrivacyCenterViewProps {
  workspace: ShadowWorkspaceData;
  isAuthenticated: boolean;
  onSignIn: () => void;
  onNavigate: (section: NavSection) => void;
  onToggleChecklist: (itemKey: string, isCompleted: boolean) => Promise<void>;
  onCheckBreach: (email: string) => Promise<BreachCheckResult>;
  onUpdateSettings: (updates: {
    consentFootprintAnalysis?: boolean;
    consentWebSearch?: boolean;
    consentBiometricExposure?: boolean;
    retentionDays?: number;
  }) => Promise<void>;
}

const CATEGORIES: Array<'All' | PrivacyChecklistItem['category']> = [
  'All',
  'Browser',
  'Permissions',
  'Trackers',
  'Credentials',
  'Device',
];

export function PrivacyCenterView({
  workspace,
  isAuthenticated,
  onSignIn,
  onNavigate,
  onToggleChecklist,
  onCheckBreach,
  onUpdateSettings,
}: PrivacyCenterViewProps) {
  const [catFilter, setCatFilter] = useState<'All' | PrivacyChecklistItem['category']>('All');
  const [breachEmail, setBreachEmail] = useState(workspace.profile?.email ?? '');
  const [checkingBreach, setCheckingBreach] = useState(false);
  const [breachResult, setBreachResult] = useState<BreachCheckResult | null>(null);
  const [breachError, setBreachError] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [busySettingKey, setBusySettingKey] = useState<'footprint' | 'web' | 'biometric' | null>(null);
  const [settingsError, setSettingsError] = useState<string | null>(null);

  useEffect(() => {
    if (!breachEmail && workspace.profile?.email) {
      setBreachEmail(workspace.profile.email);
    }
  }, [workspace.profile?.email, breachEmail]);

  const checklist = workspace.privacyChecklist;
  const completedCount = checklist.filter((c) => c.isCompleted).length;
  const visibleChecklist = checklist.filter(
    (c) => catFilter === 'All' || c.category === catFilter,
  );

  const categoryBreakdown = (
    ['Browser', 'Permissions', 'Trackers', 'Credentials', 'Device'] as const
  ).map((category) => {
    const items = checklist.filter((c) => c.category === category);
    const done = items.filter((c) => c.isCompleted).length;
    const pct = items.length > 0 ? Math.round((done / items.length) * 100) : 0;
    return { category, total: items.length, done, pct };
  });

  const publicTiesCount = workspace.constellation.filter(
    (c) => c.visibilitySetting === 'Public',
  ).length;
  const openInferencesCount = workspace.inferences.filter((i) => i.status === 'open').length;

  const handleToggle = async (item: PrivacyChecklistItem) => {
    setBusyKey(item.itemKey);
    try {
      await onToggleChecklist(item.itemKey, !item.isCompleted);
    } finally {
      setBusyKey(null);
    }
  };

  const handleUpdateConsentSetting = async (
    key: 'footprint' | 'web' | 'biometric',
    updates: {
      consentFootprintAnalysis?: boolean;
      consentWebSearch?: boolean;
      consentBiometricExposure?: boolean;
    },
  ) => {
    setBusySettingKey(key);
    setSettingsError(null);
    try {
      await onUpdateSettings(updates);
    } catch (err: unknown) {
      setSettingsError(err instanceof Error ? err.message : 'Unable to update consent setting.');
    } finally {
      setBusySettingKey(null);
    }
  };

  const handleBreachSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBreachError(null);
    setBreachResult(null);
    if (!isAuthenticated) {
      setBreachError('Sign in with Google to run Breach Monitor lookups.');
      return;
    }
    setCheckingBreach(true);
    try {
      const res = await onCheckBreach(breachEmail || workspace.profile?.email || '');
      setBreachResult(res);
    } catch (err: unknown) {
      setBreachError(err instanceof Error ? err.message : 'Unable to run breach lookup.');
    } finally {
      setCheckingBreach(false);
    }
  };

  const handleExportSnapshot = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      mode: workspace.mode,
      profile: workspace.profile,
      submissions: workspace.submissions,
      discoveries: workspace.discoveries,
      inferences: workspace.inferences,
      guardianAnalyses: workspace.guardianAnalyses,
      contentScans: workspace.contentScans,
      privacyChecklist: workspace.privacyChecklist,
      constellation: workspace.constellation,
      scorecard: workspace.scorecard,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `shadow-privacy-export-${workspace.mode}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-white/[0.08]">
        <div className="space-y-1.5">
          <div className="text-xs text-zinc-400">
            Privacy Center · {workspace.isDemoData ? 'DEMO DATA' : 'PERSONAL VAULT'}
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-white">
            Visibility Controls, Safeguards & Breach Monitor
          </h1>
          <p className="text-sm text-zinc-400 max-w-2xl">
            Manage personal exposure visibility, track browser & device privacy hardening in PostgreSQL, verify email breach status honestly, and govern consent & retention.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportSnapshot}
            className="px-3.5 py-2 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-xs font-medium text-white flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export Data</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className="px-3.5 py-2 rounded-lg bg-[#7C6CF6] hover:bg-[#6D5CE7] text-xs font-medium text-white whitespace-nowrap cursor-pointer"
          >
            Deletion & Account Controls
          </button>
        </div>
      </section>

      {/* Personal Information Visibility Overview Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl bg-[#111218] border border-white/[0.08] p-5 space-y-1">
          <div className="text-xs text-zinc-400">Open Exposure Signals</div>
          <div className="font-mono-tabular text-2xl font-semibold text-white">
            {openInferencesCount}
          </div>
          <button
            type="button"
            onClick={() => onNavigate('digital-identity')}
            className="text-xs text-[#9D91FF] hover:text-white cursor-pointer"
          >
            Manage in Digital Identity
          </button>
        </div>

        <div className="rounded-xl bg-[#111218] border border-white/[0.08] p-5 space-y-1">
          <div className="text-xs text-zinc-400">Public Constellation Ties</div>
          <div className="font-mono-tabular text-2xl font-semibold text-white">
            {publicTiesCount}
          </div>
          <button
            type="button"
            onClick={() => onNavigate('privacy-constellation')}
            className="text-xs text-[#9D91FF] hover:text-white cursor-pointer"
          >
            Tighten boundaries
          </button>
        </div>

        <div className="rounded-xl bg-[#111218] border border-white/[0.08] p-5 space-y-1">
          <div className="text-xs text-zinc-400">Privacy Checklist</div>
          <div className="font-mono-tabular text-2xl font-semibold text-white">
            {completedCount}/{checklist.length}
          </div>
          <div className="text-xs text-zinc-500">Saved to PostgreSQL</div>
        </div>

        <div className="rounded-xl bg-[#111218] border border-white/[0.08] p-5 space-y-1">
          <div className="text-xs text-zinc-400">Stored Private Uploads</div>
          <div className="font-mono-tabular text-2xl font-semibold text-white">
            {workspace.contentScans.filter((c) => c.hasFile).length +
              workspace.evidenceVault.filter((v) => v.hasAttachment).length}
          </div>
          <button
            type="button"
            onClick={() => onNavigate('content-protection')}
            className="text-xs text-[#9D91FF] hover:text-white cursor-pointer"
          >
            Review uploaded media
          </button>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Persistent Privacy Configuration Checklist */}
        <div className="lg:col-span-7 rounded-xl bg-[#111218] border border-white/[0.08] p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold text-white">
                Privacy & Device Hygiene Checklist
              </h2>
              <p className="text-xs text-zinc-400">
                Updating items directly updates your Device Security & Privacy indicators
              </p>
            </div>
            <span className="font-mono-tabular text-xs text-[#9D91FF]">
              {completedCount} of {checklist.length} verified
            </span>
          </div>

          {/* 5-Category Hardening Progress Breakdown */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            {categoryBreakdown.map((b) => {
              const active = catFilter === b.category;
              return (
                <button
                  key={b.category}
                  type="button"
                  onClick={() => setCatFilter(active ? 'All' : b.category)}
                  className={`rounded-lg border p-2.5 text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#7C6CF6]/15 border-[#7C6CF6]/60'
                      : 'bg-[#09090D] border-white/[0.06] hover:border-white/[0.14]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 text-[11px]">
                    <span className="text-zinc-300 truncate">{b.category}</span>
                    <span className="font-mono-tabular text-zinc-400">
                      {b.done}/{b.total}
                    </span>
                  </div>
                  <div className="mt-2 h-1 rounded-full bg-white/[0.08] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#7C6CF6] transition-all duration-300"
                      style={{ width: `${b.pct}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCatFilter(cat)}
                className={`px-2.5 py-1.5 rounded-md text-xs transition-colors cursor-pointer whitespace-nowrap ${
                  catFilter === cat
                    ? 'bg-white/[0.12] text-white font-medium'
                    : 'text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.04]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="divide-y divide-white/[0.06]">
            {visibleChecklist.map((item) => (
              <button
                key={item.itemKey}
                type="button"
                disabled={busyKey === item.itemKey}
                onClick={() => void handleToggle(item)}
                className="w-full py-4 first:pt-1 last:pb-0 flex items-start gap-3 text-left transition-colors cursor-pointer group"
              >
                {item.isCompleted ? (
                  <CheckSquare className="h-4 w-4 text-[#7C6CF6] shrink-0 mt-0.5" />
                ) : (
                  <Square className="h-4 w-4 text-zinc-500 group-hover:text-zinc-300 shrink-0 mt-0.5" />
                )}
                <div className="space-y-1 min-w-0">
                  <div className="text-xs text-zinc-400">{item.category}</div>
                  <div
                    className={`text-sm font-medium ${
                      item.isCompleted ? 'line-through text-zinc-500' : 'text-zinc-100'
                    }`}
                  >
                    {item.label}
                  </div>
                  <p className="text-xs text-zinc-400 leading-relaxed">{item.guidance}</p>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Right Column: Breach Monitor + Consent & Data Access Overview */}
        <div className="lg:col-span-5 space-y-6">
          {/* Breach Monitor */}
          <div className="rounded-xl bg-[#111218] border border-white/[0.08] p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-white">
                <Lock className="h-4 w-4 text-[#9D91FF]" />
                <h2 className="font-display text-lg font-semibold">Breach Monitor</h2>
              </div>
              <span className="text-xs text-zinc-400">
                {workspace.hibpConfigured ? 'HIBP API Active' : 'Provider Key Optional'}
              </span>
            </div>

            <p className="text-xs text-zinc-400 leading-relaxed">
              Checks verified breach records via Have I Been Pwned when the server breach-lookup key is configured. SHADOW never fabricates or simulates breach hits.
            </p>

            <form onSubmit={handleBreachSubmit} className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="h-3.5 w-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={breachEmail}
                  onChange={(e) => setBreachEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full pl-8 pr-3 py-2 rounded-lg bg-[#09090D] border border-white/[0.1] text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#7C6CF6]"
                />
              </div>
              <button
                type="submit"
                disabled={checkingBreach}
                className="px-3.5 py-2 rounded-lg bg-[#7C6CF6] hover:bg-[#6D5CE7] disabled:opacity-50 text-xs font-medium text-white whitespace-nowrap cursor-pointer"
              >
                {checkingBreach ? 'Checking...' : 'Check Email'}
              </button>
            </form>

            {!isAuthenticated && (
              <button
                type="button"
                onClick={onSignIn}
                className="text-xs text-[#9D91FF] hover:text-white cursor-pointer"
              >
                Sign in with Google to run Breach Monitor
              </button>
            )}

            {breachError && (
              <div role="alert" className="rounded-lg bg-rose-500/10 border border-rose-500/30 p-3 text-xs text-rose-200">
                {breachError}
              </div>
            )}

            {breachResult && (
              <div className="rounded-lg bg-[#161822] border border-white/[0.08] p-4 space-y-2 text-xs">
                <div className="flex items-center gap-2 font-medium text-white">
                  {!breachResult.configured ? (
                    <AlertTriangle className="h-4 w-4 text-amber-300 shrink-0" />
                  ) : breachResult.breaches.length > 0 ? (
                    <AlertTriangle className="h-4 w-4 text-rose-300 shrink-0" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                  )}
                  <span>{breachResult.message}</span>
                </div>

                {breachResult.breaches.length > 0 && (
                  <div className="divide-y divide-white/[0.06] pt-2">
                    {breachResult.breaches.map((b) => (
                      <div key={b.name} className="py-2 space-y-1">
                        <div className="font-medium text-rose-200">
                          {b.name} · <span className="font-mono-tabular">{b.breachDate}</span>
                        </div>
                        <div className="text-zinc-400">Exposed: {b.dataClasses.join(', ')}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Consent & Data Governance Controls */}
          <div className="rounded-xl bg-[#111218] border border-white/[0.08] p-6 space-y-4">
            <div className="flex items-center justify-between gap-2 text-white">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[#9D91FF]" />
                <h2 className="font-display text-lg font-semibold">Consent & Data Access</h2>
              </div>
              {!isAuthenticated && (
                <button
                  type="button"
                  onClick={onSignIn}
                  className="text-xs text-[#9D91FF] hover:text-white cursor-pointer"
                >
                  Sign in to edit
                </button>
              )}
            </div>

            {settingsError && (
              <div role="alert" className="rounded-lg bg-rose-500/10 border border-rose-500/30 p-3 text-xs text-rose-200">
                {settingsError}
              </div>
            )}

            <div className="divide-y divide-white/[0.06] text-xs">
              <div className="py-3 flex items-center justify-between gap-3">
                <div>
                  <div className="font-medium text-zinc-200">Footprint AI Analysis</div>
                  <div className="text-zinc-500">Processes user-supplied bio/context</div>
                </div>
                <button
                  type="button"
                  disabled={!isAuthenticated || busySettingKey !== null}
                  onClick={() =>
                    void handleUpdateConsentSetting('footprint', {
                      consentFootprintAnalysis: !workspace.profile?.consentFootprintAnalysis,
                    })
                  }
                  className={`px-3 py-1 rounded-md font-medium cursor-pointer disabled:opacity-45 whitespace-nowrap ${
                    workspace.profile?.consentFootprintAnalysis
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-white/[0.08] text-zinc-300'
                  }`}
                >
                  {busySettingKey === 'footprint'
                    ? 'Saving...'
                    : workspace.profile?.consentFootprintAnalysis
                      ? 'Enabled'
                      : 'Disabled'}
                </button>
              </div>

              <div className="py-3 flex items-center justify-between gap-3">
                <div>
                  <div className="font-medium text-zinc-200">Public Web Search Grounding</div>
                  <div className="text-zinc-500">Legitimate indexed web search via Gemini</div>
                </div>
                <button
                  type="button"
                  disabled={!isAuthenticated || busySettingKey !== null}
                  onClick={() =>
                    void handleUpdateConsentSetting('web', {
                      consentWebSearch: !workspace.profile?.consentWebSearch,
                    })
                  }
                  className={`px-3 py-1 rounded-md font-medium cursor-pointer disabled:opacity-45 whitespace-nowrap ${
                    workspace.profile?.consentWebSearch
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-white/[0.08] text-zinc-300'
                  }`}
                >
                  {busySettingKey === 'web'
                    ? 'Saving...'
                    : workspace.profile?.consentWebSearch
                      ? 'Enabled'
                      : 'Disabled'}
                </button>
              </div>

              <div className="py-3 flex items-center justify-between gap-3">
                <div>
                  <div className="font-medium text-zinc-200">Portrait Hygiene Reference</div>
                  <div className="text-zinc-500">Opt-in local photo inspection only</div>
                </div>
                <button
                  type="button"
                  disabled={!isAuthenticated || busySettingKey !== null}
                  onClick={() =>
                    void handleUpdateConsentSetting('biometric', {
                      consentBiometricExposure: !workspace.profile?.consentBiometricExposure,
                    })
                  }
                  className={`px-3 py-1 rounded-md font-medium cursor-pointer disabled:opacity-45 whitespace-nowrap ${
                    workspace.profile?.consentBiometricExposure
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-white/[0.08] text-zinc-300'
                  }`}
                >
                  {busySettingKey === 'biometric'
                    ? 'Saving...'
                    : workspace.profile?.consentBiometricExposure
                      ? 'Enabled'
                      : 'Disabled'}
                </button>
              </div>

              <div className="py-3 flex items-center justify-between gap-3">
                <div>
                  <div className="font-medium text-zinc-200">Account Security</div>
                  <div className="text-zinc-500">
                    Google Sign-In verified · Zero password storage
                  </div>
                </div>
                <span className="text-emerald-400">Active</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
