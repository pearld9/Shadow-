import { useState, type FormEvent } from 'react';
import {
  ArrowUpRight,
  Check,
  ExternalLink,
  Globe,
  Info,
  Network,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
} from 'lucide-react';
import type {
  ExposureCategory,
  NavSection,
  ShadowWorkspaceData,
  TwinSection,
} from '../types/shadow.ts';

interface DigitalIdentityViewProps {
  workspace: ShadowWorkspaceData;
  isAuthenticated: boolean;
  onSignIn: () => void;
  onNavigate?: (section: NavSection) => void;
  onGrantConsent: () => Promise<void>;
  onToggleWebSearchConsent: (enabled: boolean) => Promise<void>;
  onAnalyzeFootprint: (payload: {
    label: string;
    profileUrl: string;
    username: string;
    suppliedContext: string;
    enablePublicSearch: boolean;
  }) => Promise<{ summary: string; limitationsNote: string } | null>;
  onGenerateObserverReport: (focusPrompt: string) => Promise<void>;
  onToggleInferenceStatus: (inferenceId: number, status: 'open' | 'mitigated') => Promise<void>;
  onDeleteSubmission: (submissionId: number) => Promise<void>;
}

const TWIN_SECTIONS: Array<{ key: TwinSection; title: string; subtitle: string }> = [
  { key: 'identity', title: 'Identity', subtitle: 'Core identifiers, handles & persona signals' },
  { key: 'interests', title: 'Interests', subtitle: 'Topics, communities & domain affinities' },
  { key: 'activities', title: 'Activities', subtitle: 'Published events, talks & recurring projects' },
  { key: 'social_connections', title: 'Social Connections', subtitle: 'Visible peers, clubs & organizational links' },
  { key: 'public_locations', title: 'Public Locations', subtitle: 'Cities, routes & geographic anchors' },
  { key: 'digital_habits', title: 'Digital Habits', subtitle: 'Posting cadences, active hours & platform patterns' },
  { key: 'potential_exposure', title: 'Potential Exposure', subtitle: 'Synthesized pretexting or correlation risks' },
];

const EXPOSURE_CATEGORIES: Array<'All' | ExposureCategory> = [
  'All',
  'Identity',
  'Location',
  'Social Graph',
  'Metadata',
  'Credentials & Handles',
  'Behavioral',
];

const SAMPLE_PRESETS = [
  {
    label: 'Developer Portfolio & Forum Bio',
    profileUrl: 'https://github.com/alex-mercer-demo',
    username: 'amercer_robotics',
    suppliedContext:
      'Embedded systems engineer based in Munich. Maintainer of open-source drone telemetry tools. Regular weekend participant at Isar Rowing Club. Contact via amercer_robotics across Discord and GitHub.',
  },
  {
    label: 'Student Athlete Public Bio',
    profileUrl: 'https://example.invalid/campus-roster',
    username: 'jordan_k_track',
    suppliedContext:
      'Sophomore studying biomedical engineering at Northbridge University. Varsity 800m runner. Posts morning training splits from Meadowbrook Track every Tuesday and Thursday at 6:30 AM.',
  },
];

