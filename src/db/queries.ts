import { and, desc, eq, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  constellationNodes,
  contentProtectionScans,
  evidenceVaultItems,
  exposureEvents,
  footprintDiscoveries,
  footprintSubmissions,
  guardianAnalyses,
  guardianScoreHistory,
  identityInferences,
  observerReports,
  privacyChecklistItems,
  users,
} from './schema.ts';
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
} from '../lib/demoData.ts';
import type {
  ConstellationNode,
  ContentProtectionScan,
  EvidenceVaultItem,
  ExposureEvent,
  FootprintDiscovery,
  FootprintSubmission,
  GuardianAnalysis,
  GuardianScoreSnapshot,
  IdentityInference,
  ObserverReport,
  PrivacyChecklistItem,
  ShadowUserProfile,
  ShadowWorkspaceData,
  WorkspaceMode,
} from '../types/shadow.ts';

function wrapDbError(context: string, error: unknown): never {
  console.error(`${context}:`, error);
  throw new Error('A database operation could not be completed. Please try again.', { cause: error });
}

function parseStringArray(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map((x) => String(x)) : [];
  } catch {
    return [];
  }
}

export async function getOrCreateUser(params: {
  uid: string;
  email: string;
  displayName?: string | null;
  photoUrl?: string | null;
}): Promise<ShadowUserProfile> {
  try {
    const result = await db
      .insert(users)
      .values({
        uid: params.uid,
        email: params.email,
        displayName: params.displayName ?? null,
        photoUrl: params.photoUrl ?? null,
        workspaceMode: 'demo',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: params.email,
          displayName: params.displayName ?? null,
          photoUrl: params.photoUrl ?? null,
          updatedAt: new Date(),
        },
      })
      .returning();

    const row = result[0];
    return {
      id: row.id,
      uid: row.uid,
      email: row.email,
      displayName: row.displayName,
      photoUrl: row.photoUrl,
      workspaceMode: (row.workspaceMode === 'personal' ? 'personal' : 'demo') as WorkspaceMode,
      consentFootprintAnalysis: row.consentFootprintAnalysis,
      consentWebSearch: row.consentWebSearch,
      consentBiometricExposure: row.consentBiometricExposure,
      retentionDays: row.retentionDays,
      createdAt: row.createdAt.toISOString(),
    };
  } catch (error) {
    wrapDbError('Database user upsert failed', error);
  }
}

export async function ensureChecklistForUserMode(userId: number, isDemo: boolean): Promise<void> {
  try {
    await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(${userId * 10 + (isDemo ? 1 : 2)})`);

      const existing = await tx
        .select({ id: privacyChecklistItems.id })
        .from(privacyChecklistItems)
        .where(
          and(
            eq(privacyChecklistItems.userId, userId),
            eq(privacyChecklistItems.isDemo, isDemo),
          ),
        )
        .limit(1);

      if (existing.length > 0) return;

      await tx.insert(privacyChecklistItems).values(
        createDefaultPrivacyChecklist(isDemo).map((item) => ({
          ...item,
          userId,
        })),
      );
    });
  } catch (error) {
    wrapDbError('Failed to initialize privacy checklist', error);
  }
}

export async function seedDemoDataForUser(userId: number): Promise<void> {
  try {
    await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(${userId})`);

      const existingDemoSubmissions = await tx
        .select({ id: footprintSubmissions.id })
        .from(footprintSubmissions)
        .where(and(eq(footprintSubmissions.userId, userId), eq(footprintSubmissions.isDemo, true)))
        .limit(1);

      if (existingDemoSubmissions.length === 0) {
        const insertedSubmissions = await tx
          .insert(footprintSubmissions)
          .values(
            createDemoSubmissions().map((s) => ({
              ...s,
              userId,
            })),
          )
          .returning();

        const firstSubId = insertedSubmissions[0]?.id ?? null;
        const secondSubId = insertedSubmissions[1]?.id ?? firstSubId;

        await tx.insert(footprintDiscoveries).values(
          createDemoDiscoveries().map((d, idx) => ({
            ...d,
            retrievedAt: new Date(d.retrievedAt),
            userId,
            submissionId: idx === 0 ? firstSubId : secondSubId,
          })),
        );

        await tx.insert(identityInferences).values(
          createDemoInferences().map((inf, idx) => ({
            ...inf,
            userId,
            submissionId: idx === 1 || idx === 4 ? secondSubId : firstSubId,
          })),
        );

        await tx.insert(exposureEvents).values(
          createDemoEvents().map((evt) => ({
            ...evt,
            occurredAt: new Date(evt.occurredAt),
            userId,
          })),
        );

        await tx.insert(constellationNodes).values(
          createDemoConstellation().map((node) => ({
            ...node,
            userId,
          })),
        );
      }

      // Ensure new full-product demo tables are populated even for existing Phase 1 demo accounts
      const existingGuardian = await tx
        .select({ id: guardianAnalyses.id })
        .from(guardianAnalyses)
        .where(and(eq(guardianAnalyses.userId, userId), eq(guardianAnalyses.isDemo, true)))
        .limit(1);
      if (existingGuardian.length === 0) {
        await tx.insert(guardianAnalyses).values(
          createDemoGuardianAnalyses().map((g) => ({
            userId,
            category: g.category,
            analysisMode: g.analysisMode,
            inputSummary: g.inputSummary,
            submittedText: g.submittedText,
            overallAssessment: g.overallAssessment,
            riskClassification: g.riskClassification,
            warningSigns: JSON.stringify(g.warningSigns),
            supportingEvidence: JSON.stringify(g.supportingEvidence),
            reasoning: g.reasoning,
            confidenceAndLimitations: g.confidenceAndLimitations,
            recommendedNextSteps: JSON.stringify(g.recommendedNextSteps),
            isDemo: true,
          })),
        );
      }

      const existingVault = await tx
        .select({ id: evidenceVaultItems.id })
        .from(evidenceVaultItems)
        .where(and(eq(evidenceVaultItems.userId, userId), eq(evidenceVaultItems.isDemo, true)))
        .limit(1);
      if (existingVault.length === 0) {
        await tx.insert(evidenceVaultItems).values(
          createDemoEvidenceVault().map((v) => ({
            ...v,
            incidentDate: new Date(v.incidentDate),
            attachmentData: null,
            userId,
          })),
        );
      }

      const existingContent = await tx
        .select({ id: contentProtectionScans.id })
        .from(contentProtectionScans)
        .where(and(eq(contentProtectionScans.userId, userId), eq(contentProtectionScans.isDemo, true)))
        .limit(1);
      if (existingContent.length === 0) {
        await tx.insert(contentProtectionScans).values(
          createDemoContentScans().map((c) => ({
            userId,
            title: c.title,
            inputType: c.inputType,
            fileName: c.fileName,
            mimeType: c.mimeType,
            fileSize: c.fileSize,
            fileData: null,
            extractedTextSummary: c.extractedTextSummary,
            sensitivePiiFindings: JSON.stringify(c.sensitivePiiFindings),
            manipulationIndicators: JSON.stringify(c.manipulationIndicators),
            privacyRiskExplanation: c.privacyRiskExplanation,
            preShareRecommendations: JSON.stringify(c.preShareRecommendations),
            confidenceAndLimitations: c.confidenceAndLimitations,
            biometricConsentGranted: c.biometricConsentGranted,
            isDemo: true,
          })),
        );
      }

      const existingObserver = await tx
        .select({ id: observerReports.id })
        .from(observerReports)
        .where(and(eq(observerReports.userId, userId), eq(observerReports.isDemo, true)))
        .limit(1);
      if (existingObserver.length === 0) {
        const obs = createDemoObserverReport();
        await tx.insert(observerReports).values({
          userId,
          summary: obs.summary,
          insufficientData: obs.insufficientData,
          confirmedFacts: JSON.stringify(obs.confirmedFacts),
          crossSourceConnections: JSON.stringify(obs.crossSourceConnections),
          reasonableInferences: JSON.stringify(obs.reasonableInferences),
          exposedPersonalInfo: JSON.stringify(obs.exposedPersonalInfo),
          speculationOrGaps: obs.speculationOrGaps,
          confidenceAndEvidence: obs.confidenceAndEvidence,
          protectiveActions: JSON.stringify(obs.protectiveActions),
          isDemo: true,
        });
      }

      const existingHistory = await tx
        .select({ id: guardianScoreHistory.id })
        .from(guardianScoreHistory)
        .where(and(eq(guardianScoreHistory.userId, userId), eq(guardianScoreHistory.isDemo, true)))
        .limit(1);
      if (existingHistory.length === 0) {
        await tx.insert(guardianScoreHistory).values(
          createDemoScoreHistory().map((h) => ({
            ...h,
            recordedAt: new Date(h.recordedAt),
            userId,
          })),
        );
      }
    });

    await ensureChecklistForUserMode(userId, true);
  } catch (error) {
    wrapDbError('Failed to seed demo data for user', error);
  }
}

