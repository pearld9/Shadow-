import { useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertTriangle,
  Download,
  FileText,
  FolderLock,
  LifeBuoy,
  Paperclip,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  downloadProtectedFile,
  readFileForUpload,
  type UploadedFilePayload,
} from '../lib/fileUpload.ts';
import type {
  GuardianAnalysis,
  GuardianCategory,
  ShadowWorkspaceData,
} from '../types/shadow.ts';

interface AiGuardianViewProps {
  workspace: ShadowWorkspaceData;
  isAuthenticated: boolean;
  onSignIn: () => void;
  onAnalyzeGuardian: (payload: {
    category: GuardianCategory;
    analysisMode: 'safety' | 'trust';
    submittedText: string;
    senderContext: string;
    attachment?: UploadedFilePayload | null;
  }) => Promise<void>;
  onDeleteGuardian: (analysisId: number) => Promise<void>;
  onSaveVaultItem: (payload: {
    title: string;
    category: string;
    incidentDate: string;
    description: string;
    attachment?: UploadedFilePayload | null;
  }) => Promise<void>;
  onDeleteVaultItem: (itemId: number) => Promise<void>;
}

const GUARDIAN_CATEGORIES: Array<{ name: GuardianCategory; detail: string }> = [
  { name: 'Bullying', detail: 'Repeated harassment, exclusion, or targeted humiliation patterns.' },
  { name: 'Manipulation', detail: 'Emotional pressure, artificial urgency, guilt, or isolation tactics.' },
  { name: 'Grooming Indicators', detail: 'Boundary testing, secrecy demands, and trust-escalation cues.' },
  { name: 'Scams', detail: 'Financial lures, urgent payment redirects, and spoofed support.' },
  { name: 'Impersonation', detail: 'Clone accounts mimicking known peers, schools, or employers.' },
  { name: 'Identity Theft', detail: 'Solicitation of IDs, recovery codes, MFA tokens, or banking details.' },
  { name: 'Suspicious Recruitment', detail: 'Unsolicited job or scholarship offers requesting upfront fees or sensitive data.' },
  { name: 'Online Safety', detail: 'Balanced communication & link safety evaluation.' },
];

const GUARDIAN_PRESETS = [
  {
    label: 'Urgent Account Alert Scam',
    category: 'Scams' as GuardianCategory,
    mode: 'safety' as const,
    senderContext: 'Direct message from @support_verify_team',
    text: 'URGENT: Your student email will be suspended in 90 minutes. Reply with your 6-digit login code or verify at http://campus-helpdesk-verify.example.invalid immediately.',
  },
  {
    label: 'Boundary / Secrecy Pressure',
    category: 'Manipulation' as GuardianCategory,
    mode: 'safety' as const,
    senderContext: 'New online acquaintance in hobby server',
    text: 'Do not mention to your parents or club coach that we are talking privately. If you really trust me, send a screenshot of your home schedule and switch to this private encrypted chat.',
  },
  {
    label: 'Benign Peer Coordination',
    category: 'Online Safety' as GuardianCategory,
    mode: 'trust' as const,
    senderContext: 'Lab classmate on course channel',
    text: 'Hey, are we still meeting at the library 2nd floor tables at 4 PM to finish the slides? No rush if you need to push to tomorrow.',
  },
];

