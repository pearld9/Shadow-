import { relations } from 'drizzle-orm';
import { boolean, index, integer, pgTable, serial, text, timestamp } from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  photoUrl: text('photo_url'),
  workspaceMode: text('workspace_mode').notNull().default('demo'),
  consentFootprintAnalysis: boolean('consent_footprint_analysis').notNull().default(false),
  consentWebSearch: boolean('consent_web_search').notNull().default(false),
  consentBiometricExposure: boolean('consent_biometric_exposure').notNull().default(false),
  retentionDays: integer('retention_days').notNull().default(90),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const footprintSubmissions = pgTable(
  'footprint_submissions',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    label: text('label').notNull(),
    profileUrl: text('profile_url'),
    username: text('username'),
    suppliedContext: text('supplied_context').notNull(),
    webSearchUsed: boolean('web_search_used').notNull().default(false),
    isDemo: boolean('is_demo').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('footprint_submissions_user_demo_idx').on(table.userId, table.isDemo),
  ],
);

export const footprintDiscoveries = pgTable(
  'footprint_discoveries',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    submissionId: integer('submission_id').references(() => footprintSubmissions.id, {
      onDelete: 'cascade',
    }),
    sourceTitle: text('source_title').notNull(),
    sourceUrl: text('source_url'),
    domain: text('domain').notNull(),
    retrievedAt: timestamp('retrieved_at').defaultNow().notNull(),
    supportingEvidence: text('supporting_evidence').notNull(),
    explanation: text('explanation').notNull(),
    confidence: text('confidence').notNull(),
    privacyImplications: text('privacy_implications').notNull(),
    verificationType: text('verification_type').notNull().default('grounded_web'),
    isDemo: boolean('is_demo').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('footprint_discoveries_user_demo_idx').on(table.userId, table.isDemo),
    index('footprint_discoveries_submission_idx').on(table.submissionId),
  ],
);

export const identityInferences = pgTable(
  'identity_inferences',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    submissionId: integer('submission_id').references(() => footprintSubmissions.id, {
      onDelete: 'cascade',
    }),
    twinSection: text('twin_section').notNull(),
    exposureCategory: text('exposure_category').notNull(),
    identifiedInfo: text('identified_info').notNull(),
    potentialInference: text('potential_inference').notNull(),
    reasoning: text('reasoning').notNull(),
    sourceAttribution: text('source_attribution').notNull(),
    confidence: text('confidence').notNull(),
    severity: text('severity').notNull(),
    recommendedAction: text('recommended_action').notNull(),
    status: text('status').notNull().default('open'),
    isDemo: boolean('is_demo').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('identity_inferences_user_demo_idx').on(table.userId, table.isDemo),
    index('identity_inferences_submission_idx').on(table.submissionId),
  ],
);

export const exposureEvents = pgTable(
  'exposure_events',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    description: text('description').notNull(),
    category: text('category').notNull(),
    severity: text('severity').notNull(),
    source: text('source').notNull(),
    reasoning: text('reasoning').notNull(),
    recommendedAction: text('recommended_action').notNull(),
    isAlert: boolean('is_alert').notNull().default(false),
    alertStatus: text('alert_status').notNull().default('unread'),
    isDemo: boolean('is_demo').notNull().default(false),
    occurredAt: timestamp('occurred_at').defaultNow().notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('exposure_events_user_demo_occurred_idx').on(
      table.userId,
      table.isDemo,
      table.occurredAt,
    ),
  ],
);

export const constellationNodes = pgTable(
  'constellation_nodes',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    category: text('category').notNull(),
    relationshipRole: text('relationship_role').notNull(),
    sharedDataTypes: text('shared_data_types').notNull(),
    exposureLevel: text('exposure_level').notNull(),
    visibilitySetting: text('visibility_setting').notNull(),
    reasoning: text('reasoning').notNull(),
    sourceModule: text('source_module').notNull().default('user_curated'),
    verificationType: text('verification_type').notNull().default('user_supplied'),
    confidence: text('confidence').notNull().default('Medium'),
    sourceUrl: text('source_url'),
    isDemo: boolean('is_demo').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('constellation_nodes_user_demo_idx').on(table.userId, table.isDemo),
  ],
);

export const guardianAnalyses = pgTable(
  'guardian_analyses',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    category: text('category').notNull(),
    analysisMode: text('analysis_mode').notNull().default('safety'),
    inputSummary: text('input_summary').notNull(),
    submittedText: text('submitted_text').notNull(),
    overallAssessment: text('overall_assessment').notNull(),
    riskClassification: text('risk_classification').notNull(),
    warningSigns: text('warning_signs').notNull(),
    supportingEvidence: text('supporting_evidence').notNull(),
    reasoning: text('reasoning').notNull(),
    confidenceAndLimitations: text('confidence_and_limitations').notNull(),
    recommendedNextSteps: text('recommended_next_steps').notNull(),
    isDemo: boolean('is_demo').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('guardian_analyses_user_demo_idx').on(table.userId, table.isDemo),
  ],
);