async function fetchModeCollections(userId: number, isDemoFilter: boolean) {
  const [
    subRows,
    discRows,
    infRows,
    evtRows,
    nodeRows,
    guardianRows,
    vaultRows,
    contentRows,
    checklistRows,
    observerRows,
    historyRows,
  ] = await Promise.all([
    db
      .select()
      .from(footprintSubmissions)
      .where(and(eq(footprintSubmissions.userId, userId), eq(footprintSubmissions.isDemo, isDemoFilter)))
      .orderBy(desc(footprintSubmissions.createdAt)),
    db
      .select()
      .from(footprintDiscoveries)
      .where(and(eq(footprintDiscoveries.userId, userId), eq(footprintDiscoveries.isDemo, isDemoFilter)))
      .orderBy(desc(footprintDiscoveries.retrievedAt)),
    db
      .select()
      .from(identityInferences)
      .where(and(eq(identityInferences.userId, userId), eq(identityInferences.isDemo, isDemoFilter)))
      .orderBy(desc(identityInferences.createdAt)),
    db
      .select()
      .from(exposureEvents)
      .where(and(eq(exposureEvents.userId, userId), eq(exposureEvents.isDemo, isDemoFilter)))
      .orderBy(desc(exposureEvents.occurredAt)),
    db
      .select()
      .from(constellationNodes)
      .where(and(eq(constellationNodes.userId, userId), eq(constellationNodes.isDemo, isDemoFilter)))
      .orderBy(desc(constellationNodes.createdAt)),
    db
      .select()
      .from(guardianAnalyses)
      .where(and(eq(guardianAnalyses.userId, userId), eq(guardianAnalyses.isDemo, isDemoFilter)))
      .orderBy(desc(guardianAnalyses.createdAt)),
    db
      .select({
        id: evidenceVaultItems.id,
        title: evidenceVaultItems.title,
        category: evidenceVaultItems.category,
        incidentDate: evidenceVaultItems.incidentDate,
        description: evidenceVaultItems.description,
        aiSummary: evidenceVaultItems.aiSummary,
        attachmentName: evidenceVaultItems.attachmentName,
        attachmentMime: evidenceVaultItems.attachmentMime,
        attachmentSize: evidenceVaultItems.attachmentSize,
        hasAttachment: sql<boolean>`${evidenceVaultItems.attachmentData} IS NOT NULL`,
        isDemo: evidenceVaultItems.isDemo,
        createdAt: evidenceVaultItems.createdAt,
      })
      .from(evidenceVaultItems)
      .where(and(eq(evidenceVaultItems.userId, userId), eq(evidenceVaultItems.isDemo, isDemoFilter)))
      .orderBy(desc(evidenceVaultItems.incidentDate)),
    db
      .select({
        id: contentProtectionScans.id,
        title: contentProtectionScans.title,
        inputType: contentProtectionScans.inputType,
        fileName: contentProtectionScans.fileName,
        mimeType: contentProtectionScans.mimeType,
        fileSize: contentProtectionScans.fileSize,
        hasFile: sql<boolean>`${contentProtectionScans.fileData} IS NOT NULL`,
        extractedTextSummary: contentProtectionScans.extractedTextSummary,
        sensitivePiiFindings: contentProtectionScans.sensitivePiiFindings,
        manipulationIndicators: contentProtectionScans.manipulationIndicators,
        privacyRiskExplanation: contentProtectionScans.privacyRiskExplanation,
        preShareRecommendations: contentProtectionScans.preShareRecommendations,
        confidenceAndLimitations: contentProtectionScans.confidenceAndLimitations,
        biometricConsentGranted: contentProtectionScans.biometricConsentGranted,
        isDemo: contentProtectionScans.isDemo,
        createdAt: contentProtectionScans.createdAt,
      })
      .from(contentProtectionScans)
      .where(and(eq(contentProtectionScans.userId, userId), eq(contentProtectionScans.isDemo, isDemoFilter)))
      .orderBy(desc(contentProtectionScans.createdAt)),
    db
      .select()
      .from(privacyChecklistItems)
      .where(and(eq(privacyChecklistItems.userId, userId), eq(privacyChecklistItems.isDemo, isDemoFilter)))
      .orderBy(privacyChecklistItems.id),
    db
      .select()
      .from(observerReports)
      .where(and(eq(observerReports.userId, userId), eq(observerReports.isDemo, isDemoFilter)))
      .orderBy(desc(observerReports.createdAt)),
    db
      .select()
      .from(guardianScoreHistory)
      .where(and(eq(guardianScoreHistory.userId, userId), eq(guardianScoreHistory.isDemo, isDemoFilter)))
      .orderBy(guardianScoreHistory.recordedAt),
  ]);

  const submissions: FootprintSubmission[] = subRows.map((r) => ({
    id: r.id,
    label: r.label,
    profileUrl: r.profileUrl,
    username: r.username,
    suppliedContext: r.suppliedContext,
    webSearchUsed: r.webSearchUsed,
    isDemo: r.isDemo,
    createdAt: r.createdAt.toISOString(),
  }));

  const discoveries: FootprintDiscovery[] = discRows.map((r) => ({
    id: r.id,
    submissionId: r.submissionId,
    sourceTitle: r.sourceTitle,
    sourceUrl: r.sourceUrl,
    domain: r.domain,
    retrievedAt: r.retrievedAt.toISOString(),
    supportingEvidence: r.supportingEvidence,
    explanation: r.explanation,
    confidence: r.confidence as FootprintDiscovery['confidence'],
    privacyImplications: r.privacyImplications,
    verificationType: r.verificationType as FootprintDiscovery['verificationType'],
    isDemo: r.isDemo,
  }));

  const inferences: IdentityInference[] = infRows.map((r) => ({
    id: r.id,
    submissionId: r.submissionId,
    twinSection: r.twinSection as IdentityInference['twinSection'],
    exposureCategory: r.exposureCategory as IdentityInference['exposureCategory'],
    identifiedInfo: r.identifiedInfo,
    potentialInference: r.potentialInference,
    reasoning: r.reasoning,
    sourceAttribution: r.sourceAttribution,
    confidence: r.confidence as IdentityInference['confidence'],
    severity: r.severity as IdentityInference['severity'],
    recommendedAction: r.recommendedAction,
    status: r.status as IdentityInference['status'],
    isDemo: r.isDemo,
    createdAt: r.createdAt.toISOString(),
  }));

  const events: ExposureEvent[] = evtRows.map((r) => ({
    id: r.id,
    title: r.title,
    description: r.description,
    category: r.category as ExposureEvent['category'],
    severity: r.severity as ExposureEvent['severity'],
    source: r.source,
    reasoning: r.reasoning,
    recommendedAction: r.recommendedAction,
    isAlert: r.isAlert,
    alertStatus: r.alertStatus as ExposureEvent['alertStatus'],
    isDemo: r.isDemo,
    occurredAt: r.occurredAt.toISOString(),
  }));

  const constellation: ConstellationNode[] = nodeRows.map((r) => ({
    id: r.id,
    name: r.name,
    category: r.category as ConstellationNode['category'],
    relationshipRole: r.relationshipRole,
    sharedDataTypes: r.sharedDataTypes,
    exposureLevel: r.exposureLevel as ConstellationNode['exposureLevel'],
    visibilitySetting: r.visibilitySetting as ConstellationNode['visibilitySetting'],
    reasoning: r.reasoning,
    sourceModule: r.sourceModule as ConstellationNode['sourceModule'],
    verificationType: r.verificationType as ConstellationNode['verificationType'],
    confidence: r.confidence as ConstellationNode['confidence'],
    sourceUrl: r.sourceUrl,
    isDemo: r.isDemo,
  }));

  const guardian: GuardianAnalysis[] = guardianRows.map((r) => ({
    id: r.id,
    category: r.category as GuardianAnalysis['category'],
    analysisMode: r.analysisMode as GuardianAnalysis['analysisMode'],
    inputSummary: r.inputSummary,
    submittedText: r.submittedText,
    overallAssessment: r.overallAssessment,
    riskClassification: r.riskClassification as GuardianAnalysis['riskClassification'],
    warningSigns: parseStringArray(r.warningSigns),
    supportingEvidence: parseStringArray(r.supportingEvidence),
    reasoning: r.reasoning,
    confidenceAndLimitations: r.confidenceAndLimitations,
    recommendedNextSteps: parseStringArray(r.recommendedNextSteps),
    isDemo: r.isDemo,
    createdAt: r.createdAt.toISOString(),
  }));

  const evidenceVault: EvidenceVaultItem[] = vaultRows.map((r) => ({
    id: r.id,
    title: r.title,
    category: r.category,
    incidentDate: r.incidentDate.toISOString(),
    description: r.description,
    aiSummary: r.aiSummary,
    attachmentName: r.attachmentName,
    attachmentMime: r.attachmentMime,
    attachmentSize: r.attachmentSize,
    hasAttachment: Boolean(r.hasAttachment),
    isDemo: r.isDemo,
    createdAt: r.createdAt.toISOString(),
  }));

  const contentScans: ContentProtectionScan[] = contentRows.map((r) => ({
    id: r.id,
    title: r.title,
    inputType: r.inputType as ContentProtectionScan['inputType'],
    fileName: r.fileName,
    mimeType: r.mimeType,
    fileSize: r.fileSize,
    hasFile: Boolean(r.hasFile),
    extractedTextSummary: r.extractedTextSummary,
    sensitivePiiFindings: parseStringArray(r.sensitivePiiFindings),
    manipulationIndicators: parseStringArray(r.manipulationIndicators),
    privacyRiskExplanation: r.privacyRiskExplanation,
    preShareRecommendations: parseStringArray(r.preShareRecommendations),
    confidenceAndLimitations: r.confidenceAndLimitations,
    biometricConsentGranted: r.biometricConsentGranted,
    isDemo: r.isDemo,
    createdAt: r.createdAt.toISOString(),
  }));

  const privacyChecklist: PrivacyChecklistItem[] = checklistRows.map((r) => ({
    id: r.id,
    itemKey: r.itemKey,
    category: r.category as PrivacyChecklistItem['category'],
    label: r.label,
    guidance: r.guidance,
    isCompleted: r.isCompleted,
    isDemo: r.isDemo,
    updatedAt: r.updatedAt.toISOString(),
  }));

  const observerList: ObserverReport[] = observerRows.map((r) => ({
    id: r.id,
    summary: r.summary,
    insufficientData: r.insufficientData,
    confirmedFacts: parseStringArray(r.confirmedFacts),
    crossSourceConnections: parseStringArray(r.crossSourceConnections),
    reasonableInferences: parseStringArray(r.reasonableInferences),
    exposedPersonalInfo: parseStringArray(r.exposedPersonalInfo),
    speculationOrGaps: r.speculationOrGaps,
    confidenceAndEvidence: r.confidenceAndEvidence,
    protectiveActions: parseStringArray(r.protectiveActions),
    isDemo: r.isDemo,
    createdAt: r.createdAt.toISOString(),
  }));

  const scoreHistory: GuardianScoreSnapshot[] = historyRows.map((r) => ({
    id: r.id,
    overallScore: r.overallScore,
    digitalExposure: r.digitalExposure,
    identityProtection: r.identityProtection,
    privacy: r.privacy,
    deviceSecurity: r.deviceSecurity,
    onlineSafety: r.onlineSafety,
    aiThreatAwareness: r.aiThreatAwareness,
    triggerReason: r.triggerReason,
    isDemo: r.isDemo,
    recordedAt: r.recordedAt.toISOString(),
  }));

  return {
    submissions,
    discoveries,
    inferences,
    events,
    constellation,
    guardianAnalyses: guardian,
    evidenceVault,
    contentScans,
    privacyChecklist,
    observerReports: observerList,
    scoreHistory,
  };
}