export function DigitalIdentityView({
  workspace,
  isAuthenticated,
  onSignIn,
  onNavigate,
  onGrantConsent,
  onToggleWebSearchConsent,
  onAnalyzeFootprint,
  onGenerateObserverReport,
  onToggleInferenceStatus,
  onDeleteSubmission,
}: DigitalIdentityViewProps) {
  const [subView, setSubView] = useState<'analyzer' | 'twin' | 'observer' | 'sources'>('analyzer');
  const [categoryFilter, setCategoryFilter] = useState<'All' | ExposureCategory>('All');
  const [searchQuery, setSearchQuery] = useState('');

  const [label, setLabel] = useState('');
  const [profileUrl, setProfileUrl] = useState('');
  const [username, setUsername] = useState('');
  const [suppliedContext, setSuppliedContext] = useState('');
  const [enablePublicSearch, setEnablePublicSearch] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [grantingConsent, setGrantingConsent] = useState(false);
  const [togglingWebConsent, setTogglingWebConsent] = useState(false);
  const [togglingInferenceId, setTogglingInferenceId] = useState<number | null>(null);
  const [deletingSubmissionId, setDeletingSubmissionId] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [analysisFeedback, setAnalysisFeedback] = useState<{
    summary: string;
    limitationsNote: string;
  } | null>(null);

  // Observer Simulation state
  const [observerFocus, setObserverFocus] = useState('');
  const [runningObserver, setRunningObserver] = useState(false);
  const [observerError, setObserverError] = useState<string | null>(null);

  const hasConsent = workspace.profile?.consentFootprintAnalysis ?? false;
  const hasWebSearchConsent = workspace.profile?.consentWebSearch ?? false;
  const latestObserverReport = workspace.observerReports[0] ?? null;

  const filteredInferences = workspace.inferences.filter((item) => {
    const matchesCat = categoryFilter === 'All' || item.exposureCategory === categoryFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      item.identifiedInfo.toLowerCase().includes(q) ||
      item.potentialInference.toLowerCase().includes(q) ||
      item.sourceAttribution.toLowerCase().includes(q);
    return matchesCat && matchesSearch;
  });

  const handleLoadSample = (preset: (typeof SAMPLE_PRESETS)[number]) => {
    setLabel(preset.label);
    setProfileUrl(preset.profileUrl);
    setUsername(preset.username);
    setSuppliedContext(preset.suppliedContext);
    setErrorMsg(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setAnalysisFeedback(null);

    if (!isAuthenticated) {
      setErrorMsg('Sign in with Google to run AI Digital Footprint analysis and persist findings.');
      return;
    }

    if (!hasConsent) {
      setErrorMsg('Please confirm explicit processing consent below before analyzing.');
      return;
    }

    if (enablePublicSearch && !hasWebSearchConsent) {
      setErrorMsg('Enable Public Web Grounding consent below before using live search grounding.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await onAnalyzeFootprint({
        label,
        profileUrl,
        username,
        suppliedContext,
        enablePublicSearch,
      });
      if (result) {
        setAnalysisFeedback(result);
        setLabel('');
        setProfileUrl('');
        setUsername('');
        setSuppliedContext('');
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Analysis failed. Please review your input.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGrantConsentClick = async () => {
    setErrorMsg(null);
    setGrantingConsent(true);
    try {
      await onGrantConsent();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save consent preference.');
    } finally {
      setGrantingConsent(false);
    }
  };

  const handleEnableWebConsentClick = async () => {
    setErrorMsg(null);
    setTogglingWebConsent(true);
    try {
      await onToggleWebSearchConsent(true);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to enable web grounding consent.');
    } finally {
      setTogglingWebConsent(false);
    }
  };

  const handleToggleInference = async (inferenceId: number, status: 'open' | 'mitigated') => {
    setTogglingInferenceId(inferenceId);
    try {
      await onToggleInferenceStatus(inferenceId, status);
    } finally {
      setTogglingInferenceId(null);
    }
  };

  const handleDeleteSub = async (submissionId: number) => {
    setDeletingSubmissionId(submissionId);
    try {
      await onDeleteSubmission(submissionId);
    } finally {
      setDeletingSubmissionId(null);
    }
  };

  const handleRunObserver = async (e: FormEvent) => {
    e.preventDefault();
    setObserverError(null);
    if (!isAuthenticated) {
      setObserverError('Sign in with Google to generate a live Observer Simulation.');
      return;
    }
    setRunningObserver(true);
    try {
      await onGenerateObserverReport(observerFocus);
    } catch (err: unknown) {
      setObserverError(err instanceof Error ? err.message : 'Observer Simulation failed.');
    } finally {
      setRunningObserver(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Header & Sub-Navigation */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-6 border-b border-white/[0.08]">
        <div className="space-y-1.5">
          <div className="text-xs text-zinc-400">
            Digital Identity Intelligence
            <span className="mx-2 text-zinc-600">·</span>
            <span>{workspace.isDemoData ? 'DEMO DATA' : 'PERSONAL VAULT'}</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-white">
            Understand what public signals reveal about you.
          </h1>
          <p className="text-sm text-zinc-400 max-w-2xl">
            Combines user-supplied context with optional Gemini public web grounding, clearly separating verified source links from AI inferences.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#111218] border border-white/[0.08] self-start shrink-0">
          {(
            [
              { id: 'analyzer', label: 'Footprint Analyzer' },
              { id: 'twin', label: 'Digital Twin' },
              { id: 'observer', label: 'Observer Simulation' },
              { id: 'sources', label: 'Sources & Limits' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubView(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                subView === tab.id
                  ? 'bg-[#7C6CF6] text-white'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </section>

      {/* SUBVIEW 1: DIGITAL FOOTPRINT ANALYZER */}
      {subView === 'analyzer' && (
        <div className="space-y-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Input Workbench */}
            <form
              onSubmit={handleSubmit}
              className="lg:col-span-5 rounded-xl bg-[#111218] border border-white/[0.08] p-6 space-y-5"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-lg font-semibold text-white">
                  Submit Public Context
                </h2>
                <span className="text-xs text-zinc-400">Grounded & AI</span>
              </div>

              <div className="space-y-1.5">
                <div className="text-xs text-zinc-400">Load a fictional test case</div>
                <div className="flex flex-wrap gap-2">
                  {SAMPLE_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => handleLoadSample(preset)}
                      className="px-2.5 py-1.5 rounded-md bg-[#161822] hover:bg-[#1E2130] border border-white/[0.08] text-xs text-zinc-300 transition-colors cursor-pointer"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <label htmlFor="fp-label" className="block text-xs text-zinc-300 mb-1.5">
                    Submission label *
                  </label>
                  <input
                    id="fp-label"
                    type="text"
                    required
                    maxLength={120}
                    value={label}
                    onChange={(e) => setLabel(e.target.value)}
                    placeholder="e.g., Personal Portfolio & GitHub Bio"
                    className="w-full rounded-lg bg-[#09090D] border border-white/[0.1] px-3.5 py-2 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-[#7C6CF6]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="fp-url" className="block text-xs text-zinc-300 mb-1.5">
                      Public profile URL (optional)
                    </label>
                    <input
                      id="fp-url"
                      type="url"
                      maxLength={300}
                      value={profileUrl}
                      onChange={(e) => setProfileUrl(e.target.value)}
                      placeholder="https://example.com/profile"
                      className="w-full rounded-lg bg-[#09090D] border border-white/[0.1] px-3.5 py-2 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-[#7C6CF6]"
                    />
                  </div>
                  <div>
                    <label htmlFor="fp-user" className="block text-xs text-zinc-300 mb-1.5">
                      Public username / handle
                    </label>
                    <input
                      id="fp-user"
                      type="text"
                      maxLength={80}
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="e.g., jdoe_dev"
                      className="w-full rounded-lg bg-[#09090D] border border-white/[0.1] px-3.5 py-2 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-[#7C6CF6]"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="fp-context" className="block text-xs text-zinc-300 mb-1.5">
                    Bio, post text, or public details to evaluate *
                  </label>
                  <textarea
                    id="fp-context"
                    required
                    rows={5}
                    maxLength={4000}
                    value={suppliedContext}
                    onChange={(e) => setSuppliedContext(e.target.value)}
                    placeholder="Paste public bio lines, conference listings, or profile descriptions you want SHADOW to evaluate..."
                    className="w-full rounded-lg bg-[#09090D] border border-white/[0.1] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-[#7C6CF6]"
                  />
                </div>

                {/* Public Web Search Grounding Option */}
                <div className="rounded-lg bg-[#09090D] border border-white/[0.08] p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex items-center gap-2 text-xs font-medium text-zinc-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={enablePublicSearch}
                        onChange={(e) => setEnablePublicSearch(e.target.checked)}
                        className="rounded border-white/20 bg-[#111218] text-[#7C6CF6] focus:ring-[#7C6CF6]"
                      />
                      <Globe className="h-3.5 w-3.5 text-[#9D91FF]" />
                      <span>Include Public Web Search Grounding</span>
                    </label>
                  </div>
                  <p className="text-[11px] text-zinc-500 leading-relaxed">
                    Uses Gemini Google Search grounding to check legitimately indexed public web results for your supplied identifiers and returns exact source URLs without fabrication.
                  </p>
                  {isAuthenticated && enablePublicSearch && !hasWebSearchConsent && (
                    <button
                      type="button"
                      disabled={togglingWebConsent}
                      onClick={() => void handleEnableWebConsentClick()}
                      className="px-3 py-1 rounded bg-white/[0.08] hover:bg-white/[0.14] disabled:opacity-50 text-xs text-white cursor-pointer"
                    >
                      {togglingWebConsent ? 'Enabling...' : 'Enable Public Web Grounding Consent'}
                    </button>
                  )}
                </div>
              </div>

              {/* Explicit Consent Gate */}
              {!isAuthenticated ? (
                <div className="rounded-lg bg-[#161822] border border-white/[0.08] p-4 space-y-2.5">
                  <div className="text-xs font-medium text-white">Sign in required for AI analysis</div>
                  <p className="text-xs text-zinc-400 leading-relaxed">
                    Sign in with Google to run live Gemini footprint analysis and store verified discoveries in your workspace.
                  </p>
                  <button
                    type="button"
                    onClick={onSignIn}
                    className="px-3.5 py-2 rounded-lg bg-[#7C6CF6] hover:bg-[#6D5CE7] text-white text-xs font-medium transition-colors cursor-pointer"
                  >
                    Sign in with Google
                  </button>
                </div>
              ) : !hasConsent ? (
                <div className="rounded-lg bg-[#161822] border border-white/[0.08] p-4 space-y-2.5">
                  <div className="text-xs font-medium text-white flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-[#9D91FF]" />
                    <span>Explicit processing consent required</span>
                  </div>
                  <p className="text-xs text-zinc-400 leading-relaxed">
                    Your submitted text is evaluated server-side solely to generate your Digital Twin inferences. Data is never used to train models.
                  </p>
                  <button
                    type="button"
                    disabled={grantingConsent}
                    onClick={() => void handleGrantConsentClick()}
                    className="px-3.5 py-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] disabled:opacity-50 text-xs font-medium text-white transition-colors cursor-pointer"
                  >
                    {grantingConsent ? 'Saving consent...' : 'Grant Footprint Analysis Consent'}
                  </button>
                </div>
              ) : (
                <div className="text-xs text-zinc-400 flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
                  <span>Consent active · Verified sources separated from AI inferences</span>
                </div>
              )}

              {errorMsg && (
                <div role="alert" className="rounded-lg bg-rose-500/10 border border-rose-500/30 p-3 text-xs text-rose-200">
                  {errorMsg}
                </div>
              )}

              {analysisFeedback && (
                <div className="rounded-lg bg-[#7C6CF6]/10 border border-[#7C6CF6]/30 p-4 space-y-2.5">
                  <div className="text-xs font-medium text-[#C4BDFF]">
                    Digital Twin, Discoveries & Constellation Updated
                  </div>
                  <p className="text-xs text-zinc-200 leading-relaxed">{analysisFeedback.summary}</p>
                  <p className="text-[11px] text-zinc-400">{analysisFeedback.limitationsNote}</p>
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => setSubView('twin')}
                      className="text-xs text-white hover:text-[#C4BDFF] font-medium flex items-center gap-1 cursor-pointer"
                    >
                      <span>Inspect Digital Twin</span>
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </button>
                    {onNavigate && (
                      <button
                        type="button"
                        onClick={() => onNavigate('privacy-constellation')}
                        className="text-xs text-[#9D91FF] hover:text-white font-medium flex items-center gap-1 cursor-pointer"
                      >
                        <Network className="h-3.5 w-3.5" />
                        <span>View in Privacy Constellation</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || !isAuthenticated || !hasConsent}
                className="w-full py-2.5 px-4 rounded-lg bg-[#7C6CF6] hover:bg-[#6D5CE7] disabled:opacity-45 disabled:cursor-not-allowed text-white text-sm font-medium transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <Sparkles className={`h-4 w-4 ${submitting ? 'animate-spin' : ''}`} />
                <span>{submitting ? 'Analyzing footprint & grounding web sources...' : 'Run Footprint Analysis'}</span>
              </button>
            </form>

            {/* Right Column: Verified Discoveries + AI Inferences */}
            <div className="lg:col-span-7 space-y-6">
              {/* Verified Public Discoveries Card */}
              <div className="rounded-xl bg-[#111218] border border-white/[0.08] p-6 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-lg font-semibold text-white">
                      Verified Discoveries ({workspace.discoveries.length})
                    </h2>
                    <p className="text-xs text-zinc-400">
                      Grounded public sources & user-supplied anchors (distinct from AI inferences)
                    </p>
                  </div>
                  <Globe className="h-4 w-4 text-[#9D91FF]" />
                </div>

                {workspace.discoveries.length === 0 ? (
                  <p className="text-xs text-zinc-500 py-4 border-t border-white/[0.06]">
                    No grounded discoveries recorded yet. Enable Public Web Search Grounding on your next submission to inspect indexed web sources.
                  </p>
                ) : (
                  <div className="divide-y divide-white/[0.06]">
                    {workspace.discoveries.map((disc) => (
                      <div key={disc.id} className="py-4 first:pt-1 last:pb-0 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
                          <div>
                            <span
                              className={
                                disc.verificationType === 'grounded_web'
                                  ? 'text-emerald-400 font-medium'
                                  : 'text-[#9D91FF] font-medium'
                              }
                            >
                              {disc.verificationType === 'grounded_web'
                                ? 'Verified Web Source'
                                : disc.verificationType === 'user_supplied'
                                  ? 'User-Supplied Anchor'
                                  : 'Derived Observation'}
                            </span>
                            <span className="mx-1.5 text-zinc-600">·</span>
                            <span>{disc.domain}</span>
                            <span className="mx-1.5 text-zinc-600">·</span>
                            <span>{disc.confidence} confidence</span>
                          </div>
                          <span className="font-mono-tabular text-zinc-500">
                            {new Date(disc.retrievedAt).toLocaleDateString()}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <div className="text-sm font-medium text-white">{disc.sourceTitle}</div>
                          {disc.sourceUrl && /^https?:\/\//i.test(disc.sourceUrl) && (
                            <a
                              href={disc.sourceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-xs text-[#9D91FF] hover:text-white flex items-center gap-1 shrink-0"
                            >
                              <span>Source</span>
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </div>

                        <p className="text-xs text-zinc-300 leading-relaxed">
                          <span className="text-zinc-500">Evidence: </span>
                          {disc.supportingEvidence}
                        </p>
                        <p className="text-xs text-zinc-400 leading-relaxed">
                          <span className="text-zinc-500">Privacy impact: </span>
                          {disc.privacyImplications}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* AI Inferences Feed */}
              <div className="rounded-xl bg-[#111218] border border-white/[0.08] p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-lg font-semibold text-white">
                      AI Identity Inferences ({filteredInferences.length})
                    </h2>
                    <p className="text-xs text-zinc-400">
                      Deduced correlations · Source attribution, confidence & mitigations
                    </p>
                  </div>

                  <div className="relative">
                    <Search className="h-3.5 w-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Filter inferences..."
                      className="pl-8 pr-3 py-1.5 rounded-lg bg-[#09090D] border border-white/[0.1] text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#7C6CF6] w-full sm:w-48"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {EXPOSURE_CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategoryFilter(cat)}
                      className={`px-2.5 py-1.5 rounded-md text-xs transition-colors cursor-pointer whitespace-nowrap ${
                        categoryFilter === cat
                          ? 'bg-white/[0.12] text-white font-medium'
                          : 'text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.04]'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                {filteredInferences.length === 0 ? (
                  <div className="py-12 text-center space-y-3 border-t border-white/[0.06]">
                    <div className="text-sm font-medium text-zinc-200">
                      No footprint inferences match this view
                    </div>
                    <p className="text-xs text-zinc-400 max-w-md mx-auto">
                      {workspace.inferences.length > 0
                        ? 'Try clearing your search or category filter to review recorded inferences.'
                        : 'Submit public bio text or handles on the left to build your personal Digital Twin.'}
                    </p>
                    {workspace.inferences.length > 0 && (categoryFilter !== 'All' || searchQuery.trim()) && (
                      <button
                        type="button"
                        onClick={() => {
                          setCategoryFilter('All');
                          setSearchQuery('');
                        }}
                        className="px-3 py-1.5 rounded-md bg-white/[0.08] hover:bg-white/[0.14] text-xs font-medium text-white cursor-pointer"
                      >
                        Reset Filters
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="divide-y divide-white/[0.06]">
                    {filteredInferences.map((inf) => {
                      const isMitigated = inf.status === 'mitigated';
                      const isBusy = togglingInferenceId === inf.id;
                      return (
                        <div key={inf.id} className="py-5 first:pt-2 last:pb-0 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="text-xs text-zinc-400">
                              <span
                                className={
                                  isMitigated
                                    ? 'text-emerald-400 font-medium'
                                    : inf.severity === 'Critical'
                                      ? 'text-rose-300 font-medium'
                                      : inf.severity === 'Elevated'
                                        ? 'text-amber-300 font-medium'
                                        : 'text-zinc-200'
                                }
                              >
                                {isMitigated ? 'Mitigated' : inf.severity}
                              </span>
                              <span className="mx-1.5 text-zinc-600">·</span>
                              <span>{inf.exposureCategory}</span>
                              <span className="mx-1.5 text-zinc-600">·</span>
                              <span>{inf.confidence} confidence</span>
                            </div>

                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void handleToggleInference(inf.id, isMitigated ? 'open' : 'mitigated')
                              }
                              className="px-2.5 py-1 rounded-md bg-white/[0.06] hover:bg-white/[0.12] disabled:opacity-50 text-xs text-zinc-200 transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                            >
                              {isBusy ? (
                                <span>Updating...</span>
                              ) : isMitigated ? (
                                <>
                                  <RotateCcw className="h-3 w-3" />
                                  <span>Reopen</span>
                                </>
                              ) : (
                                <>
                                  <Check className="h-3 w-3" />
                                  <span>Mark Mitigated</span>
                                </>
                              )}
                            </button>
                          </div>

                          <div className="space-y-1.5">
                            <div className="text-sm font-medium text-white">{inf.identifiedInfo}</div>
                            <p className="text-xs text-zinc-300 leading-relaxed">
                              <span className="text-zinc-500">AI Inference: </span>
                              {inf.potentialInference}
                            </p>
                            <p className="text-xs text-zinc-400 leading-relaxed">
                              <span className="text-zinc-500">Reasoning: </span>
                              {inf.reasoning}
                            </p>
                          </div>

                          <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-zinc-400">
                            <span>Source: {inf.sourceAttribution}</span>
                            <span className="text-[#9D91FF]">Action: {inf.recommendedAction}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SUBVIEW 2: DIGITAL TWIN */}
      {subView === 'twin' && (
        <div className="space-y-6">
          <div className="rounded-xl bg-[#111218] border border-white/[0.08] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-xs text-zinc-400">
                Digital Twin Synthesis · {workspace.isDemoData ? 'DEMO PERSONA (Elena Vance)' : 'PERSONAL PROFILE'}
              </div>
              <h2 className="font-display text-xl font-semibold text-white">
                How an external observer models your public identity
              </h2>
              <p className="text-xs text-zinc-400 max-w-2xl">
                Every node in your Digital Twin shows the underlying evidence and explicit reasoning so you can see exactly why a conclusion is drawn.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate('privacy-constellation')}
                  className="px-3.5 py-2 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-xs font-medium text-white flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <Network className="h-3.5 w-3.5 text-[#9D91FF]" />
                  <span>Explore Constellation</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setSubView('observer')}
                className="px-3.5 py-2 rounded-lg bg-[#7C6CF6] hover:bg-[#6D5CE7] text-xs font-medium text-white whitespace-nowrap cursor-pointer"
              >
                Run Observer Simulation
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {TWIN_SECTIONS.map((section) => {
              const items = workspace.inferences.filter((i) => i.twinSection === section.key);
              return (
                <div
                  key={section.key}
                  className="rounded-xl bg-[#111218] border border-white/[0.08] p-6 space-y-4"
                >
                  <div className="flex items-start justify-between gap-3 border-b border-white/[0.06] pb-3">
                    <div>
                      <h3 className="font-display text-base font-semibold text-white">
                        {section.title}
                      </h3>
                      <p className="text-xs text-zinc-400">{section.subtitle}</p>
                    </div>
                    <span className="font-mono-tabular text-xs text-zinc-400">
                      {items.length} {items.length === 1 ? 'signal' : 'signals'}
                    </span>
                  </div>

                  {items.length === 0 ? (
                    <p className="text-xs text-zinc-500 py-2">
                      No inferences currently mapped to {section.title.toLowerCase()}.
                    </p>
                  ) : (
                    <div className="divide-y divide-white/[0.06]">
                      {items.map((item) => (
                        <div key={item.id} className="py-3 first:pt-0 last:pb-0 space-y-1.5">
                          <div className="text-xs text-zinc-400">
                            <span>{item.confidence} confidence</span>
                            <span className="mx-1.5 text-zinc-600">·</span>
                            <span>{item.sourceAttribution}</span>
                          </div>
                          <div className="text-sm font-medium text-zinc-100">
                            {item.potentialInference}
                          </div>
                          <p className="text-xs text-zinc-400 leading-relaxed">
                            <span className="text-zinc-500">Evidence: </span>
                            {item.identifiedInfo}
                          </p>
                          <p className="text-xs text-zinc-400 leading-relaxed">
                            <span className="text-zinc-500">Why it matters: </span>
                            {item.reasoning}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SUBVIEW 3: OBSERVER SIMULATION */}
      {subView === 'observer' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleRunObserver}
            className="lg:col-span-4 rounded-xl bg-[#111218] border border-white/[0.08] p-6 space-y-4"
          >
            <div className="flex items-center gap-2 text-white">
              <UserCheck className="h-4 w-4 text-[#9D91FF]" />
              <h2 className="font-display text-lg font-semibold">Observer Simulation</h2>
            </div>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Answers: “If someone researched my digital footprint using legitimately available information, what could they realistically learn about me?”
            </p>

            <div>
              <label htmlFor="obs-focus" className="block text-xs text-zinc-300 mb-1.5">
                Researcher perspective or extra public context (optional)
              </label>
              <textarea
                id="obs-focus"
                rows={4}
                maxLength={1200}
                value={observerFocus}
                onChange={(e) => setObserverFocus(e.target.value)}
                placeholder="e.g., Recruiter screening my online presence, or stranger viewing my public GitHub and cycling club pages..."
                className="w-full rounded-lg bg-[#09090D] border border-white/[0.1] px-3.5 py-2.5 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-[#7C6CF6]"
              />
            </div>

            {observerError && (
              <div role="alert" className="rounded-lg bg-rose-500/10 border border-rose-500/30 p-3 text-xs text-rose-200">
                {observerError}
              </div>
            )}

            {!isAuthenticated ? (
              <button
                type="button"
                onClick={onSignIn}
                className="w-full py-2.5 px-4 rounded-lg bg-[#7C6CF6] hover:bg-[#6D5CE7] text-xs font-medium text-white cursor-pointer"
              >
                Sign in with Google to Simulate
              </button>
            ) : (
              <button
                type="submit"
                disabled={runningObserver}
                className="w-full py-2.5 px-4 rounded-lg bg-[#7C6CF6] hover:bg-[#6D5CE7] disabled:opacity-50 text-xs font-medium text-white flex items-center justify-center gap-2 cursor-pointer"
              >
                <Sparkles className="h-4 w-4" />
                <span>{runningObserver ? 'Generating Dossier...' : 'Generate Observer Dossier'}</span>
              </button>
            )}
          </form>

          <div className="lg:col-span-8 rounded-xl bg-[#111218] border border-white/[0.08] p-6 space-y-5">
            {latestObserverReport ? (
              <>
                <div className="flex flex-wrap items-start justify-between gap-2 pb-4 border-b border-white/[0.06]">
                  <div>
                    <div className="text-xs text-zinc-400">
                      Observer Dossier · {latestObserverReport.insufficientData ? 'Insufficient Data' : 'Synthesized Report'}
                    </div>
                    <h2 className="font-display text-xl font-semibold text-white mt-1">
                      What an External Observer Can Learn
                    </h2>
                  </div>
                  <span className="font-mono-tabular text-xs text-zinc-500">
                    {new Date(latestObserverReport.createdAt).toLocaleString()}
                  </span>
                </div>

                <p className="text-sm text-zinc-200 leading-relaxed">
                  {latestObserverReport.summary}
                </p>

                {!latestObserverReport.insufficientData && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2 border-t border-white/[0.06] text-xs leading-relaxed">
                    <div>
                      <div className="text-emerald-400 font-medium mb-1.5">Confirmed Facts</div>
                      <ul className="space-y-1.5 text-zinc-200 list-disc list-inside">
                        {latestObserverReport.confirmedFacts.map((f, i) => (
                          <li key={i}>{f}</li>
                        ))}
                      </ul>
                    </div>

                    <div>
                      <div className="text-[#C4BDFF] font-medium mb-1.5">Cross-Source Connections</div>
                      <ul className="space-y-1.5 text-zinc-300 list-disc list-inside">
                        {latestObserverReport.crossSourceConnections.map((c, i) => (
                          <li key={i}>{c}</li>
                        ))}
                      </ul>
                    </div>

                    <div>
                      <div className="text-amber-300 font-medium mb-1.5">Reasonable Inferences</div>
                      <ul className="space-y-1.5 text-zinc-300 list-disc list-inside">
                        {latestObserverReport.reasonableInferences.map((r, i) => (
                          <li key={i}>{r}</li>
                        ))}
                      </ul>
                    </div>

                    <div>
                      <div className="text-rose-300 font-medium mb-1.5">Exposed Personal Info</div>
                      <ul className="space-y-1.5 text-zinc-300 list-disc list-inside">
                        {latestObserverReport.exposedPersonalInfo.map((p, i) => (
                          <li key={i}>{p}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}

                <div className="pt-3 border-t border-white/[0.06] space-y-3 text-xs leading-relaxed">
                  <div>
                    <div className="text-zinc-500 mb-1">Speculation boundaries & information gaps</div>
                    <p className="text-zinc-300">{latestObserverReport.speculationOrGaps}</p>
                  </div>
                  <div>
                    <div className="text-zinc-500 mb-1">Confidence & supporting evidence</div>
                    <p className="text-zinc-400">{latestObserverReport.confidenceAndEvidence}</p>
                  </div>
                  <div>
                    <div className="text-zinc-500 mb-1.5">Recommended protective actions</div>
                    <ul className="space-y-1 text-[#C4BDFF] list-decimal list-inside">
                      {latestObserverReport.protectiveActions.map((a, i) => (
                        <li key={i}>{a}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </>
            ) : (
              <div className="py-12 text-center space-y-2">
                <UserCheck className="h-8 w-8 text-zinc-500 mx-auto" />
                <div className="text-sm font-medium text-white">Ready to run Observer Simulation</div>
                <p className="text-xs text-zinc-400 max-w-md mx-auto">
                  Click “Generate Observer Dossier” to see what an outsider could reasonably connect across your verified discoveries, Twin inferences, and Constellation ties.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUBVIEW 4: INTEGRATIONS & SOURCES */}
      {subView === 'sources' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 rounded-xl bg-[#111218] border border-white/[0.08] p-6 space-y-4">
            <h2 className="font-display text-lg font-semibold text-white">
              Submitted Sources ({workspace.submissions.length})
            </h2>
            {workspace.submissions.length === 0 ? (
              <p className="text-sm text-zinc-400 py-4">
                No personal submissions yet. Add public text or profile details in the Footprint Analyzer.
              </p>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {workspace.submissions.map((sub) => (
                  <div key={sub.id} className="py-4 first:pt-0 last:pb-0 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-white">{sub.label}</span>
                      <div className="flex items-center gap-3">
                        <span className="font-mono-tabular text-xs text-zinc-500">
                          {new Date(sub.createdAt).toLocaleDateString()}
                        </span>
                        {isAuthenticated && (
                          <button
                            type="button"
                            disabled={deletingSubmissionId === sub.id}
                            onClick={() => void handleDeleteSub(sub.id)}
                            aria-label={`Delete ${sub.label}`}
                            className="text-zinc-500 hover:text-rose-300 disabled:opacity-45 transition-colors cursor-pointer"
                          >
                            {deletingSubmissionId === sub.id ? (
                              <span className="text-[11px] text-zinc-400">Deleting...</span>
                            ) : (
                              <Trash2 className="h-3.5 w-3.5" />
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="text-xs text-zinc-400">
                      {sub.username ? `@${sub.username}` : 'No handle'}
                      <span className="mx-1.5 text-zinc-600">·</span>
                      <span>{sub.profileUrl || 'Text-only context'}</span>
                      <span className="mx-1.5 text-zinc-600">·</span>
                      <span>{sub.webSearchUsed ? 'Web Grounding Used' : 'Context-Only'}</span>
                    </div>
                    <p className="text-xs text-zinc-300 leading-relaxed">{sub.suppliedContext}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-5 rounded-xl bg-[#111218] border border-white/[0.08] p-6 space-y-4">
            <div className="flex items-center gap-2 text-white">
              <Info className="h-4 w-4 text-[#9D91FF]" />
              <h2 className="font-display text-lg font-semibold">Integration Transparency</h2>
            </div>
            <p className="text-xs text-zinc-400 leading-relaxed">
              SHADOW clearly discloses what data sources are active and refuses silent private scraping or fabricated claims.
            </p>
            <div className="divide-y divide-white/[0.06] text-xs">
              <div className="py-3 flex items-center justify-between gap-4">
                <span className="text-zinc-200">User-Supplied Bio & Handle AI</span>
                <span className="text-emerald-400">Active</span>
              </div>
              <div className="py-3 flex items-center justify-between gap-4">
                <span className="text-zinc-200">Gemini Public Web Search Grounding</span>
                <span className="text-emerald-400">Opt-In Active</span>
              </div>
              <div className="py-3 flex items-center justify-between gap-4">
                <span className="text-zinc-200">Private Social Network Scraping</span>
                <span className="text-zinc-500">Disabled by policy</span>
              </div>
              <div className="py-3 flex items-center justify-between gap-4">
                <span className="text-zinc-200">Internet-Wide Facial Recognition</span>
                <span className="text-zinc-500">Unavailable · Prohibited</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