export function AiGuardianView({
  workspace,
  isAuthenticated,
  onSignIn,
  onAnalyzeGuardian,
  onDeleteGuardian,
  onSaveVaultItem,
  onDeleteVaultItem,
}: AiGuardianViewProps) {
  const [activeTab, setActiveTab] = useState<'analyzer' | 'vault'>('analyzer');
  const [emergencyOpen, setEmergencyOpen] = useState(false);

  // Analyzer state
  const [category, setCategory] = useState<GuardianCategory>('Scams');
  const [analysisMode, setAnalysisMode] = useState<'safety' | 'trust'>('safety');
  const [senderContext, setSenderContext] = useState('');
  const [submittedText, setSubmittedText] = useState('');
  const [attachment, setAttachment] = useState<UploadedFilePayload | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [analyzerError, setAnalyzerError] = useState<string | null>(null);

  const [selectedAnalysisId, setSelectedAnalysisId] = useState<number | null>(
    workspace.guardianAnalyses[0]?.id ?? null,
  );
  const [historyFilter, setHistoryFilter] = useState<'All' | GuardianCategory>('All');
  const [deletingGuardianId, setDeletingGuardianId] = useState<number | null>(null);
  const [deletingVaultId, setDeletingVaultId] = useState<number | null>(null);
  const [downloadingVaultId, setDownloadingVaultId] = useState<number | null>(null);

  // Evidence Vault state
  const [vaultTitle, setVaultTitle] = useState('');
  const [vaultCategory, setVaultCategory] = useState<string>('Scams');
  const [vaultDate, setVaultDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [vaultDesc, setVaultDesc] = useState('');
  const [vaultFile, setVaultFile] = useState<UploadedFilePayload | null>(null);
  const [vaultSearch, setVaultSearch] = useState('');
  const [savingVault, setSavingVault] = useState(false);
  const [vaultError, setVaultError] = useState<string | null>(null);

  const filteredHistory = workspace.guardianAnalyses.filter(
    (g) => historyFilter === 'All' || g.category === historyFilter,
  );
  const selectedAnalysis: GuardianAnalysis | null =
    filteredHistory.find((g) => g.id === selectedAnalysisId) ??
    filteredHistory[0] ??
    workspace.guardianAnalyses[0] ??
    null;

  const filteredVault = workspace.evidenceVault.filter((v) => {
    const q = vaultSearch.trim().toLowerCase();
    return (
      !q ||
      v.title.toLowerCase().includes(q) ||
      v.category.toLowerCase().includes(q) ||
      v.description.toLowerCase().includes(q)
    );
  });

  const handleFileChange = async (
    e: ChangeEvent<HTMLInputElement>,
    setter: (f: UploadedFilePayload | null) => void,
    errSetter: (msg: string | null) => void,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    errSetter(null);
    try {
      const payload = await readFileForUpload(file);
      setter(payload);
    } catch (err: unknown) {
      errSetter(err instanceof Error ? err.message : 'Unable to attach file.');
    }
  };

  const handleSubmitAnalysis = async (e: FormEvent) => {
    e.preventDefault();
    setAnalyzerError(null);
    if (!isAuthenticated) {
      setAnalyzerError('Sign in with Google to run live AI Guardian analysis and save results.');
      return;
    }
    setSubmitting(true);
    try {
      await onAnalyzeGuardian({
        category,
        analysisMode,
        submittedText,
        senderContext,
        attachment,
      });
      setHistoryFilter('All');
      setSelectedAnalysisId(null);
      setSubmittedText('');
      setSenderContext('');
      setAttachment(null);
    } catch (err: unknown) {
      setAnalyzerError(err instanceof Error ? err.message : 'AI Guardian analysis failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteGuardianClick = async (analysisId: number) => {
    setDeletingGuardianId(analysisId);
    try {
      await onDeleteGuardian(analysisId);
      if (selectedAnalysisId === analysisId) {
        setSelectedAnalysisId(null);
      }
    } finally {
      setDeletingGuardianId(null);
    }
  };

  const handleDeleteVaultClick = async (itemId: number) => {
    setDeletingVaultId(itemId);
    try {
      await onDeleteVaultItem(itemId);
    } finally {
      setDeletingVaultId(null);
    }
  };

  const handleDownloadVaultAttachment = async (itemId: number, fileName: string) => {
    setDownloadingVaultId(itemId);
    setVaultError(null);
    try {
      await downloadProtectedFile(`/api/shadow/vault/${itemId}/file`, fileName);
    } catch (err: unknown) {
      setVaultError(err instanceof Error ? err.message : 'Unable to download attachment.');
    } finally {
      setDownloadingVaultId(null);
    }
  };

  const handleSaveToVaultFromAnalysis = async (item: GuardianAnalysis) => {
    if (!isAuthenticated) return;
    setVaultError(null);
    setSavingVault(true);
    try {
      await onSaveVaultItem({
        title: `${item.category}: ${item.inputSummary}`.slice(0, 130),
        category: item.category,
        incidentDate: item.createdAt.slice(0, 10),
        description: `${item.submittedText}\n\nAssessment (${item.riskClassification}): ${item.overallAssessment}`,
        attachment: null,
      });
      setActiveTab('vault');
    } catch (err: unknown) {
      setVaultError(err instanceof Error ? err.message : 'Unable to save analysis to Vault.');
    } finally {
      setSavingVault(false);
    }
  };

  const handleCreateVaultItem = async (e: FormEvent) => {
    e.preventDefault();
    setVaultError(null);
    if (!isAuthenticated) {
      setVaultError('Sign in with Google to save Evidence Vault records.');
      return;
    }
    setSavingVault(true);
    try {
      await onSaveVaultItem({
        title: vaultTitle,
        category: vaultCategory,
        incidentDate: vaultDate,
        description: vaultDesc,
        attachment: vaultFile,
      });
      setVaultTitle('');
      setVaultDesc('');
      setVaultFile(null);
    } catch (err: unknown) {
      setVaultError(err instanceof Error ? err.message : 'Failed to save Vault entry.');
    } finally {
      setSavingVault(false);
    }
  };

  const handleExportIncidentReport = () => {
    const lines = [
      '# SHADOW Incident & Evidence Draft Report',
      `Generated: ${new Date().toISOString()}`,
      `Workspace Mode: ${workspace.mode === 'demo' ? 'DEMO DATA' : 'PERSONAL VAULT'}`,
      `Account: ${workspace.profile?.email || 'Guest Preview'}`,
      '',
      '## Chronological Evidence Vault Records',
      ...workspace.evidenceVault.flatMap((item, idx) => [
        `### ${idx + 1}. ${item.title}`,
        `- Category: ${item.category}`,
        `- Incident Date: ${new Date(item.incidentDate).toLocaleString()}`,
        `- Summary: ${item.aiSummary}`,
        `- Details: ${item.description}`,
        item.attachmentName ? `- Attachment: ${item.attachmentName} (${item.attachmentMime})` : '- Attachment: None',
        '',
      ]),
      '## AI Guardian Risk Assessments',
      ...workspace.guardianAnalyses.flatMap((g, idx) => [
        `### ${idx + 1}. [${g.riskClassification}] ${g.category} — ${g.inputSummary}`,
        `- Overall Assessment: ${g.overallAssessment}`,
        `- Warning Signs: ${g.warningSigns.join('; ') || 'None identified'}`,
        `- Supporting Evidence: ${g.supportingEvidence.join('; ') || 'None'}`,
        `- Confidence & Limitations: ${g.confidenceAndLimitations}`,
        '',
      ]),
    ];

    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `shadow-incident-report-${workspace.mode}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const riskTone = (risk: GuardianAnalysis['riskClassification']) => {
    if (risk === 'Critical Threat' || risk === 'High Risk') return 'text-rose-300';
    if (risk === 'Moderate Concern') return 'text-amber-300';
    return 'text-emerald-400';
  };

  const RISK_TIERS: GuardianAnalysis['riskClassification'][] = [
    'Safe',
    'Low Risk',
    'Moderate Concern',
    'High Risk',
    'Critical Threat',
  ];

  return (
    <div className="space-y-8">
      {/* Header */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-6 border-b border-white/[0.08]">
        <div className="space-y-1.5">
          <div className="text-xs text-zinc-400">
            AI Guardian · {workspace.isDemoData ? 'DEMO DATA' : 'PERSONAL VAULT'}
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-white">
            Threat Reasoning, Trust Analyzer & Evidence Vault
          </h1>
          <p className="text-sm text-zinc-400 max-w-2xl">
            Inspect suspicious messages, links, impersonation attempts, or manipulative outreach with calibrated 7-part evidence reasoning.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#111218] border border-white/[0.08]">
            <button
              type="button"
              onClick={() => setActiveTab('analyzer')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'analyzer'
                  ? 'bg-[#7C6CF6] text-white'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              Guardian & Trust Analyzer
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('vault')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'vault'
                  ? 'bg-[#7C6CF6] text-white'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              Evidence Vault ({workspace.evidenceVault.length})
            </button>
          </div>

          <button
            type="button"
            onClick={() => setEmergencyOpen((v) => !v)}
            className="px-3.5 py-2 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-xs font-medium text-rose-200 transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <LifeBuoy className="h-3.5 w-3.5" />
            <span>Emergency Guidance</span>
          </button>
        </div>
      </section>

      {/* Emergency Safety Mode Drawer */}
      {emergencyOpen && (
        <section className="rounded-xl bg-[#111218] border border-rose-500/35 p-6 space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="text-xs text-rose-300 font-medium">
                Emergency Safety Workflow · Human-Controlled Escalation
              </div>
              <h2 className="font-display text-xl font-semibold text-white">
                Immediate Protective Steps
              </h2>
              <p className="text-xs text-zinc-400 max-w-2xl">
                SHADOW helps organize evidence and practical steps calmly. It never sends external messages or contacts third parties automatically without your explicit action.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setEmergencyOpen(false)}
              aria-label="Close emergency guidance"
              className="p-2 text-zinc-400 hover:text-white rounded-md cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs leading-relaxed">
            <div className="p-4 rounded-lg bg-[#161822] border border-white/[0.06] space-y-1.5">
              <div className="font-medium text-white">1. Stop & Preserve Evidence</div>
              <p className="text-zinc-400">
                Do not reply, send money, or delete original threads before capturing screenshots and sender handles in your Evidence Vault.
              </p>
            </div>
            <div className="p-4 rounded-lg bg-[#161822] border border-white/[0.06] space-y-1.5">
              <div className="font-medium text-white">2. Lock Down Accounts</div>
              <p className="text-zinc-400">
                If you clicked a link or shared a code, immediately change your email password, revoke unknown sessions, and enable app/hardware MFA.
              </p>
            </div>
            <div className="p-4 rounded-lg bg-[#161822] border border-white/[0.06] space-y-1.5">
              <div className="font-medium text-white">3. Escalate to Trusted People</div>
              <p className="text-zinc-400">
                Share your exported draft report with a trusted family member, school counselor, employer security team, or local authorities if physical safety is threatened.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => {
                setActiveTab('vault');
                setEmergencyOpen(false);
              }}
              className="px-3.5 py-2 rounded-lg bg-[#7C6CF6] hover:bg-[#6D5CE7] text-xs font-medium text-white cursor-pointer whitespace-nowrap"
            >
              Preserve Evidence in Vault
            </button>
            <button
              type="button"
              onClick={handleExportIncidentReport}
              className="px-3.5 py-2 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-xs font-medium text-white flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export Draft Incident Report</span>
            </button>
          </div>
        </section>
      )}

      {activeTab === 'analyzer' && (
        <div className="space-y-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Submission Form */}
            <form
              onSubmit={handleSubmitAnalysis}
              className="lg:col-span-5 rounded-xl bg-[#111218] border border-white/[0.08] p-6 space-y-5"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-lg font-semibold text-white">
                  Analyze Message or Link
                </h2>
                <div className="flex items-center gap-1 p-0.5 rounded-md bg-[#09090D] border border-white/[0.08]">
                  <button
                    type="button"
                    onClick={() => setAnalysisMode('safety')}
                    className={`px-2.5 py-1 rounded text-xs cursor-pointer whitespace-nowrap ${
                      analysisMode === 'safety'
                        ? 'bg-[#7C6CF6] text-white font-medium'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    Safety Scan
                  </button>
                  <button
                    type="button"
                    onClick={() => setAnalysisMode('trust')}
                    className={`px-2.5 py-1 rounded text-xs cursor-pointer whitespace-nowrap ${
                      analysisMode === 'trust'
                        ? 'bg-[#7C6CF6] text-white font-medium'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    Trust Analyzer
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-xs text-zinc-400">Load sample prompt</div>
                <div className="flex flex-wrap gap-1.5">
                  {GUARDIAN_PRESETS.map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => {
                        setCategory(p.category);
                        setAnalysisMode(p.mode);
                        setSenderContext(p.senderContext);
                        setSubmittedText(p.text);
                        setAnalyzerError(null);
                      }}
                      className="px-2.5 py-1.5 rounded-md bg-[#161822] hover:bg-[#1E2130] border border-white/[0.08] text-xs text-zinc-300 transition-colors cursor-pointer"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs text-zinc-300 mb-1.5">Risk Focus Category</label>
                <div className="grid grid-cols-2 gap-1.5">
                  {GUARDIAN_CATEGORIES.map((cat) => (
                    <button
                      key={cat.name}
                      type="button"
                      onClick={() => setCategory(cat.name)}
                      className={`px-2.5 py-2 rounded-lg border text-left text-xs transition-colors cursor-pointer truncate ${
                        category === cat.name
                          ? 'bg-[#7C6CF6]/20 border-[#7C6CF6] text-white font-medium'
                          : 'bg-[#09090D] border-white/[0.08] text-zinc-400 hover:text-zinc-100'
                      }`}
                    >
                      {cat.name}
                    </button>
                  ))}
                </div>
                <p className="mt-1.5 text-[11px] text-zinc-500">
                  {GUARDIAN_CATEGORIES.find((c) => c.name === category)?.detail}
                </p>
              </div>

              <div>
                <label htmlFor="guardian-sender" className="block text-xs text-zinc-300 mb-1.5">
                  Sender, domain, or context (optional)
                </label>
                <input
                  id="guardian-sender"
                  type="text"
                  maxLength={400}
                  value={senderContext}
                  onChange={(e) => setSenderContext(e.target.value)}
                  placeholder="e.g., DM from unknown recruiter asking for Telegram chat"
                  className="w-full rounded-lg bg-[#09090D] border border-white/[0.1] px-3.5 py-2 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-[#7C6CF6]"
                />
              </div>

              <div>
                <label htmlFor="guardian-text" className="block text-xs text-zinc-300 mb-1.5">
                  Suspicious message, email, URL, or conversation *
                </label>
                <textarea
                  id="guardian-text"
                  rows={5}
                  maxLength={6000}
                  value={submittedText}
                  onChange={(e) => setSubmittedText(e.target.value)}
                  placeholder="Paste the message text, suspicious link, or conversation excerpt to evaluate..."
                  className="w-full rounded-lg bg-[#09090D] border border-white/[0.1] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-[#7C6CF6]"
                />
              </div>

              {/* Optional Screenshot Attachment */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-zinc-300">Optional screenshot or document (PNG/JPG/WEBP/PDF/TXT)</span>
                  {attachment && (
                    <button
                      type="button"
                      onClick={() => setAttachment(null)}
                      className="text-rose-300 hover:text-rose-200 cursor-pointer"
                    >
                      Remove
                    </button>
                  )}
                </div>
                {attachment ? (
                  <div className="p-3 rounded-lg bg-[#09090D] border border-white/[0.1] flex items-center gap-3">
                    {attachment.previewUrl ? (
                      <img
                        src={attachment.previewUrl}
                        alt={attachment.fileName}
                        className="h-12 w-12 rounded object-cover border border-white/[0.1]"
                      />
                    ) : (
                      <FileText className="h-8 w-8 text-[#9D91FF] shrink-0" />
                    )}
                    <div className="min-w-0 flex-1 text-xs">
                      <div className="text-zinc-100 truncate">{attachment.fileName}</div>
                      <div className="text-zinc-500 font-mono-tabular">
                        {(attachment.byteSize / 1024).toFixed(1)} KB · {attachment.mimeType}
                      </div>
                    </div>
                  </div>
                ) : (
                  <label className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg bg-[#09090D] border border-dashed border-white/[0.14] hover:border-[#7C6CF6]/60 text-xs text-zinc-400 hover:text-zinc-200 transition-colors cursor-pointer">
                    <Paperclip className="h-3.5 w-3.5" />
                    <span>Attach screenshot or text file (max 4 MB)</span>
                    <input
                      type="file"
                      accept=".png,.jpg,.jpeg,.webp,.pdf,.txt,image/png,image/jpeg,image/webp,application/pdf,text/plain"
                      onChange={(e) => void handleFileChange(e, setAttachment, setAnalyzerError)}
                      className="hidden"
                    />
                  </label>
                )}
              </div>

              {!isAuthenticated && (
                <div className="rounded-lg bg-[#161822] border border-white/[0.08] p-4 space-y-2">
                  <div className="text-xs font-medium text-white">Sign in required for live AI Guardian</div>
                  <p className="text-xs text-zinc-400">
                    Sign in with Google to analyze messages with Gemini AI and store assessments in your isolated workspace.
                  </p>
                  <button
                    type="button"
                    onClick={onSignIn}
                    className="px-3.5 py-2 rounded-lg bg-[#7C6CF6] hover:bg-[#6D5CE7] text-xs font-medium text-white cursor-pointer"
                  >
                    Sign in with Google
                  </button>
                </div>
              )}

              {analyzerError && (
                <div role="alert" className="rounded-lg bg-rose-500/10 border border-rose-500/30 p-3 text-xs text-rose-200">
                  {analyzerError}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || !isAuthenticated}
                className="w-full py-2.5 px-4 rounded-lg bg-[#7C6CF6] hover:bg-[#6D5CE7] disabled:opacity-45 disabled:cursor-not-allowed text-white text-sm font-medium transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <Sparkles className="h-4 w-4" />
                <span>
                  {submitting
                    ? 'Evaluating risk indicators...'
                    : analysisMode === 'trust'
                      ? 'Run Trust Analyzer'
                      : 'Analyze with AI Guardian'}
                </span>
              </button>
            </form>

            {/* 7-Part Structured Assessment & History */}
            <div className="lg:col-span-7 space-y-6">
              {selectedAnalysis ? (
                <div className="rounded-xl bg-[#111218] border border-white/[0.08] p-6 space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-white/[0.06]">
                    <div className="space-y-1">
                      <div className="text-xs text-zinc-400">
                        <span className={`font-medium ${riskTone(selectedAnalysis.riskClassification)}`}>
                          {selectedAnalysis.riskClassification}
                        </span>
                        <span className="mx-1.5 text-zinc-600">·</span>
                        <span>{selectedAnalysis.category}</span>
                        <span className="mx-1.5 text-zinc-600">·</span>
                        <span>{selectedAnalysis.analysisMode === 'trust' ? 'Trust Analyzer' : 'Safety Scan'}</span>
                      </div>
                      <h2 className="font-display text-xl font-semibold text-white">
                        {selectedAnalysis.inputSummary}
                      </h2>
                    </div>

                    <div className="flex items-center gap-2">
                      {isAuthenticated && (
                        <>
                          <button
                            type="button"
                            disabled={savingVault}
                            onClick={() => void handleSaveToVaultFromAnalysis(selectedAnalysis)}
                            className="px-3 py-1.5 rounded-md bg-white/[0.08] hover:bg-white/[0.14] text-xs text-zinc-100 transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                          >
                            <FolderLock className="h-3.5 w-3.5" />
                            <span>Save to Vault</span>
                          </button>
                          <button
                            type="button"
                            disabled={deletingGuardianId === selectedAnalysis.id}
                            onClick={() => void handleDeleteGuardianClick(selectedAnalysis.id)}
                            aria-label="Delete assessment"
                            className="p-2 text-zinc-500 hover:text-rose-300 disabled:opacity-45 transition-colors cursor-pointer"
                          >
                            {deletingGuardianId === selectedAnalysis.id ? (
                              <span className="text-[11px] text-zinc-400">Deleting...</span>
                            ) : (
                              <Trash2 className="h-4 w-4" />
                            )}
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* 7 Required Assessment Parts */}
                  <div className="space-y-4 text-xs leading-relaxed">
                    <div>
                      <div className="text-zinc-500 mb-1">1. Overall assessment</div>
                      <p className="text-zinc-100 text-sm">{selectedAnalysis.overallAssessment}</p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-white/[0.06]">
                      <div className="space-y-2.5">
                        <div className="text-zinc-500">2. Risk classification</div>
                        <div className={`text-sm font-medium flex items-center gap-1.5 ${riskTone(selectedAnalysis.riskClassification)}`}>
                          {selectedAnalysis.riskClassification === 'Safe' ||
                          selectedAnalysis.riskClassification === 'Low Risk' ? (
                            <ShieldCheck className="h-4 w-4" />
                          ) : (
                            <AlertTriangle className="h-4 w-4" />
                          )}
                          <span>{selectedAnalysis.riskClassification}</span>
                        </div>
                        {/* 5-Stage Risk Calibration Strip */}
                        <div className="space-y-1">
                          <div className="grid grid-cols-5 gap-1">
                            {RISK_TIERS.map((tier, idx) => {
                              const activeIdx = RISK_TIERS.indexOf(selectedAnalysis.riskClassification);
                              const active = idx <= activeIdx;
                              const barColor =
                                activeIdx >= 3
                                  ? 'bg-rose-400'
                                  : activeIdx === 2
                                    ? 'bg-amber-400'
                                    : 'bg-emerald-400';
                              return (
                                <div
                                  key={tier}
                                  title={tier}
                                  className={`h-1.5 rounded-full transition-colors ${
                                    active ? barColor : 'bg-white/[0.08]'
                                  }`}
                                />
                              );
                            })}
                          </div>
                          <div className="flex justify-between text-[10px] text-zinc-500">
                            <span>Safe</span>
                            <span>Critical</span>
                          </div>
                        </div>
                      </div>

                      <div>
                        <div className="text-zinc-500 mb-1.5">3. Identified warning signs</div>
                        {selectedAnalysis.warningSigns.length === 0 ? (
                          <p className="text-zinc-400">No suspicious warning signs detected.</p>
                        ) : (
                          <ul className="space-y-1 text-zinc-200 list-disc list-inside">
                            {selectedAnalysis.warningSigns.map((w, i) => (
                              <li key={i}>{w}</li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </div>

                    <div className="pt-2 border-t border-white/[0.06]">
                      <div className="text-zinc-500 mb-1.5">4. Supporting evidence from submission</div>
                      {selectedAnalysis.supportingEvidence.length === 0 ? (
                        <p className="text-zinc-400">No specific red-flag phrases quoted.</p>
                      ) : (
                        <ul className="space-y-1 text-zinc-300 list-disc list-inside">
                          {selectedAnalysis.supportingEvidence.map((ev, i) => (
                            <li key={i}>{ev}</li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div className="pt-2 border-t border-white/[0.06]">
                      <div className="text-zinc-500 mb-1">5. Why it may be suspicious or safe</div>
                      <p className="text-zinc-300">{selectedAnalysis.reasoning}</p>
                    </div>

                    <div className="pt-2 border-t border-white/[0.06]">
                      <div className="text-zinc-500 mb-1">6. Confidence & limitations</div>
                      <p className="text-zinc-400">{selectedAnalysis.confidenceAndLimitations}</p>
                    </div>

                    <div className="pt-2 border-t border-white/[0.06]">
                      <div className="text-zinc-500 mb-1.5">7. Recommended next steps</div>
                      <ul className="space-y-1.5 text-[#C4BDFF] list-decimal list-inside">
                        {selectedAnalysis.recommendedNextSteps.map((step, i) => (
                          <li key={i}>{step}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl bg-[#111218] border border-white/[0.08] p-12 text-center space-y-2">
                  <ShieldAlert className="h-8 w-8 text-zinc-500 mx-auto" />
                  <div className="text-sm font-medium text-white">No AI Guardian evaluations yet</div>
                  <p className="text-xs text-zinc-400 max-w-md mx-auto">
                    Submit a suspicious message, URL, or screenshot on the left to inspect its risk posture across 7 transparent evidence sections.
                  </p>
                </div>
              )}

              {/* Saved Assessments List */}
              {workspace.guardianAnalyses.length > 0 && (
                <div className="rounded-xl bg-[#111218] border border-white/[0.08] p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-display text-base font-semibold text-white">
                      Assessment History ({filteredHistory.length})
                    </h3>
                    <select
                      value={historyFilter}
                      onChange={(e) => setHistoryFilter(e.target.value as 'All' | GuardianCategory)}
                      className="rounded-md bg-[#09090D] border border-white/[0.1] px-2.5 py-1 text-xs text-zinc-200 focus:outline-none"
                    >
                      <option value="All">All Categories</option>
                      {GUARDIAN_CATEGORIES.map((c) => (
                        <option key={c.name} value={c.name}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {filteredHistory.length === 0 ? (
                    <div className="py-8 text-center space-y-2.5 border-t border-white/[0.06]">
                      <div className="text-xs text-zinc-400">
                        No Guardian assessments recorded in “{historyFilter}”.
                      </div>
                      <button
                        type="button"
                        onClick={() => setHistoryFilter('All')}
                        className="px-3 py-1.5 rounded-md bg-white/[0.08] hover:bg-white/[0.14] text-xs font-medium text-white cursor-pointer"
                      >
                        Reset category filter
                      </button>
                    </div>
                  ) : (
                    <div className="divide-y divide-white/[0.06]">
                      {filteredHistory.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setSelectedAnalysisId(item.id)}
                          className={`w-full py-3 px-2 text-left flex items-center justify-between gap-4 rounded transition-colors cursor-pointer ${
                            selectedAnalysis?.id === item.id ? 'bg-white/[0.06]' : 'hover:bg-white/[0.03]'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-xs text-zinc-400">
                              <span className={riskTone(item.riskClassification)}>
                                {item.riskClassification}
                              </span>
                              <span className="mx-1.5 text-zinc-600">·</span>
                              <span>{item.category}</span>
                            </div>
                            <div className="text-sm text-zinc-100 truncate mt-0.5">
                              {item.inputSummary}
                            </div>
                          </div>
                          <span className="font-mono-tabular text-xs text-zinc-500 whitespace-nowrap shrink-0">
                            {new Date(item.createdAt).toLocaleDateString()}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SMART EVIDENCE VAULT TAB */}
      {activeTab === 'vault' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleCreateVaultItem}
            className="lg:col-span-5 rounded-xl bg-[#111218] border border-white/[0.08] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-white">
                Add Evidence Record
              </h2>
              <span className="text-xs text-zinc-400">Private Vault</span>
            </div>

            <div>
              <label className="block text-xs text-zinc-300 mb-1.5">Incident title *</label>
              <input
                type="text"
                required
                maxLength={140}
                value={vaultTitle}
                onChange={(e) => setVaultTitle(e.target.value)}
                placeholder="e.g., Impersonation account screenshot"
                className="w-full rounded-lg bg-[#09090D] border border-white/[0.1] px-3.5 py-2 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-[#7C6CF6]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-zinc-300 mb-1.5">Category</label>
                <select
                  value={vaultCategory}
                  onChange={(e) => setVaultCategory(e.target.value)}
                  className="w-full rounded-lg bg-[#09090D] border border-white/[0.1] px-3 py-2 text-xs text-white focus:outline-none focus:border-[#7C6CF6]"
                >
                  {GUARDIAN_CATEGORIES.map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-zinc-300 mb-1.5">Incident date</label>
                <input
                  type="date"
                  value={vaultDate}
                  onChange={(e) => setVaultDate(e.target.value)}
                  className="w-full rounded-lg bg-[#09090D] border border-white/[0.1] px-3 py-2 text-xs text-white focus:outline-none focus:border-[#7C6CF6]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-zinc-300 mb-1.5">
                Description, handles, and timeline notes *
              </label>
              <textarea
                required
                rows={4}
                maxLength={4000}
                value={vaultDesc}
                onChange={(e) => setVaultDesc(e.target.value)}
                placeholder="Record exact usernames, dates, URLs, and what occurred..."
                className="w-full rounded-lg bg-[#09090D] border border-white/[0.1] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-[#7C6CF6]"
              />
            </div>

            <div>
              {vaultFile ? (
                <div className="p-3 rounded-lg bg-[#09090D] border border-white/[0.1] flex items-center justify-between gap-2 text-xs">
                  <span className="truncate text-zinc-200">{vaultFile.fileName}</span>
                  <button
                    type="button"
                    onClick={() => setVaultFile(null)}
                    className="text-rose-300 hover:text-rose-200 cursor-pointer shrink-0"
                  >
                    Remove
                  </button>
                </div>
              ) : (
                <label className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg bg-[#09090D] border border-dashed border-white/[0.14] hover:border-[#7C6CF6]/60 text-xs text-zinc-400 hover:text-zinc-200 cursor-pointer">
                  <Paperclip className="h-3.5 w-3.5" />
                  <span>Attach screenshot or PDF/TXT (max 4 MB)</span>
                  <input
                    type="file"
                    accept=".png,.jpg,.jpeg,.webp,.pdf,.txt"
                    onChange={(e) => void handleFileChange(e, setVaultFile, setVaultError)}
                    className="hidden"
                  />
                </label>
              )}
            </div>

            {!isAuthenticated && (
              <div className="rounded-lg bg-[#161822] border border-white/[0.08] p-4 space-y-2">
                <div className="text-xs font-medium text-white">Sign in required for Private Vault</div>
                <p className="text-xs text-zinc-400">
                  Sign in with Google to store incident records, private screenshots, and exportable evidence logs in your isolated workspace.
                </p>
                <button
                  type="button"
                  onClick={onSignIn}
                  className="px-3.5 py-2 rounded-lg bg-[#7C6CF6] hover:bg-[#6D5CE7] text-xs font-medium text-white cursor-pointer"
                >
                  Sign in with Google
                </button>
              </div>
            )}

            {vaultError && (
              <div role="alert" className="rounded-lg bg-rose-500/10 border border-rose-500/30 p-3 text-xs text-rose-200">
                {vaultError}
              </div>
            )}

            <button
              type="submit"
              disabled={savingVault || !isAuthenticated}
              className="w-full py-2.5 px-4 rounded-lg bg-[#7C6CF6] hover:bg-[#6D5CE7] disabled:opacity-45 disabled:cursor-not-allowed text-white text-sm font-medium transition-colors cursor-pointer"
            >
              {savingVault ? 'Saving to Vault...' : 'Save to Evidence Vault'}
            </button>
          </form>

          <div className="lg:col-span-7 rounded-xl bg-[#111218] border border-white/[0.08] p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-semibold text-white">
                  Chronological Evidence Vault ({filteredVault.length})
                </h2>
                <p className="text-xs text-zinc-400">
                  Private owner-scoped storage with exportable incident report
                </p>
              </div>
              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search className="h-3.5 w-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={vaultSearch}
                    onChange={(e) => setVaultSearch(e.target.value)}
                    placeholder="Search vault..."
                    className="pl-8 pr-3 py-1.5 rounded-lg bg-[#09090D] border border-white/[0.1] text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#7C6CF6] w-40"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleExportIncidentReport}
                  className="px-3 py-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-xs font-medium text-white flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Export Report</span>
                </button>
              </div>
            </div>

            {filteredVault.length === 0 ? (
              <div className="py-12 text-center space-y-2.5 text-sm text-zinc-400 border-t border-white/[0.06]">
                <div>No evidence records found in this view.</div>
                {vaultSearch.trim() && workspace.evidenceVault.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setVaultSearch('')}
                    className="px-3 py-1.5 rounded-md bg-white/[0.08] hover:bg-white/[0.14] text-xs font-medium text-white cursor-pointer"
                  >
                    Clear search
                  </button>
                )}
              </div>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {filteredVault.map((item) => (
                  <div key={item.id} className="py-4 first:pt-2 last:pb-0 space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-xs text-zinc-400">
                          <span>{item.category}</span>
                          <span className="mx-1.5 text-zinc-600">·</span>
                          <span className="font-mono-tabular">
                            {new Date(item.incidentDate).toLocaleDateString()}
                          </span>
                        </div>
                        <div className="text-sm font-medium text-white mt-0.5">{item.title}</div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {item.hasAttachment && isAuthenticated && (
                          <button
                            type="button"
                            disabled={downloadingVaultId === item.id}
                            onClick={() =>
                              void handleDownloadVaultAttachment(
                                item.id,
                                item.attachmentName || 'evidence-attachment',
                              )
                            }
                            className="px-2.5 py-1 rounded bg-white/[0.06] hover:bg-white/[0.12] disabled:opacity-50 text-xs text-zinc-200 flex items-center gap-1 cursor-pointer"
                          >
                            <Download className="h-3 w-3" />
                            <span>
                              {downloadingVaultId === item.id
                                ? 'Downloading...'
                                : item.attachmentName || 'Attachment'}
                            </span>
                          </button>
                        )}
                        {isAuthenticated && (
                          <button
                            type="button"
                            disabled={deletingVaultId === item.id}
                            onClick={() => void handleDeleteVaultClick(item.id)}
                            aria-label={`Delete ${item.title}`}
                            className="p-1.5 text-zinc-500 hover:text-rose-300 disabled:opacity-45 cursor-pointer"
                          >
                            {deletingVaultId === item.id ? (
                              <span className="text-[11px] text-zinc-400">Deleting...</span>
                            ) : (
                              <Trash2 className="h-3.5 w-3.5" />
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="text-xs text-zinc-300 leading-relaxed whitespace-pre-line">
                      {item.description}
                    </p>
                    <p className="text-[11px] text-zinc-500">Summary: {item.aiSummary}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