export async function recordScoreSnapshotForUser(
  userId: number,
  mode: WorkspaceMode,
  hasConsent: boolean,
  triggerReason: string,
) {
  const isDemo = mode === 'demo';
  const data = await fetchModeCollections(userId, isDemo);
  const scorecard = computeGuardianScore({
    mode,
    inferences: data.inferences,
    events: data.events,
    constellation: data.constellation,
    guardianAnalyses: data.guardianAnalyses,
    contentScans: data.contentScans,
    checklist: data.privacyChecklist,
    hasConsent,
  });

  const findScore = (key: string) =>
    scorecard.indicators.find((i) => i.key === key)?.score ?? scorecard.overallScore;

  await db.insert(guardianScoreHistory).values({
    userId,
    overallScore: scorecard.overallScore,
    digitalExposure: findScore('digitalExposure'),
    identityProtection: findScore('identityProtection'),
    privacy: findScore('privacy'),
    deviceSecurity: findScore('deviceSecurity'),
    onlineSafety: findScore('onlineSafety'),
    aiThreatAwareness: findScore('aiThreatAwareness'),
    triggerReason: triggerReason.slice(0, 180),
    isDemo,
  });
}

export async function getWorkspaceForUser(
  uid: string,
  email: string,
  displayName?: string | null,
  photoUrl?: string | null,
): Promise<ShadowWorkspaceData> {
  const profile = await getOrCreateUser({ uid, email, displayName, photoUrl });
  const isDemoFilter = profile.workspaceMode === 'demo';

  if (isDemoFilter) {
    await seedDemoDataForUser(profile.id);
  } else {
    await ensureChecklistForUserMode(profile.id, false);
  }

  try {
    const data = await fetchModeCollections(profile.id, isDemoFilter);

    const scorecard = computeGuardianScore({
      mode: profile.workspaceMode,
      inferences: data.inferences,
      events: data.events,
      constellation: data.constellation,
      guardianAnalyses: data.guardianAnalyses,
      contentScans: data.contentScans,
      checklist: data.privacyChecklist,
      hasConsent: profile.consentFootprintAnalysis,
    });

    return {
      mode: profile.workspaceMode,
      isDemoData: isDemoFilter,
      profile,
      ...data,
      scorecard,
      hibpConfigured: Boolean(process.env.HIBP_API_KEY?.trim()),
    };
  } catch (error) {
    wrapDbError('Failed to load workspace data', error);
  }
}