export const evidenceVaultItems = pgTable(
  'evidence_vault_items',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    category: text('category').notNull(),
    incidentDate: timestamp('incident_date').defaultNow().notNull(),
    description: text('description').notNull(),
    aiSummary: text('ai_summary').notNull(),
    attachmentName: text('attachment_name'),
    attachmentMime: text('attachment_mime'),
    attachmentSize: integer('attachment_size'),
    attachmentData: text('attachment_data'),
    isDemo: boolean('is_demo').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('evidence_vault_user_demo_idx').on(table.userId, table.isDemo),
  ],
);

export const contentProtectionScans = pgTable(
  'content_protection_scans',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    inputType: text('input_type').notNull(),
    fileName: text('file_name'),
    mimeType: text('mime_type'),
    fileSize: integer('file_size'),
    fileData: text('file_data'),
    extractedTextSummary: text('extracted_text_summary').notNull(),
    sensitivePiiFindings: text('sensitive_pii_findings').notNull(),
    manipulationIndicators: text('manipulation_indicators').notNull(),
    privacyRiskExplanation: text('privacy_risk_explanation').notNull(),
    preShareRecommendations: text('pre_share_recommendations').notNull(),
    confidenceAndLimitations: text('confidence_and_limitations').notNull(),
    biometricConsentGranted: boolean('biometric_consent_granted').notNull().default(false),
    isDemo: boolean('is_demo').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('content_protection_user_demo_idx').on(table.userId, table.isDemo),
  ],
);

export const privacyChecklistItems = pgTable(
  'privacy_checklist_items',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    itemKey: text('item_key').notNull(),
    category: text('category').notNull(),
    label: text('label').notNull(),
    guidance: text('guidance').notNull(),
    isCompleted: boolean('is_completed').notNull().default(false),
    isDemo: boolean('is_demo').notNull().default(false),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('privacy_checklist_user_demo_idx').on(table.userId, table.isDemo),
  ],
);

export const observerReports = pgTable(
  'observer_reports',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    summary: text('summary').notNull(),
    insufficientData: boolean('insufficient_data').notNull().default(false),
    confirmedFacts: text('confirmed_facts').notNull(),
    crossSourceConnections: text('cross_source_connections').notNull(),
    reasonableInferences: text('reasonable_inferences').notNull(),
    exposedPersonalInfo: text('exposed_personal_info').notNull(),
    speculationOrGaps: text('speculation_or_gaps').notNull(),
    confidenceAndEvidence: text('confidence_and_evidence').notNull(),
    protectiveActions: text('protective_actions').notNull(),
    isDemo: boolean('is_demo').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('observer_reports_user_demo_idx').on(table.userId, table.isDemo),
  ],
);

export const guardianScoreHistory = pgTable(
  'guardian_score_history',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    overallScore: integer('overall_score').notNull(),
    digitalExposure: integer('digital_exposure').notNull(),
    identityProtection: integer('identity_protection').notNull(),
    privacy: integer('privacy').notNull(),
    deviceSecurity: integer('device_security').notNull(),
    onlineSafety: integer('online_safety').notNull(),
    aiThreatAwareness: integer('ai_threat_awareness').notNull(),
    triggerReason: text('trigger_reason').notNull(),
    isDemo: boolean('is_demo').notNull().default(false),
    recordedAt: timestamp('recorded_at').defaultNow().notNull(),
  },
  (table) => [
    index('guardian_score_history_user_demo_idx').on(table.userId, table.isDemo, table.recordedAt),
  ],
);

export const usersRelations = relations(users, ({ many }) => ({
  footprintSubmissions: many(footprintSubmissions),
  footprintDiscoveries: many(footprintDiscoveries),
  identityInferences: many(identityInferences),
  exposureEvents: many(exposureEvents),
  constellationNodes: many(constellationNodes),
  guardianAnalyses: many(guardianAnalyses),
  evidenceVaultItems: many(evidenceVaultItems),
  contentProtectionScans: many(contentProtectionScans),
  privacyChecklistItems: many(privacyChecklistItems),
  observerReports: many(observerReports),
  guardianScoreHistory: many(guardianScoreHistory),
}));

export const footprintSubmissionsRelations = relations(footprintSubmissions, ({ one, many }) => ({
  user: one(users, {
    fields: [footprintSubmissions.userId],
    references: [users.id],
  }),
  discoveries: many(footprintDiscoveries),
  inferences: many(identityInferences),
}));

export const footprintDiscoveriesRelations = relations(footprintDiscoveries, ({ one }) => ({
  user: one(users, {
    fields: [footprintDiscoveries.userId],
    references: [users.id],
  }),
  submission: one(footprintSubmissions, {
    fields: [footprintDiscoveries.submissionId],
    references: [footprintSubmissions.id],
  }),
}));

export const identityInferencesRelations = relations(identityInferences, ({ one }) => ({
  user: one(users, {
    fields: [identityInferences.userId],
    references: [users.id],
  }),
  submission: one(footprintSubmissions, {
    fields: [identityInferences.submissionId],
    references: [footprintSubmissions.id],
  }),
}));

export const exposureEventsRelations = relations(exposureEvents, ({ one }) => ({
  user: one(users, {
    fields: [exposureEvents.userId],
    references: [users.id],
  }),
}));

export const constellationNodesRelations = relations(constellationNodes, ({ one }) => ({
  user: one(users, {
    fields: [constellationNodes.userId],
    references: [users.id],
  }),
}));
