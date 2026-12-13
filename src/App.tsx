import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  auth,
  authFetch,
  logOut,
  mapFirebaseAuthError,
  signInWithGoogle,
} from './lib/firebase.ts';
import {
  computeGuardianScore,
  createDefaultPrivacyChecklist,
  createDemoConstellation,
  createDemoContentScans,
  createDemoDiscoveries,
  createDemoEvents,
  createDemoEvidenceVault,
  createDemoGuardianAnalyses,
  createDemoInferences,
  createDemoObserverReport,
  createDemoScoreHistory,
  createDemoSubmissions,
} from './lib/demoData.ts';
import type { UploadedFilePayload } from './lib/fileUpload.ts';
import type {
  BreachCheckResult,
  ConstellationCategory,
  GuardianCategory,
  NavSection,
  ShadowWorkspaceData,
  WorkspaceMode,
} from './types/shadow.ts';
import { SidebarLayout } from './components/SidebarLayout.tsx';
import { OverviewView } from './components/OverviewView.tsx';
import { DigitalIdentityView } from './components/DigitalIdentityView.tsx';
import { AiGuardianView } from './components/AiGuardianView.tsx';
import { ContentProtectionView } from './components/ContentProtectionView.tsx';
import { PrivacyCenterView } from './components/PrivacyCenterView.tsx';
import { ExposureTimelineView } from './components/ExposureTimelineView.tsx';
import { PrivacyConstellationView } from './components/PrivacyConstellationView.tsx';
import { SettingsView } from './components/SettingsView.tsx';

function buildGuestDemoWorkspace(mode: WorkspaceMode): ShadowWorkspaceData {
  if (mode === 'personal') {
    const checklist = createDefaultPrivacyChecklist(false).map((c, idx) => ({
      ...c,
      id: idx + 1,
      updatedAt: new Date().toISOString(),
    }));
    const scorecard = computeGuardianScore({
      mode: 'personal',
      inferences: [],
      events: [],
      constellation: [],
      guardianAnalyses: [],
      contentScans: [],
      checklist,
      hasConsent: false,
    });
    return {
      mode: 'personal',
      isDemoData: false,
      profile: null,
      submissions: [],
      discoveries: [],
      inferences: [],
      events: [],
      constellation: [],
      guardianAnalyses: [],
      evidenceVault: [],
      contentScans: [],
      privacyChecklist: checklist,
      observerReports: [],
      scoreHistory: [],
      scorecard,
      hibpConfigured: false,
    };
  }

  const nowIso = new Date().toISOString();
  const submissions = createDemoSubmissions().map((s, idx) => ({
    ...s,
    id: idx + 1,
    createdAt: nowIso,
  }));
  const discoveries = createDemoDiscoveries().map((d, idx) => ({
    ...d,
    id: idx + 1,
    submissionId: idx === 0 ? 1 : 2,
  }));
  const inferences = createDemoInferences().map((inf, idx) => ({
    ...inf,
    id: idx + 1,
    submissionId: 1,
    createdAt: nowIso,
  }));
  const events = createDemoEvents().map((evt, idx) => ({
    ...evt,
    id: idx + 1,
  }));
  const constellation = createDemoConstellation().map((node, idx) => ({
    ...node,
    id: idx + 1,
  }));
  const guardianAnalyses = createDemoGuardianAnalyses().map((g, idx) => ({
    ...g,
    id: idx + 1,
    createdAt: nowIso,
  }));
  const evidenceVault = createDemoEvidenceVault().map((v, idx) => ({
    ...v,
    id: idx + 1,
    hasAttachment: false,
    createdAt: nowIso,
  }));
  const contentScans = createDemoContentScans().map((c, idx) => ({
    ...c,
    id: idx + 1,
    hasFile: false,
    createdAt: nowIso,
  }));
  const privacyChecklist = createDefaultPrivacyChecklist(true).map((c, idx) => ({
    ...c,
    id: idx + 1,
    updatedAt: nowIso,
  }));
  const observerReports = [{ ...createDemoObserverReport(), id: 1, createdAt: nowIso }];
  const scoreHistory = createDemoScoreHistory().map((h, idx) => ({ ...h, id: idx + 1 }));

  const scorecard = computeGuardianScore({
    mode: 'demo',
    inferences,
    events,
    constellation,
    guardianAnalyses,
    contentScans,
    checklist: privacyChecklist,
    hasConsent: false,
  });

  return {
    mode: 'demo',
    isDemoData: true,
    profile: null,
    submissions,
    discoveries,
    inferences,
    events,
    constellation,
    guardianAnalyses,
    evidenceVault,
    contentScans,
    privacyChecklist,
    observerReports,
    scoreHistory,
    scorecard,
    hibpConfigured: false,
  };
}