export async function updateUserSettings(
  uid: string,
  updates: {
    workspaceMode?: WorkspaceMode;
    consentFootprintAnalysis?: boolean;
    consentWebSearch?: boolean;
    consentBiometricExposure?: boolean;
    retentionDays?: number;
  },
) {
  try {
    const result = await db
      .update(users)
      .set({
        ...(updates.workspaceMode ? { workspaceMode: updates.workspaceMode } : {}),
        ...(typeof updates.consentFootprintAnalysis === 'boolean'
          ? { consentFootprintAnalysis: updates.consentFootprintAnalysis }
          : {}),
        ...(typeof updates.consentWebSearch === 'boolean'
          ? { consentWebSearch: updates.consentWebSearch }
          : {}),
        ...(typeof updates.consentBiometricExposure === 'boolean'
          ? { consentBiometricExposure: updates.consentBiometricExposure }
          : {}),
        ...(typeof updates.retentionDays === 'number'
          ? { retentionDays: updates.retentionDays }
          : {}),
        updatedAt: new Date(),
      })
      .where(eq(users.uid, uid))
      .returning();

    return result[0] ?? null;
  } catch (error) {
    wrapDbError('Failed to update user settings', error);
  }
}

export async function saveFootprintAnalysis(params: {
  uid: string;
  label: string;
  profileUrl: string | null;
  username: string | null;
  suppliedContext: string;
  webSearchUsed: boolean;
  isDemo: boolean;
  discoveries: Array<{
    sourceTitle: string;
    sourceUrl: string | null;
    domain: string;
    supportingEvidence: string;
    explanation: string;
    confidence: string;
    privacyImplications: string;
    verificationType: string;
  }>;
  inferences: Array<{
    twinSection: string;
    exposureCategory: string;
    identifiedInfo: string;
    potentialInference: string;
    reasoning: string;
    sourceAttribution: string;
    confidence: string;
    severity: string;
    recommendedAction: string;
  }>;
  constellationSuggestions: Array<{
    name: string;
    category: string;
    relationshipRole: string;
    sharedDataTypes: string;
    visibilitySetting: string;
    reasoning: string;
    verificationType: string;
    confidence: string;
    sourceUrl: string | null;
  }>;
  timelineEvent: {
    title: string;
    description: string;
    category: string;
    severity: string;
    reasoning: string;
    recommendedAction: string;
    isAlert: boolean;
  };
}) {
  try {
    const userMeta = await db.transaction(async (tx) => {
      const userRow = await tx.select().from(users).where(eq(users.uid, params.uid)).limit(1);
      if (!userRow[0]) throw new Error('User profile not found.');
      const user = userRow[0];

      const [sub] = await tx
        .insert(footprintSubmissions)
        .values({
          userId: user.id,
          label: params.label,
          profileUrl: params.profileUrl,
          username: params.username,
          suppliedContext: params.suppliedContext,
          webSearchUsed: params.webSearchUsed,
          isDemo: params.isDemo,
        })
        .returning();

      if (params.discoveries.length > 0) {
        await tx.insert(footprintDiscoveries).values(
          params.discoveries.map((d) => ({
            userId: user.id,
            submissionId: sub.id,
            sourceTitle: d.sourceTitle,
            sourceUrl: d.sourceUrl,
            domain: d.domain,
            supportingEvidence: d.supportingEvidence,
            explanation: d.explanation,
            confidence: d.confidence,
            privacyImplications: d.privacyImplications,
            verificationType: d.verificationType,
            isDemo: params.isDemo,
          })),
        );
      }

      if (params.inferences.length > 0) {
        await tx.insert(identityInferences).values(
          params.inferences.map((inf) => ({
            userId: user.id,
            submissionId: sub.id,
            twinSection: inf.twinSection,
            exposureCategory: inf.exposureCategory,
            identifiedInfo: inf.identifiedInfo,
            potentialInference: inf.potentialInference,
            reasoning: inf.reasoning,
            sourceAttribution: inf.sourceAttribution,
            confidence: inf.confidence,
            severity: inf.severity,
            recommendedAction: inf.recommendedAction,
            status: 'open',
            isDemo: params.isDemo,
          })),
        );
      }

      // Dynamically merge non-duplicate constellation nodes discovered from analysis
      if (params.constellationSuggestions.length > 0) {
        const existingNodes = await tx
          .select({ name: constellationNodes.name })
          .from(constellationNodes)
          .where(and(eq(constellationNodes.userId, user.id), eq(constellationNodes.isDemo, params.isDemo)));
        const existingNames = new Set(existingNodes.map((n) => n.name.trim().toLowerCase()));

        const uniqueToAdd = params.constellationSuggestions.filter((s) => {
          const key = s.name.trim().toLowerCase();
          if (!key || existingNames.has(key)) return false;
          existingNames.add(key);
          return true;
        });

        if (uniqueToAdd.length > 0) {
          await tx.insert(constellationNodes).values(
            uniqueToAdd.map((s) => ({
              userId: user.id,
              name: s.name,
              category: s.category,
              relationshipRole: s.relationshipRole,
              sharedDataTypes: s.sharedDataTypes,
              exposureLevel:
                s.visibilitySetting === 'Public'
                  ? 'High'
                  : s.visibilitySetting === 'Friends-Only'
                    ? 'Moderate'
                    : 'Low',
              visibilitySetting: s.visibilitySetting,
              reasoning: s.reasoning,
              sourceModule: 'footprint_discovery',
              verificationType: s.verificationType,
              confidence: s.confidence,
              sourceUrl: s.sourceUrl,
              isDemo: params.isDemo,
            })),
          );
        }
      }

      await tx.insert(exposureEvents).values({
        userId: user.id,
        title: params.timelineEvent.title,
        description: params.timelineEvent.description,
        category: params.timelineEvent.category,
        severity: params.timelineEvent.severity,
        source: `Digital Footprint Analyzer · ${params.label}`,
        reasoning: params.timelineEvent.reasoning,
        recommendedAction: params.timelineEvent.recommendedAction,
        isAlert: params.timelineEvent.isAlert,
        alertStatus: params.timelineEvent.isAlert ? 'unread' : 'acknowledged',
        isDemo: params.isDemo,
        occurredAt: new Date(),
      });

      return { subId: sub.id, userId: user.id, consent: user.consentFootprintAnalysis };
    });

    await recordScoreSnapshotForUser(
      userMeta.userId,
      params.isDemo ? 'demo' : 'personal',
      userMeta.consent,
      `Footprint analysis: ${params.label}`,
    );

    return userMeta.subId;
  } catch (error) {
    wrapDbError('Failed to save footprint analysis', error);
  }
}

