export type NavSection =
  | 'overview'
  | 'digital-identity'
  | 'ai-guardian'
  | 'content-protection'
  | 'privacy-center'
  | 'exposure-timeline'
  | 'privacy-constellation'
  | 'settings';

export type WorkspaceMode = 'demo' | 'personal';

export type TwinSection =
  | 'identity'
  | 'interests'
  | 'activities'
  | 'social_connections'
  | 'public_locations'
  | 'digital_habits'
  | 'potential_exposure';

export type ExposureCategory =
  | 'Identity'
  | 'Location'
  | 'Social Graph'
  | 'Metadata'
  | 'Credentials & Handles'
  | 'Behavioral';

export type ConfidenceLevel = 'High' | 'Medium' | 'Low';
export type SeverityLevel = 'Critical' | 'Elevated' | 'Moderate' | 'Low' | 'Info';

export type GuardianCategory =
  | 'Bullying'
  | 'Manipulation'
  | 'Grooming Indicators'
  | 'Scams'
  | 'Impersonation'
  | 'Identity Theft'
  | 'Suspicious Recruitment'
  | 'Online Safety';

export type RiskClassification =
  | 'Safe'
  | 'Low Risk'
  | 'Moderate Concern'
  | 'High Risk'
  | 'Critical Threat';

export interface ShadowUserProfile {
  id: number;
  uid: string;
  email: string;
  displayName: string | null;
  photoUrl: string | null;
  workspaceMode: WorkspaceMode;
  consentFootprintAnalysis: boolean;
  consentWebSearch: boolean;
  consentBiometricExposure: boolean;
  retentionDays: number;
  createdAt: string;
}

export interface FootprintSubmission {
  id: number;
  label: string;
  profileUrl: string | null;
  username: string | null;
  suppliedContext: string;
  webSearchUsed: boolean;
  isDemo: boolean;
  createdAt: string;
}

export interface FootprintDiscovery {
  id: number;
  submissionId: number | null;
  sourceTitle: string;
  sourceUrl: string | null;
  domain: string;
  retrievedAt: string;
  supportingEvidence: string;
  explanation: string;
  confidence: ConfidenceLevel;
  privacyImplications: string;
  verificationType: 'grounded_web' | 'user_supplied' | 'ai_inference';
  isDemo: boolean;
}

export interface IdentityInference {
  id: number;
  submissionId: number | null;
  twinSection: TwinSection;
  exposureCategory: ExposureCategory;
  identifiedInfo: string;
  potentialInference: string;
  reasoning: string;
  sourceAttribution: string;
  confidence: ConfidenceLevel;
  severity: 'Critical' | 'Elevated' | 'Moderate' | 'Low';
  recommendedAction: string;
  status: 'open' | 'mitigated' | 'dismissed';
  isDemo: boolean;
  createdAt: string;
}

export interface ExposureEvent {
  id: number;
  title: string;
  description: string;
  category: 'Footprint' | 'Identity' | 'Location' | 'Social Graph' | 'Privacy' | 'Alert';
  severity: SeverityLevel;
  source: string;
  reasoning: string;
  recommendedAction: string;
  isAlert: boolean;
  alertStatus: 'unread' | 'acknowledged' | 'resolved';
  isDemo: boolean;
  occurredAt: string;
}

export type ConstellationCategory =
  | 'Friends'
  | 'Family'
  | 'School'
  | 'Sports'
  | 'Organizations'
  | 'Online Communities';

export interface ConstellationNode {
  id: number;
  name: string;
  category: ConstellationCategory;
  relationshipRole: string;
  sharedDataTypes: string;
  exposureLevel: 'High' | 'Moderate' | 'Low';
  visibilitySetting: 'Public' | 'Friends-Only' | 'Private';
  reasoning: string;
  sourceModule: 'user_curated' | 'footprint_discovery' | 'guardian_ai' | 'content_protection';
  verificationType: 'grounded_web' | 'user_supplied' | 'ai_inference';
  confidence: ConfidenceLevel;
  sourceUrl: string | null;
  isDemo: boolean;
}