async function parseErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const data = (await res.json()) as { error?: string };
    return data.error || fallback;
  } catch {
    return fallback;
  }
}

export default function App() {
  const prefersReducedMotion = useReducedMotion();
  const [activeSection, setActiveSection] = useState<NavSection>('overview');
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);

  const [workspace, setWorkspace] = useState<ShadowWorkspaceData>(() =>
    buildGuestDemoWorkspace('demo'),
  );
  const [hasLoadedServerOnce, setHasLoadedServerOnce] = useState(false);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);

  const fetchServerWorkspace = useCallback(async () => {
    setLoadingWorkspace(true);
    setBannerError(null);
    try {
      const res = await authFetch('/api/shadow/workspace');
      if (!res.ok) {
        throw new Error(await parseErrorMessage(res, 'Failed to load workspace.'));
      }
      const data = (await res.json()) as ShadowWorkspaceData;
      setWorkspace(data);
      setHasLoadedServerOnce(true);
    } catch (err: unknown) {
      setBannerError(err instanceof Error ? err.message : 'Unable to sync with SHADOW server.');
    } finally {
      setLoadingWorkspace(false);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (user) {
        void fetchServerWorkspace();
      } else {
        setHasLoadedServerOnce(false);
        setWorkspace(buildGuestDemoWorkspace('demo'));
      }
    });
    return () => unsub();
  }, [fetchServerWorkspace]);

  const handleSignIn = async () => {
    setAuthLoading(true);
    setBannerError(null);
    try {
      await signInWithGoogle();
    } catch (err: unknown) {
      setBannerError(mapFirebaseAuthError(err));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    setAuthLoading(true);
    setBannerError(null);
    try {
      await logOut();
      setHasLoadedServerOnce(false);
      setWorkspace(buildGuestDemoWorkspace('demo'));
    } catch (err: unknown) {
      setBannerError(mapFirebaseAuthError(err));
    } finally {
      setAuthLoading(false);
    }
  };

  const recomputeGuestWorkspace = (next: ShadowWorkspaceData): ShadowWorkspaceData => ({
    ...next,
    scorecard: computeGuardianScore({
      mode: next.mode,
      inferences: next.inferences,
      events: next.events,
      constellation: next.constellation,
      guardianAnalyses: next.guardianAnalyses,
      contentScans: next.contentScans,
      checklist: next.privacyChecklist,
      hasConsent: next.profile?.consentFootprintAnalysis ?? false,
    }),
  });

  const handleSwitchMode = async (nextMode: WorkspaceMode) => {
    setBannerError(null);
    if (!firebaseUser) {
      setWorkspace(buildGuestDemoWorkspace(nextMode));
      return;
    }
    try {
      const res = await authFetch('/api/shadow/settings', {
        method: 'PATCH',
        body: JSON.stringify({ workspaceMode: nextMode }),
      });
      if (!res.ok) {
        throw new Error(await parseErrorMessage(res, 'Failed to switch workspace mode.'));
      }
      await fetchServerWorkspace();
    } catch (err: unknown) {
      setBannerError(err instanceof Error ? err.message : 'Failed to switch workspace mode.');
    }
  };

  const handleUpdateSettings = async (updates: {
    workspaceMode?: WorkspaceMode;
    consentFootprintAnalysis?: boolean;
    consentWebSearch?: boolean;
    consentBiometricExposure?: boolean;
    retentionDays?: number;
  }) => {
    if (!firebaseUser) return;
    setBannerError(null);
    const res = await authFetch('/api/shadow/settings', {
      method: 'PATCH',
      body: JSON.stringify(updates),
    });
    if (!res.ok) {
      const msg = await parseErrorMessage(res, 'Failed to update settings.');
      setBannerError(msg);
      throw new Error(msg);
    }
    await fetchServerWorkspace();
  };

  const handleAnalyzeFootprint = async (payload: {
    label: string;
    profileUrl: string;
    username: string;
    suppliedContext: string;
    enablePublicSearch: boolean;
  }) => {
    const res = await authFetch('/api/shadow/footprint/analyze', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      throw new Error(await parseErrorMessage(res, 'Footprint analysis failed.'));
    }
    const data = await res.json();
    if (data.workspace) {
      setWorkspace(data.workspace as ShadowWorkspaceData);
    } else {
      await fetchServerWorkspace();
    }
    return {
      summary: data.analysisSummary as string,
      limitationsNote: data.limitationsNote as string,
    };
  };

  const handleGenerateObserverReport = async (focusPrompt: string) => {
    const res = await authFetch('/api/shadow/observer/generate', {
      method: 'POST',
      body: JSON.stringify({ focusPrompt }),
    });
    if (!res.ok) {
      throw new Error(await parseErrorMessage(res, 'Observer Simulation failed.'));
    }
    const data = await res.json();
    if (data.workspace) {
      setWorkspace(data.workspace as ShadowWorkspaceData);
    } else {
      await fetchServerWorkspace();
    }
  };

  const handleAnalyzeGuardian = async (payload: {
    category: GuardianCategory;
    analysisMode: 'safety' | 'trust';
    submittedText: string;
    senderContext: string;
    attachment?: UploadedFilePayload | null;
  }) => {
    const res = await authFetch('/api/shadow/guardian/analyze', {
      method: 'POST',
      body: JSON.stringify({
        category: payload.category,
        analysisMode: payload.analysisMode,
        submittedText: payload.submittedText,
        senderContext: payload.senderContext,
        attachment: payload.attachment
          ? {
              fileName: payload.attachment.fileName,
              mimeType: payload.attachment.mimeType,
              base64Data: payload.attachment.base64Data,
            }
          : null,
      }),
    });
    if (!res.ok) {
      throw new Error(await parseErrorMessage(res, 'AI Guardian analysis failed.'));
    }
    const data = await res.json();
    if (data.workspace) {
      setWorkspace(data.workspace as ShadowWorkspaceData);
    } else {
      await fetchServerWorkspace();
    }
  };

  const handleDeleteGuardian = async (analysisId: number) => {
    if (!firebaseUser) return;
    const res = await authFetch(`/api/shadow/guardian/${analysisId}`, { method: 'DELETE' });
    if (!res.ok) {
      throw new Error(await parseErrorMessage(res, 'Failed to delete assessment.'));
    }
    await fetchServerWorkspace();
  };

  const handleSaveVaultItem = async (payload: {
    title: string;
    category: string;
    incidentDate: string;
    description: string;
    attachment?: UploadedFilePayload | null;
  }) => {
    const res = await authFetch('/api/shadow/vault', {
      method: 'POST',
      body: JSON.stringify({
        title: payload.title,
        category: payload.category,
        incidentDate: payload.incidentDate,
        description: payload.description,
        attachment: payload.attachment
          ? {
              fileName: payload.attachment.fileName,
              mimeType: payload.attachment.mimeType,
              base64Data: payload.attachment.base64Data,
            }
          : null,
      }),
    });
    if (!res.ok) {
      throw new Error(await parseErrorMessage(res, 'Failed to save Vault entry.'));
    }
    const data = await res.json();
    if (data.workspace) {
      setWorkspace(data.workspace as ShadowWorkspaceData);
    } else {
      await fetchServerWorkspace();
    }
  };

  const handleDeleteVaultItem = async (itemId: number) => {
    if (!firebaseUser) return;
    const res = await authFetch(`/api/shadow/vault/${itemId}`, { method: 'DELETE' });
    if (!res.ok) {
      throw new Error(await parseErrorMessage(res, 'Failed to delete Vault entry.'));
    }
    await fetchServerWorkspace();
  };

  const handleAnalyzeContent = async (payload: {
    title: string;
    inputType: 'text' | 'image' | 'screenshot' | 'document' | 'biometric_reference';
    textContent: string;
    file?: UploadedFilePayload | null;
    biometricConsentGranted: boolean;
  }) => {
    const res = await authFetch('/api/shadow/content/analyze', {
      method: 'POST',
      body: JSON.stringify({
        title: payload.title,
        inputType: payload.inputType,
        textContent: payload.textContent,
        biometricConsentGranted: payload.biometricConsentGranted,
        file: payload.file
          ? {
              fileName: payload.file.fileName,
              mimeType: payload.file.mimeType,
              base64Data: payload.file.base64Data,
            }
          : null,
      }),
    });
    if (!res.ok) {
      throw new Error(await parseErrorMessage(res, 'Content Protection scan failed.'));
    }
    const data = await res.json();
    if (data.workspace) {
      setWorkspace(data.workspace as ShadowWorkspaceData);
    } else {
      await fetchServerWorkspace();
    }
  };

  const handleDeleteContentScan = async (scanId: number) => {
    if (!firebaseUser) return;
    const res = await authFetch(`/api/shadow/content/${scanId}`, { method: 'DELETE' });
    if (!res.ok) {
      throw new Error(await parseErrorMessage(res, 'Failed to delete Content Protection scan.'));
    }
    await fetchServerWorkspace();
  };

  const handleToggleChecklist = async (itemKey: string, isCompleted: boolean) => {
    setBannerError(null);
    if (!firebaseUser) {
      setWorkspace((prev) =>
        recomputeGuestWorkspace({
          ...prev,
          privacyChecklist: prev.privacyChecklist.map((c) =>
            c.itemKey === itemKey ? { ...c, isCompleted } : c,
          ),
        }),
      );
      return;
    }
    const res = await authFetch(`/api/shadow/privacy/checklist/${encodeURIComponent(itemKey)}`, {
      method: 'PATCH',
      body: JSON.stringify({ isCompleted }),
    });
    if (!res.ok) {
      const msg = await parseErrorMessage(res, 'Failed to update privacy checklist.');
      setBannerError(msg);
      return;
    }
    await fetchServerWorkspace();
  };

  const handleCheckBreach = async (email: string): Promise<BreachCheckResult> => {
    const res = await authFetch('/api/shadow/privacy/breach-check', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
    if (!res.ok) {
      throw new Error(await parseErrorMessage(res, 'Breach check failed.'));
    }
    return (await res.json()) as BreachCheckResult;
  };

  const handleDeleteSubmission = async (submissionId: number) => {
    if (!firebaseUser) return;
    setBannerError(null);
    try {
      const res = await authFetch(`/api/shadow/footprint/${submissionId}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        throw new Error(await parseErrorMessage(res, 'Failed to delete footprint submission.'));
      }
      await fetchServerWorkspace();
    } catch (err: unknown) {
      setBannerError(err instanceof Error ? err.message : 'Failed to delete footprint submission.');
    }
  };

  const handleToggleInferenceStatus = async (inferenceId: number, status: 'open' | 'mitigated') => {
    setBannerError(null);
    if (!firebaseUser) {
      setWorkspace((prev) =>
        recomputeGuestWorkspace({
          ...prev,
          inferences: prev.inferences.map((inf) =>
            inf.id === inferenceId ? { ...inf, status } : inf,
          ),
        }),
      );
      return;
    }
    try {
      const res = await authFetch(`/api/shadow/inferences/${inferenceId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      if (!res.ok) {
        throw new Error(await parseErrorMessage(res, 'Failed to update inference status.'));
      }
      await fetchServerWorkspace();
    } catch (err: unknown) {
      setBannerError(err instanceof Error ? err.message : 'Failed to update inference status.');
    }
  };

  const handleUpdateAlertStatus = async (
    eventId: number,
    alertStatus: 'acknowledged' | 'resolved',
  ) => {
    setBannerError(null);
    if (!firebaseUser) {
      setWorkspace((prev) =>
        recomputeGuestWorkspace({
          ...prev,
          events: prev.events.map((evt) =>
            evt.id === eventId ? { ...evt, alertStatus } : evt,
          ),
        }),
      );
      return;
    }
    try {
      const res = await authFetch(`/api/shadow/events/${eventId}`, {
        method: 'PATCH',
        body: JSON.stringify({ alertStatus }),
      });
      if (!res.ok) {
        throw new Error(await parseErrorMessage(res, 'Failed to update alert status.'));
      }
      await fetchServerWorkspace();
    } catch (err: unknown) {
      setBannerError(err instanceof Error ? err.message : 'Failed to update alert status.');
    }
  };

  const handleAddConstellationNode = async (node: {
    name: string;
    category: ConstellationCategory;
    relationshipRole: string;
    sharedDataTypes: string;
    visibilitySetting: 'Public' | 'Friends-Only' | 'Private';
  }) => {
    setBannerError(null);
    const exposureLevel =
      node.visibilitySetting === 'Public'
        ? 'High'
        : node.visibilitySetting === 'Friends-Only'
          ? 'Moderate'
          : 'Low';

    if (!firebaseUser) {
      const nextId = Math.max(0, ...workspace.constellation.map((n) => n.id)) + 1;
      setWorkspace((prev) =>
        recomputeGuestWorkspace({
          ...prev,
          constellation: [
            {
              id: nextId,
              ...node,
              exposureLevel,
              reasoning: `Simulated ${node.visibilitySetting.toLowerCase()} boundary on ${node.sharedDataTypes}.`,
              sourceModule: 'user_curated',
              verificationType: 'user_supplied',
              confidence: 'Medium',
              sourceUrl: null,
              isDemo: prev.mode === 'demo',
            },
            ...prev.constellation,
          ],
        }),
      );
      return;
    }

    try {
      const res = await authFetch('/api/shadow/constellation', {
        method: 'POST',
        body: JSON.stringify(node),
      });
      if (!res.ok) {
        throw new Error(await parseErrorMessage(res, 'Failed to add relationship tie.'));
      }
      await fetchServerWorkspace();
    } catch (err: unknown) {
      setBannerError(err instanceof Error ? err.message : 'Failed to add relationship tie.');
    }
  };

  const handleUpdateConstellationVisibility = async (
    nodeId: number,
    visibilitySetting: 'Public' | 'Friends-Only' | 'Private',
  ) => {
    setBannerError(null);
    const exposureLevel =
      visibilitySetting === 'Public'
        ? 'High'
        : visibilitySetting === 'Friends-Only'
          ? 'Moderate'
          : 'Low';

    if (!firebaseUser) {
      setWorkspace((prev) =>
        recomputeGuestWorkspace({
          ...prev,
          constellation: prev.constellation.map((n) =>
            n.id === nodeId ? { ...n, visibilitySetting, exposureLevel } : n,
          ),
        }),
      );
      return;
    }

    try {
      const res = await authFetch(`/api/shadow/constellation/${nodeId}`, {
        method: 'PATCH',
        body: JSON.stringify({ visibilitySetting }),
      });
      if (!res.ok) {
        throw new Error(await parseErrorMessage(res, 'Failed to update visibility setting.'));
      }
      await fetchServerWorkspace();
    } catch (err: unknown) {
      setBannerError(err instanceof Error ? err.message : 'Failed to update visibility setting.');
    }
  };

  const handleDeleteConstellationNode = async (nodeId: number) => {
    if (!firebaseUser) return;
    setBannerError(null);
    try {
      const res = await authFetch(`/api/shadow/constellation/${nodeId}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        throw new Error(await parseErrorMessage(res, 'Failed to remove relationship tie.'));
      }
      await fetchServerWorkspace();
    } catch (err: unknown) {
      setBannerError(err instanceof Error ? err.message : 'Failed to remove relationship tie.');
    }
  };

  const handleResetDemo = async () => {
    if (!firebaseUser) return;
    const res = await authFetch('/api/shadow/demo/reset', { method: 'POST' });
    if (!res.ok) {
      throw new Error(await parseErrorMessage(res, 'Failed to reset demo data.'));
    }
    await fetchServerWorkspace();
  };

  const handleDeletePersonalData = async () => {
    if (!firebaseUser) return;
    const res = await authFetch('/api/shadow/personal-data', { method: 'DELETE' });
    if (!res.ok) {
      throw new Error(await parseErrorMessage(res, 'Failed to delete personal data.'));
    }
    await fetchServerWorkspace();
  };

  const handleDeleteAccount = async () => {
    if (!firebaseUser) return;
    const res = await authFetch('/api/shadow/account', { method: 'DELETE' });
    if (!res.ok) {
      throw new Error(await parseErrorMessage(res, 'Failed to delete account profile.'));
    }
    await logOut();
    setHasLoadedServerOnce(false);
    setWorkspace(buildGuestDemoWorkspace('demo'));
    setActiveSection('overview');
  };

  const unreadAlertsCount = workspace.events.filter(
    (e) => e.isAlert && e.alertStatus === 'unread',
  ).length;

  const showInitialSkeleton = Boolean(firebaseUser) && !hasLoadedServerOnce && loadingWorkspace;

  return (
    <SidebarLayout
      activeSection={activeSection}
      onSelectSection={setActiveSection}
      mode={workspace.mode}
      onSwitchMode={handleSwitchMode}
      isAuthenticated={Boolean(firebaseUser)}
      profile={workspace.profile}
      onSignIn={handleSignIn}
      onSignOut={handleSignOut}
      authLoading={authLoading || !authReady}
      syncing={loadingWorkspace && hasLoadedServerOnce}
      unreadAlertsCount={unreadAlertsCount}
    >
      {bannerError && (
        <div
          role="alert"
          className="mb-6 rounded-lg bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-xs text-rose-200 flex items-center justify-between gap-4"
        >
          <span>{bannerError}</span>
          <button
            type="button"
            onClick={() => setBannerError(null)}
            className="text-rose-300 hover:text-white cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {showInitialSkeleton ? (
        <div className="space-y-6 animate-pulse">
          <div className="h-24 rounded-xl bg-[#101117] border border-white/[0.07]" />
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 h-80 rounded-xl bg-[#101117] border border-white/[0.07]" />
            <div className="lg:col-span-7 h-80 rounded-xl bg-[#101117] border border-white/[0.07]" />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="h-36 rounded-xl bg-[#101117] border border-white/[0.07]" />
            <div className="h-36 rounded-xl bg-[#101117] border border-white/[0.07]" />
            <div className="h-36 rounded-xl bg-[#101117] border border-white/[0.07]" />
          </div>
        </div>
      ) : (
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={activeSection}
            initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          >
            {activeSection === 'overview' && (
              <OverviewView
                workspace={workspace}
                isAuthenticated={Boolean(firebaseUser)}
                onSignIn={handleSignIn}
                onNavigate={setActiveSection}
                onResolveAlert={(id) => handleUpdateAlertStatus(id, 'resolved')}
              />
            )}

            {activeSection === 'digital-identity' && (
              <DigitalIdentityView
                workspace={workspace}
                isAuthenticated={Boolean(firebaseUser)}
                onSignIn={handleSignIn}
                onGrantConsent={() => handleUpdateSettings({ consentFootprintAnalysis: true })}
                onToggleWebSearchConsent={(enabled) =>
                  handleUpdateSettings({ consentWebSearch: enabled })
                }
                onAnalyzeFootprint={handleAnalyzeFootprint}
                onGenerateObserverReport={handleGenerateObserverReport}
                onToggleInferenceStatus={handleToggleInferenceStatus}
                onDeleteSubmission={handleDeleteSubmission}
                onNavigate={setActiveSection}
              />
            )}

            {activeSection === 'ai-guardian' && (
              <AiGuardianView
                workspace={workspace}
                isAuthenticated={Boolean(firebaseUser)}
                onSignIn={handleSignIn}
                onAnalyzeGuardian={handleAnalyzeGuardian}
                onDeleteGuardian={handleDeleteGuardian}
                onSaveVaultItem={handleSaveVaultItem}
                onDeleteVaultItem={handleDeleteVaultItem}
              />
            )}

            {activeSection === 'content-protection' && (
              <ContentProtectionView
                workspace={workspace}
                isAuthenticated={Boolean(firebaseUser)}
                onSignIn={handleSignIn}
                onToggleBiometricConsent={(enabled) =>
                  handleUpdateSettings({ consentBiometricExposure: enabled })
                }
                onAnalyzeContent={handleAnalyzeContent}
                onDeleteScan={handleDeleteContentScan}
              />
            )}

            {activeSection === 'privacy-center' && (
              <PrivacyCenterView
                workspace={workspace}
                isAuthenticated={Boolean(firebaseUser)}
                onSignIn={handleSignIn}
                onNavigate={setActiveSection}
                onToggleChecklist={handleToggleChecklist}
                onCheckBreach={handleCheckBreach}
                onUpdateSettings={handleUpdateSettings}
              />
            )}

            {activeSection === 'exposure-timeline' && (
              <ExposureTimelineView
                workspace={workspace}
                onUpdateAlertStatus={handleUpdateAlertStatus}
              />
            )}

            {activeSection === 'privacy-constellation' && (
              <PrivacyConstellationView
                workspace={workspace}
                isAuthenticated={Boolean(firebaseUser)}
                onSignIn={handleSignIn}
                onAddNode={handleAddConstellationNode}
                onUpdateVisibility={handleUpdateConstellationVisibility}
                onDeleteNode={handleDeleteConstellationNode}
                onNavigate={setActiveSection}
              />
            )}

            {activeSection === 'settings' && (
              <SettingsView
                workspace={workspace}
                isAuthenticated={Boolean(firebaseUser)}
                onSignIn={handleSignIn}
                onSignOut={handleSignOut}
                onUpdateSettings={handleUpdateSettings}
                onResetDemo={handleResetDemo}
                onDeletePersonalData={handleDeletePersonalData}
                onDeleteAccount={handleDeleteAccount}
              />
            )}
          </motion.div>
        </AnimatePresence>
      )}
    </SidebarLayout>
  );
}