export async function deleteFootprintSubmission(uid: string, submissionId: number) {
  try {
    const userRow = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    if (!userRow[0]) return false;
    const deleted = await db
      .delete(footprintSubmissions)
      .where(
        and(
          eq(footprintSubmissions.id, submissionId),
          eq(footprintSubmissions.userId, userRow[0].id),
        ),
      )
      .returning({ id: footprintSubmissions.id });
    if (deleted.length > 0) {
      const mode = userRow[0].workspaceMode === 'personal' ? 'personal' : 'demo';
      await recordScoreSnapshotForUser(
        userRow[0].id,
        mode,
        userRow[0].consentFootprintAnalysis,
        'Deleted footprint submission',
      );
    }
    return deleted.length > 0;
  } catch (error) {
    wrapDbError('Failed to delete footprint submission', error);
  }
}

export async function updateInferenceStatus(
  uid: string,
  inferenceId: number,
  status: 'open' | 'mitigated' | 'dismissed',
) {
  try {
    const userRow = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    if (!userRow[0]) return null;
    const [updated] = await db
      .update(identityInferences)
      .set({ status })
      .where(and(eq(identityInferences.id, inferenceId), eq(identityInferences.userId, userRow[0].id)))
      .returning();
    if (updated) {
      const mode = userRow[0].workspaceMode === 'personal' ? 'personal' : 'demo';
      await recordScoreSnapshotForUser(
        userRow[0].id,
        mode,
        userRow[0].consentFootprintAnalysis,
        `Inference marked ${status}`,
      );
    }
    return updated ?? null;
  } catch (error) {
    wrapDbError('Failed to update inference status', error);
  }
}

export async function updateEventAlertStatus(
  uid: string,
  eventId: number,
  alertStatus: 'unread' | 'acknowledged' | 'resolved',
) {
  try {
    const userRow = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    if (!userRow[0]) return null;
    const [updated] = await db
      .update(exposureEvents)
      .set({ alertStatus })
      .where(and(eq(exposureEvents.id, eventId), eq(exposureEvents.userId, userRow[0].id)))
      .returning();
    if (updated) {
      const mode = userRow[0].workspaceMode === 'personal' ? 'personal' : 'demo';
      await recordScoreSnapshotForUser(
        userRow[0].id,
        mode,
        userRow[0].consentFootprintAnalysis,
        `Alert ${alertStatus}`,
      );
    }
    return updated ?? null;
  } catch (error) {
    wrapDbError('Failed to update alert status', error);
  }
}