export interface GuardianAnalysis {
  id: number;
  category: GuardianCategory;
  analysisMode: 'safety' | 'trust';
  inputSummary: string;
  submittedText: string;
  overallAssessment: string;
  riskClassification: RiskClassification;
  warningSigns: string[];
  supportingEvidence: string[];
  reasoning: string;
  confidenceAndLimitations: string;
  recommendedNextSteps: string[];
  isDemo: boolean;
  createdAt: string;
}

export interface EvidenceVaultItem {
  id: number;
  title: string;
  category: string;
  incidentDate: string;
  description: string;
  aiSummary: string;
  attachmentName: string | null;
  attachmentMime: string | null;
  attachmentSize: number | null;
  hasAttachment: boolean;
  isDemo: boolean;
  createdAt: string;
}

export interface ContentProtectionScan {
  id: number;
  title: string;
  inputType: 'text' | 'image' | 'screenshot' | 'document' | 'biometric_reference';
  fileName: string | null;
  mimeType: string | null;
  fileSize: number | null;
  hasFile: boolean;
  extractedTextSummary: string;
  sensitivePiiFindings: string[];
  manipulationIndicators: string[];
  privacyRiskExplanation: string;
  preShareRecommendations: string[];
  confidenceAndLimitations: string;
  biometricConsentGranted: boolean;
  isDemo: boolean;
  createdAt: string;
}

export interface PrivacyChecklistItem {
  id: number;
  itemKey: string;
  category: 'Browser' | 'Permissions' | 'Trackers' | 'Credentials' | 'Device';
  label: string;
  guidance: string;
  isCompleted: boolean;
  isDemo: boolean;
  updatedAt: string;
}

export interface ObserverReport {
  id: number;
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
  createdAt: string;
}

export interface GuardianScoreSnapshot {
  id: number;
  overallScore: number;
  digitalExposure: number;
  identityProtection: number;
  privacy: number;
  deviceSecurity: number;
  onlineSafety: number;
  aiThreatAwareness: number;
  triggerReason: string;
  isDemo: boolean;
  recordedAt: string;
}

export interface BreachCheckResult {
  configured: boolean;
  email: string;
  breaches: Array<{
    name: string;
    domain: string;
    breachDate: string;
    dataClasses: string[];
    description: string;
  }>;
  message: string;
}

export interface SecurityIndicator {
  key:
    | 'digitalExposure'
    | 'identityProtection'
    | 'privacy'
    | 'deviceSecurity'
    | 'onlineSafety'
    | 'aiThreatAwareness';
  label: string;
  score: number;
  status: 'Strong' | 'Moderate' | 'Needs Attention';
  explanation: string;
  basis: 'Measured' | 'Simulated Baseline' | 'User-Supplied';
}

export interface GuardianRecommendation {
  id: string;
  title: string;
  rationale: string;
  impactPoints: number;
  targetSection: NavSection;
  priority: 'High' | 'Medium' | 'Low';
}

export interface GuardianScoreBreakdown {
  overallScore: number;
  statusLabel: string;
  explanation: string;
  indicators: SecurityIndicator[];
  strengths: string[];
  weaknesses: string[];
  briefing: {
    headline: string;
    summary: string;
    keyDriver: string;
    generatedLabel: string;
  };
  recommendations: GuardianRecommendation[];
}

export interface ShadowWorkspaceData {
  mode: WorkspaceMode;
  isDemoData: boolean;
  profile: ShadowUserProfile | null;
  submissions: FootprintSubmission[];
  discoveries: FootprintDiscovery[];
  inferences: IdentityInference[];
  events: ExposureEvent[];
  constellation: ConstellationNode[];
  guardianAnalyses: GuardianAnalysis[];
  evidenceVault: EvidenceVaultItem[];
  contentScans: ContentProtectionScan[];
  privacyChecklist: PrivacyChecklistItem[];
  observerReports: ObserverReport[];
  scoreHistory: GuardianScoreSnapshot[];
  scorecard: GuardianScoreBreakdown;
  hibpConfigured: boolean;
}
