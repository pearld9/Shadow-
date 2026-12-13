import { useState } from 'react';
import { Download, RefreshCw, ShieldCheck, Trash2 } from 'lucide-react';
import type { ShadowWorkspaceData, WorkspaceMode } from '../types/shadow.ts';

interface SettingsViewProps {
  workspace: ShadowWorkspaceData;
  isAuthenticated: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  onUpdateSettings: (updates: {
    workspaceMode?: WorkspaceMode;
    consentFootprintAnalysis?: boolean;
    consentWebSearch?: boolean;
    consentBiometricExposure?: boolean;
    retentionDays?: number;
  }) => Promise<void>;
  onResetDemo: () => Promise<void>;
  onDeletePersonalData: () => Promise<void>;
  onDeleteAccount: () => Promise<void>;
}

export function SettingsView({
  workspace,
  isAuthenticated,
  onSignIn,
  onSignOut,
  onUpdateSettings,
  onResetDemo,
  onDeletePersonalData,
  onDeleteAccount,
}: SettingsViewProps) {
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmDeleteAccount, setConfirmDeleteAccount] = useState(false);

  const handleExport = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      mode: workspace.mode,
      accountEmail: workspace.profile?.email ?? null,
      submissions: workspace.submissions,
      discoveries: workspace.discoveries,
      inferences: workspace.inferences,
      guardianAnalyses: workspace.guardianAnalyses,
      evidenceVault: workspace.evidenceVault,
      contentScans: workspace.contentScans,
      privacyChecklist: workspace.privacyChecklist,
      observerReports: workspace.observerReports,
      events: workspace.events,
      constellation: workspace.constellation,
      scoreHistory: workspace.scoreHistory,
      scorecard: workspace.scorecard,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `shadow-intelligence-export-${workspace.mode}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const runAction = async (fn: () => Promise<void>, message: string) => {
    setBusy(true);
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      await fn();
      setStatusMessage(message);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to complete action.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-8">
      <section className="pb-6 border-b border-white/[0.08] space-y-1.5">
        <div className="text-xs text-zinc-400">Account & Privacy-by-Design Controls</div>
        <h1 className="font-display text-2xl sm:text-3xl font-semibold text-white">
          Settings, Consent & Retention
        </h1>
        <p className="text-sm text-zinc-400 max-w-2xl">
          Control how SHADOW isolates Demo Data from Personal Vault records, manage explicit AI & grounding consents, and delete or export your data at any time.
        </p>
      </section>

      {statusMessage && (
        <div className="rounded-lg bg-[#7C6CF6]/15 border border-[#7C6CF6]/35 px-4 py-3 text-xs text-zinc-100">
          {statusMessage}
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="rounded-lg bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-xs text-rose-200"
        >
          {errorMessage}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-6">
          {/* Authentication */}
          <div className="rounded-xl bg-[#111218] border border-white/[0.08] p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <h2 className="font-display text-base font-semibold text-white">
                  Authentication & Data Ownership
                </h2>
                <p className="text-xs text-zinc-400">
                  {isAuthenticated
                    ? `Signed in as ${workspace.profile?.email}. Your PostgreSQL records are scoped strictly to your authenticated UID.`
                    : 'You are viewing the unauthenticated Demo Preview. Sign in with Google to persist Personal Vault analyses.'}
                </p>
              </div>
              {isAuthenticated ? (
                <button
                  type="button"
                  onClick={onSignOut}
                  className="px-4 py-2 rounded-lg border border-white/[0.12] hover:bg-white/[0.06] text-xs font-medium text-white transition-colors whitespace-nowrap cursor-pointer shrink-0"
                >
                  Sign out
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onSignIn}
                  className="px-4 py-2 rounded-lg bg-[#7C6CF6] hover:bg-[#6D5CE7] text-xs font-medium text-white transition-colors whitespace-nowrap cursor-pointer shrink-0"
                >
                  Sign in with Google
                </button>
              )}
            </div>

            {isAuthenticated && workspace.profile && (
              <div className="pt-3 border-t border-white/[0.06] grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <div className="text-zinc-500">Account Holder</div>
                  <div className="text-zinc-200 font-medium truncate mt-0.5">
                    {workspace.profile.displayName || workspace.profile.email}
                  </div>
                </div>
                <div>
                  <div className="text-zinc-500">Verified UID Scope</div>
                  <div className="font-mono-tabular text-zinc-300 mt-0.5">
                    ···{workspace.profile.uid.slice(-10)}
                  </div>
                </div>
                <div>
                  <div className="text-zinc-500">Profile Provisioned</div>
                  <div className="font-mono-tabular text-zinc-300 mt-0.5">
                    {new Date(workspace.profile.createdAt).toLocaleDateString()}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Workspace Mode, Consent & Retention */}
          <div className="rounded-xl bg-[#111218] border border-white/[0.08] p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base font-semibold text-white">
                Workspace Mode & Processing Controls
              </h2>
              {!isAuthenticated && (
                <button
                  type="button"
                  onClick={onSignIn}
                  className="text-xs text-[#9D91FF] hover:text-white cursor-pointer"
                >
                  Sign in to unlock controls
                </button>
              )}
            </div>

            {!isAuthenticated && (
              <div className="rounded-lg bg-[#161822] border border-white/[0.08] p-3.5 text-xs text-zinc-400 leading-relaxed">
                Consent switches, workspace isolation mode, and retention duration are persisted per-account in PostgreSQL. Sign in with Google to customize your Personal Vault settings.
              </div>
            )}

            {isAuthenticated && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/[0.06]">
                <div className="space-y-1">
                  <div className="text-sm font-medium text-zinc-100">Active Workspace Dataset</div>
                  <p className="text-xs text-zinc-400">
                    Switch between fictional Demo Data and your isolated Personal Vault.
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#09090D] border border-white/[0.08] shrink-0">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      runAction(
                        () => onUpdateSettings({ workspaceMode: 'demo' }),
                        'Switched to Demo Data workspace.',
                      )
                    }
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      workspace.mode === 'demo'
                        ? 'bg-[#7C6CF6] text-white'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    Demo Data
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      runAction(
                        () => onUpdateSettings({ workspaceMode: 'personal' }),
                        'Switched to Personal Vault.',
                      )
                    }
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      workspace.mode === 'personal'
                        ? 'bg-[#7C6CF6] text-white'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    Personal Vault
                  </button>
                </div>
              </div>
            )}

            <div className="flex items-start justify-between gap-4 pb-4 border-b border-white/[0.06]">
              <div className="space-y-1">
                <div className="text-sm font-medium text-zinc-100">
                  Explicit AI Footprint Processing Consent
                </div>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Required before submitted bio text or handles are evaluated server-side.
                </p>
              </div>
              <button
                type="button"
                disabled={!isAuthenticated || busy}
                onClick={() =>
                  runAction(
                    () =>
                      onUpdateSettings({
                        consentFootprintAnalysis: !(workspace.profile?.consentFootprintAnalysis ?? false),
                      }),
                    'Updated AI processing consent preference.',
                  )
                }
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer disabled:opacity-45 ${
                  workspace.profile?.consentFootprintAnalysis
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                    : 'bg-white/[0.08] text-zinc-200 hover:bg-white/[0.14]'
                }`}
              >
                {workspace.profile?.consentFootprintAnalysis ? 'Consent Active' : 'Enable Consent'}
              </button>
            </div>

            <div className="flex items-start justify-between gap-4 pb-4 border-b border-white/[0.06]">
              <div className="space-y-1">
                <div className="text-sm font-medium text-zinc-100">
                  Public Web Search Grounding Consent
                </div>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Allows Gemini Google Search grounding to verify indexed public web sources for your identifiers.
                </p>
              </div>
              <button
                type="button"
                disabled={!isAuthenticated || busy}
                onClick={() =>
                  runAction(
                    () =>
                      onUpdateSettings({
                        consentWebSearch: !(workspace.profile?.consentWebSearch ?? false),
                      }),
                    'Updated Public Web Grounding consent.',
                  )
                }
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer disabled:opacity-45 ${
                  workspace.profile?.consentWebSearch
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                    : 'bg-white/[0.08] text-zinc-200 hover:bg-white/[0.14]'
                }`}
              >
                {workspace.profile?.consentWebSearch ? 'Consent Active' : 'Enable Consent'}
              </button>
            </div>

            <div className="flex items-start justify-between gap-4 pb-4 border-b border-white/[0.06]">
              <div className="space-y-1">
                <div className="text-sm font-medium text-zinc-100">
                  Portrait & Image Exposure Reference Consent
                </div>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Required before Content Protection evaluates uploaded reference portraits for visible PII cues.
                </p>
              </div>
              <button
                type="button"
                disabled={!isAuthenticated || busy}
                onClick={() =>
                  runAction(
                    () =>
                      onUpdateSettings({
                        consentBiometricExposure: !(workspace.profile?.consentBiometricExposure ?? false),
                      }),
                    'Updated Portrait Hygiene consent.',
                  )
                }
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer disabled:opacity-45 ${
                  workspace.profile?.consentBiometricExposure
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                    : 'bg-white/[0.08] text-zinc-200 hover:bg-white/[0.14]'
                }`}
              >
                {workspace.profile?.consentBiometricExposure ? 'Consent Active' : 'Enable Consent'}
              </button>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/[0.06]">
              <div className="space-y-1">
                <div className="text-sm font-medium text-zinc-100">Retention Window</div>
                <p className="text-xs text-zinc-400">
                  Preferred retention duration for personal footprint submissions and timeline logs.
                </p>
              </div>
              <select
                disabled={!isAuthenticated || busy}
                value={workspace.profile?.retentionDays ?? 90}
                onChange={(e) =>
                  runAction(
                    () => onUpdateSettings({ retentionDays: Number(e.target.value) }),
                    'Updated data retention window.',
                  )
                }
                className="rounded-lg bg-[#09090D] border border-white/[0.1] px-3 py-2 text-xs text-white focus:outline-none focus:border-[#7C6CF6] disabled:opacity-45"
              >
                <option value={30}>30 days</option>
                <option value={90}>90 days</option>
                <option value={180}>180 days</option>
                <option value={365}>365 days</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={handleExport}
                className="px-3.5 py-2 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-xs font-medium text-zinc-100 transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export Full Snapshot (JSON)</span>
              </button>

              {isAuthenticated && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => runAction(onResetDemo, 'Demo dataset restored to clean baseline.')}
                  className="px-3.5 py-2 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-xs font-medium text-zinc-100 transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Reset Demo Data</span>
                </button>
              )}
            </div>
          </div>

          {/* Deletion Controls */}
          {isAuthenticated && (
            <div className="rounded-xl bg-[#111218] border border-rose-500/25 p-6 space-y-5">
              <div className="space-y-2">
                <h2 className="font-display text-base font-semibold text-white">
                  Data & Account Deletion Controls
                </h2>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Permanently remove your Personal Vault analyses, uploaded files, and checklist state, or delete your entire SHADOW PostgreSQL profile and sign out.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {!confirmDelete ? (
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmDelete(true);
                      setConfirmDeleteAccount(false);
                    }}
                    className="px-3.5 py-2 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-xs font-medium text-rose-200 transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Delete Personal Vault Data</span>
                  </button>
                ) : (
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        runAction(async () => {
                          await onDeletePersonalData();
                          setConfirmDelete(false);
                        }, 'All personal intelligence records have been permanently deleted.')
                      }
                      className="px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-medium text-white transition-colors cursor-pointer"
                    >
                      Confirm Delete Personal Data
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="px-3 py-2 text-xs text-zinc-400 hover:text-white cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                )}

                {!confirmDeleteAccount ? (
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmDeleteAccount(true);
                      setConfirmDelete(false);
                    }}
                    className="px-3.5 py-2 rounded-lg border border-rose-500/30 hover:bg-rose-500/10 text-xs font-medium text-rose-300 transition-colors cursor-pointer"
                  >
                    Delete Account Profile
                  </button>
                ) : (
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        runAction(async () => {
                          await onDeleteAccount();
                          setConfirmDeleteAccount(false);
                        }, 'Your SHADOW profile and stored records have been deleted.')
                      }
                      className="px-3.5 py-2 rounded-lg bg-rose-700 hover:bg-rose-600 text-xs font-medium text-white transition-colors cursor-pointer"
                    >
                      Confirm Account Deletion
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteAccount(false)}
                      className="px-3 py-2 text-xs text-zinc-400 hover:text-white cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Privacy Transparency Ledger */}
        <div className="lg:col-span-5 rounded-xl bg-[#111218] border border-white/[0.08] p-6 space-y-4 h-fit">
          <div className="flex items-center gap-2 text-white">
            <ShieldCheck className="h-4 w-4 text-[#9D91FF]" />
            <h2 className="font-display text-base font-semibold">What SHADOW Processes & Why</h2>
          </div>

          <div className="divide-y divide-white/[0.06] text-xs leading-relaxed">
            <div className="py-3 space-y-1">
              <div className="text-zinc-200 font-medium">Authentication Identity</div>
              <p className="text-zinc-400">
                Your verified Google UID and email isolate your PostgreSQL rows so no other user can read or modify your records or private uploads.
              </p>
            </div>
            <div className="py-3 space-y-1">
              <div className="text-zinc-200 font-medium">Opt-In Web Grounding & Multimodal Files</div>
              <p className="text-zinc-400">
                Public search grounding and file inspection run only when explicitly requested by you. Uploaded screenshots and documents are served strictly through authenticated owner checks.
              </p>
            </div>
            <div className="py-3 space-y-1">
              <div className="text-zinc-200 font-medium">Strict Demo Isolation</div>
              <p className="text-zinc-400">
                Fictional demonstration data is tagged separately (`is_demo = true`) from personal submissions (`is_demo = false`).
              </p>
            </div>
            <div className="py-3 space-y-1">
              <div className="text-zinc-200 font-medium">Zero Password Collection</div>
              <p className="text-zinc-400">
                SHADOW never asks for, logs, or stores third-party account passwords.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