export async function createConstellationNode(
  uid: string,
  node: {
    name: string;
    category: string;
    relationshipRole: string;
    sharedDataTypes: string;
    exposureLevel: string;
    visibilitySetting: string;
    reasoning: string;
    isDemo: boolean;
  },
) {
  try {
    const userRow = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    if (!userRow[0]) throw new Error('User profile not found.');

    // Prevent duplicates by name within same user & mode
    const existing = await db
      .select({ id: constellationNodes.id })
      .from(constellationNodes)
      .where(
        and(
          eq(constellationNodes.userId, userRow[0].id),
          eq(constellationNodes.isDemo, node.isDemo),
          sql`lower(${constellationNodes.name}) = ${node.name.trim().toLowerCase()}`,
        ),
      )
      .limit(1);

    if (existing.length > 0) {
      const [updated] = await db
        .update(constellationNodes)
        .set({
          category: node.category,
          relationshipRole: node.relationshipRole,
          sharedDataTypes: node.sharedDataTypes,
          exposureLevel: node.exposureLevel,
          visibilitySetting: node.visibilitySetting,
          reasoning: node.reasoning,
        })
        .where(eq(constellationNodes.id, existing[0].id))
        .returning();
      return updated;
    }

    const [created] = await db
      .insert(constellationNodes)
      .values({
        userId: userRow[0].id,
        ...node,
        sourceModule: 'user_curated',
        verificationType: 'user_supplied',
        confidence: 'Medium',
      })
      .returning();

    const mode = userRow[0].workspaceMode === 'personal' ? 'personal' : 'demo';
    await recordScoreSnapshotForUser(
      userRow[0].id,
      mode,
      userRow[0].consentFootprintAnalysis,
      `Added constellation tie: ${node.name}`,
    );

    return created;
  } catch (error) {
    wrapDbError('Failed to create constellation node', error);
  }
}

export async function updateConstellationNodeVisibility(
  uid: string,
  nodeId: number,
  visibilitySetting: 'Public' | 'Friends-Only' | 'Private',
  exposureLevel: 'High' | 'Moderate' | 'Low',
) {
  try {
    const userRow = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    if (!userRow[0]) return null;
    const [updated] = await db
      .update(constellationNodes)
      .set({ visibilitySetting, exposureLevel })
      .where(and(eq(constellationNodes.id, nodeId), eq(constellationNodes.userId, userRow[0].id)))
      .returning();
    if (updated) {
      const mode = userRow[0].workspaceMode === 'personal' ? 'personal' : 'demo';
      await recordScoreSnapshotForUser(
        userRow[0].id,
        mode,
        userRow[0].consentFootprintAnalysis,
        `Constellation visibility set to ${visibilitySetting}`,
      );
    }
    return updated ?? null;
  } catch (error) {
    wrapDbError('Failed to update constellation node', error);
  }
}

export async function deleteConstellationNode(uid: string, nodeId: number) {
  try {
    const userRow = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    if (!userRow[0]) return false;
    const deleted = await db
      .delete(constellationNodes)
      .where(and(eq(constellationNodes.id, nodeId), eq(constellationNodes.userId, userRow[0].id)))
      .returning({ id: constellationNodes.id });
    if (deleted.length > 0) {
      const mode = userRow[0].workspaceMode === 'personal' ? 'personal' : 'demo';
      await recordScoreSnapshotForUser(
        userRow[0].id,
        mode,
        userRow[0].consentFootprintAnalysis,
        'Removed constellation relationship',
      );
    }
    return deleted.length > 0;
  } catch (error) {
    wrapDbError('Failed to delete constellation node', error);
  }
}

export async function saveGuardianAnalysis(params: {
  uid: string;
  category: string;
  analysisMode: 'safety' | 'trust';
  submittedText: string;
  inputSummary: string;
  overallAssessment: string;
  riskClassification: string;
  warningSigns: string[];
  supportingEvidence: string[];
  reasoning: string;
  confidenceAndLimitations: string;
  recommendedNextSteps: string[];
  timelineEvent: {
    title: string;
    description: string;
    severity: string;
    isAlert: boolean;
  };
  isDemo: boolean;
}) {
  try {
    const userRow = await db.select().from(users).where(eq(users.uid, params.uid)).limit(1);
    if (!userRow[0]) throw new Error('User profile not found.');
    const user = userRow[0];

    const [created] = await db.transaction(async (tx) => {
      const rows = await tx
        .insert(guardianAnalyses)
        .values({
          userId: user.id,
          category: params.category,
          analysisMode: params.analysisMode,
          inputSummary: params.inputSummary,
          submittedText: params.submittedText,
          overallAssessment: params.overallAssessment,
          riskClassification: params.riskClassification,
          warningSigns: JSON.stringify(params.warningSigns),
          supportingEvidence: JSON.stringify(params.supportingEvidence),
          reasoning: params.reasoning,
          confidenceAndLimitations: params.confidenceAndLimitations,
          recommendedNextSteps: JSON.stringify(params.recommendedNextSteps),
          isDemo: params.isDemo,
        })
        .returning();

      await tx.insert(exposureEvents).values({
        userId: user.id,
        title: params.timelineEvent.title,
        description: params.timelineEvent.description,
        category: params.timelineEvent.isAlert ? 'Alert' : 'Identity',
        severity: params.timelineEvent.severity,
        source: `AI Guardian · ${params.category}`,
        reasoning: params.reasoning,
        recommendedAction: params.recommendedNextSteps[0] ?? 'Review Guardian analysis guidance.',
        isAlert: params.timelineEvent.isAlert,
        alertStatus: params.timelineEvent.isAlert ? 'unread' : 'acknowledged',
        isDemo: params.isDemo,
        occurredAt: new Date(),
      });

      return rows;
    });

    await recordScoreSnapshotForUser(
      user.id,
      params.isDemo ? 'demo' : 'personal',
      user.consentFootprintAnalysis,
      `AI Guardian (${params.category}): ${params.riskClassification}`,
    );

    return created.id;
  } catch (error) {
    wrapDbError('Failed to save Guardian analysis', error);
  }
}

export async function deleteGuardianAnalysis(uid: string, analysisId: number) {
  try {
    const userRow = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    if (!userRow[0]) return false;
    const deleted = await db
      .delete(guardianAnalyses)
      .where(and(eq(guardianAnalyses.id, analysisId), eq(guardianAnalyses.userId, userRow[0].id)))
      .returning({ id: guardianAnalyses.id });
    return deleted.length > 0;
  } catch (error) {
    wrapDbError('Failed to delete Guardian analysis', error);
  }
}

export async function createVaultItem(params: {
  uid: string;
  title: string;
  category: string;
  incidentDate: Date;
  description: string;
  aiSummary: string;
  attachmentName: string | null;
  attachmentMime: string | null;
  attachmentSize: number | null;
  attachmentData: string | null;
  isDemo: boolean;
}) {
  try {
    const userRow = await db.select().from(users).where(eq(users.uid, params.uid)).limit(1);
    if (!userRow[0]) throw new Error('User profile not found.');

    const [created] = await db
      .insert(evidenceVaultItems)
      .values({
        userId: userRow[0].id,
        title: params.title,
        category: params.category,
        incidentDate: params.incidentDate,
        description: params.description,
        aiSummary: params.aiSummary,
        attachmentName: params.attachmentName,
        attachmentMime: params.attachmentMime,
        attachmentSize: params.attachmentSize,
        attachmentData: params.attachmentData,
        isDemo: params.isDemo,
      })
      .returning({ id: evidenceVaultItems.id });

    return created.id;
  } catch (error) {
    wrapDbError('Failed to save Evidence Vault item', error);
  }
}

export async function getVaultAttachmentForUser(uid: string, itemId: number) {
  try {
    const userRow = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    if (!userRow[0]) return null;
    const rows = await db
      .select({
        attachmentName: evidenceVaultItems.attachmentName,
        attachmentMime: evidenceVaultItems.attachmentMime,
        attachmentData: evidenceVaultItems.attachmentData,
      })
      .from(evidenceVaultItems)
      .where(and(eq(evidenceVaultItems.id, itemId), eq(evidenceVaultItems.userId, userRow[0].id)))
      .limit(1);

    const row = rows[0];
    if (!row || !row.attachmentData || !row.attachmentMime) return null;
    return row;
  } catch (error) {
    wrapDbError('Failed to load Evidence Vault attachment', error);
  }
}

export async function deleteVaultItem(uid: string, itemId: number) {
  try {
    const userRow = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    if (!userRow[0]) return false;
    const deleted = await db
      .delete(evidenceVaultItems)
      .where(and(eq(evidenceVaultItems.id, itemId), eq(evidenceVaultItems.userId, userRow[0].id)))
      .returning({ id: evidenceVaultItems.id });
    return deleted.length > 0;
  } catch (error) {
    wrapDbError('Failed to delete Evidence Vault item', error);
  }
}

export async function saveContentProtectionScan(params: {
  uid: string;
  title: string;
  inputType: 'text' | 'image' | 'screenshot' | 'document' | 'biometric_reference';
  fileName: string | null;
  mimeType: string | null;
  fileSize: number | null;
  fileData: string | null;
  extractedTextSummary: string;
  sensitivePiiFindings: string[];
  manipulationIndicators: string[];
  privacyRiskExplanation: string;
  preShareRecommendations: string[];
  confidenceAndLimitations: string;
  biometricConsentGranted: boolean;
  isDemo: boolean;
}) {
  try {
    const userRow = await db.select().from(users).where(eq(users.uid, params.uid)).limit(1);
    if (!userRow[0]) throw new Error('User profile not found.');
    const user = userRow[0];

    const [created] = await db.transaction(async (tx) => {
      const rows = await tx
        .insert(contentProtectionScans)
        .values({
          userId: user.id,
          title: params.title,
          inputType: params.inputType,
          fileName: params.fileName,
          mimeType: params.mimeType,
          fileSize: params.fileSize,
          fileData: params.fileData,
          extractedTextSummary: params.extractedTextSummary,
          sensitivePiiFindings: JSON.stringify(params.sensitivePiiFindings),
          manipulationIndicators: JSON.stringify(params.manipulationIndicators),
          privacyRiskExplanation: params.privacyRiskExplanation,
          preShareRecommendations: JSON.stringify(params.preShareRecommendations),
          confidenceAndLimitations: params.confidenceAndLimitations,
          biometricConsentGranted: params.biometricConsentGranted,
          isDemo: params.isDemo,
        })
        .returning({ id: contentProtectionScans.id });

      await tx.insert(exposureEvents).values({
        userId: user.id,
        title: `Content Protection review: ${params.title}`,
        description: params.privacyRiskExplanation.slice(0, 350),
        category: 'Privacy',
        severity: params.sensitivePiiFindings.length > 0 ? 'Moderate' : 'Low',
        source: 'Content Protection',
        reasoning: params.extractedTextSummary.slice(0, 400),
        recommendedAction:
          params.preShareRecommendations[0] ?? 'Review pre-share privacy findings.',
        isAlert: false,
        alertStatus: 'acknowledged',
        isDemo: params.isDemo,
        occurredAt: new Date(),
      });

      return rows;
    });

    await recordScoreSnapshotForUser(
      user.id,
      params.isDemo ? 'demo' : 'personal',
      user.consentFootprintAnalysis,
      `Content Protection scan: ${params.title}`,
    );

    return created.id;
  } catch (error) {
    wrapDbError('Failed to save Content Protection scan', error);
  }
}

export async function getContentFileForUser(uid: string, scanId: number) {
  try {
    const userRow = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    if (!userRow[0]) return null;
    const rows = await db
      .select({
        fileName: contentProtectionScans.fileName,
        mimeType: contentProtectionScans.mimeType,
        fileData: contentProtectionScans.fileData,
      })
      .from(contentProtectionScans)
      .where(
        and(eq(contentProtectionScans.id, scanId), eq(contentProtectionScans.userId, userRow[0].id)),
      )
      .limit(1);

    const row = rows[0];
    if (!row || !row.fileData || !row.mimeType) return null;
    return row;
  } catch (error) {
    wrapDbError('Failed to retrieve private content file', error);
  }
}

export async function deleteContentScan(uid: string, scanId: number) {
  try {
    const userRow = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    if (!userRow[0]) return false;
    const deleted = await db
      .delete(contentProtectionScans)
      .where(
        and(eq(contentProtectionScans.id, scanId), eq(contentProtectionScans.userId, userRow[0].id)),
      )
      .returning({ id: contentProtectionScans.id });
    return deleted.length > 0;
  } catch (error) {
    wrapDbError('Failed to delete Content Protection scan', error);
  }
}

export async function toggleChecklistItem(uid: string, itemKey: string, isCompleted: boolean) {
  try {
    const userRow = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    if (!userRow[0]) return null;
    const user = userRow[0];
    const isDemo = user.workspaceMode === 'demo';
    await ensureChecklistForUserMode(user.id, isDemo);

    const [updated] = await db
      .update(privacyChecklistItems)
      .set({ isCompleted, updatedAt: new Date() })
      .where(
        and(
          eq(privacyChecklistItems.userId, user.id),
          eq(privacyChecklistItems.isDemo, isDemo),
          eq(privacyChecklistItems.itemKey, itemKey),
        ),
      )
      .returning();

    if (updated) {
      await recordScoreSnapshotForUser(
        user.id,
        isDemo ? 'demo' : 'personal',
        user.consentFootprintAnalysis,
        `Privacy safeguard ${isCompleted ? 'completed' : 'reopened'}: ${updated.category}`,
      );
    }
    return updated ?? null;
  } catch (error) {
    wrapDbError('Failed to update checklist item', error);
  }
}

export async function saveObserverReport(params: {
  uid: string;
  summary: string;
  insufficientData: boolean;
  confirmedFacts: string[];
  crossSourceConnections: string[];
  reasonableInferences: string[];
  exposedPersonalInfo: string[];
  speculationOrGaps: string;
  confidenceAndEvidence: string;
  protectiveActions: string[];
  isDemo: boolean;
}) {
  try {
    const userRow = await db.select().from(users).where(eq(users.uid, params.uid)).limit(1);
    if (!userRow[0]) throw new Error('User profile not found.');

    const [created] = await db
      .insert(observerReports)
      .values({
        userId: userRow[0].id,
        summary: params.summary,
        insufficientData: params.insufficientData,
        confirmedFacts: JSON.stringify(params.confirmedFacts),
        crossSourceConnections: JSON.stringify(params.crossSourceConnections),
        reasonableInferences: JSON.stringify(params.reasonableInferences),
        exposedPersonalInfo: JSON.stringify(params.exposedPersonalInfo),
        speculationOrGaps: params.speculationOrGaps,
        confidenceAndEvidence: params.confidenceAndEvidence,
        protectiveActions: JSON.stringify(params.protectiveActions),
        isDemo: params.isDemo,
      })
      .returning();

    return created.id;
  } catch (error) {
    wrapDbError('Failed to save Observer Simulation report', error);
  }
}

export async function deletePersonalDataForUser(uid: string) {
  try {
    await db.transaction(async (tx) => {
      const userRow = await tx.select().from(users).where(eq(users.uid, uid)).limit(1);
      if (!userRow[0]) return;
      const userId = userRow[0].id;
      await tx
        .delete(footprintDiscoveries)
        .where(and(eq(footprintDiscoveries.userId, userId), eq(footprintDiscoveries.isDemo, false)));
      await tx
        .delete(identityInferences)
        .where(and(eq(identityInferences.userId, userId), eq(identityInferences.isDemo, false)));
      await tx
        .delete(footprintSubmissions)
        .where(and(eq(footprintSubmissions.userId, userId), eq(footprintSubmissions.isDemo, false)));
      await tx
        .delete(exposureEvents)
        .where(and(eq(exposureEvents.userId, userId), eq(exposureEvents.isDemo, false)));
      await tx
        .delete(constellationNodes)
        .where(and(eq(constellationNodes.userId, userId), eq(constellationNodes.isDemo, false)));
      await tx
        .delete(guardianAnalyses)
        .where(and(eq(guardianAnalyses.userId, userId), eq(guardianAnalyses.isDemo, false)));
      await tx
        .delete(evidenceVaultItems)
        .where(and(eq(evidenceVaultItems.userId, userId), eq(evidenceVaultItems.isDemo, false)));
      await tx
        .delete(contentProtectionScans)
        .where(and(eq(contentProtectionScans.userId, userId), eq(contentProtectionScans.isDemo, false)));
      await tx
        .delete(privacyChecklistItems)
        .where(and(eq(privacyChecklistItems.userId, userId), eq(privacyChecklistItems.isDemo, false)));
      await tx
        .delete(observerReports)
        .where(and(eq(observerReports.userId, userId), eq(observerReports.isDemo, false)));
      await tx
        .delete(guardianScoreHistory)
        .where(and(eq(guardianScoreHistory.userId, userId), eq(guardianScoreHistory.isDemo, false)));
    });
  } catch (error) {
    wrapDbError('Failed to delete personal records', error);
  }
}

export async function deleteUserAccount(uid: string) {
  try {
    const deleted = await db
      .delete(users)
      .where(eq(users.uid, uid))
      .returning({ id: users.id });
    return deleted.length > 0;
  } catch (error) {
    wrapDbError('Failed to delete user account', error);
  }
}

export async function resetDemoDataForUser(uid: string) {
  try {
    let userId: number | null = null;
    await db.transaction(async (tx) => {
      const userRow = await tx.select().from(users).where(eq(users.uid, uid)).limit(1);
      if (!userRow[0]) return;
      userId = userRow[0].id;
      await tx
        .delete(footprintDiscoveries)
        .where(and(eq(footprintDiscoveries.userId, userId), eq(footprintDiscoveries.isDemo, true)));
      await tx
        .delete(identityInferences)
        .where(and(eq(identityInferences.userId, userId), eq(identityInferences.isDemo, true)));
      await tx
        .delete(footprintSubmissions)
        .where(and(eq(footprintSubmissions.userId, userId), eq(footprintSubmissions.isDemo, true)));
      await tx
        .delete(exposureEvents)
        .where(and(eq(exposureEvents.userId, userId), eq(exposureEvents.isDemo, true)));
      await tx
        .delete(constellationNodes)
        .where(and(eq(constellationNodes.userId, userId), eq(constellationNodes.isDemo, true)));
      await tx
        .delete(guardianAnalyses)
        .where(and(eq(guardianAnalyses.userId, userId), eq(guardianAnalyses.isDemo, true)));
      await tx
        .delete(evidenceVaultItems)
        .where(and(eq(evidenceVaultItems.userId, userId), eq(evidenceVaultItems.isDemo, true)));
      await tx
        .delete(contentProtectionScans)
        .where(and(eq(contentProtectionScans.userId, userId), eq(contentProtectionScans.isDemo, true)));
      await tx
        .delete(privacyChecklistItems)
        .where(and(eq(privacyChecklistItems.userId, userId), eq(privacyChecklistItems.isDemo, true)));
      await tx
        .delete(observerReports)
        .where(and(eq(observerReports.userId, userId), eq(observerReports.isDemo, true)));
      await tx
        .delete(guardianScoreHistory)
        .where(and(eq(guardianScoreHistory.userId, userId), eq(guardianScoreHistory.isDemo, true)));
    });
    if (userId !== null) {
      await seedDemoDataForUser(userId);
    }
  } catch (error) {
    wrapDbError('Failed to reset demo records', error);
  }
}
