import type {
  ConstellationNode,
  ContentProtectionScan,
  EvidenceVaultItem,
  ExposureEvent,
  FootprintDiscovery,
  FootprintSubmission,
  GuardianAnalysis,
  GuardianRecommendation,
  GuardianScoreBreakdown,
  GuardianScoreSnapshot,
  IdentityInference,
  ObserverReport,
  PrivacyChecklistItem,
  SecurityIndicator,
  WorkspaceMode,
} from '../types/shadow.ts';

export const DEMO_PERSONA = {
  displayName: 'Elena Vance',
  handle: 'evance_bio',
  email: 'elena.vance@example.invalid',
  locationContext: 'Zurich / Alpine Cycling Club (Fictional Demo Persona)',
};

export function createDefaultPrivacyChecklist(isDemo: boolean): Omit<PrivacyChecklistItem, 'id' | 'updatedAt'>[] {
  return [
    {
      itemKey: 'browser-cookies',
      category: 'Browser',
      label: 'Block third-party cross-site tracking cookies in browser settings',
      guidance: 'Prevents ad networks and embedded widgets from correlating visits across unrelated websites.',
      isCompleted: isDemo,
      isDemo,
    },
    {
      itemKey: 'browser-dns',
      category: 'Browser',
      label: 'Enable DNS-over-HTTPS (DoH) and HTTPS-Only Mode',
      guidance: 'Protects domain lookups from passive local network snooping on public Wi-Fi.',
      isCompleted: isDemo,
      isDemo,
    },
    {
      itemKey: 'perm-cam-mic',
      category: 'Permissions',
      label: 'Set browser camera and microphone permissions to "Ask" for all domains',
      guidance: 'Audit granted media permissions quarterly and revoke stale sites.',
      isCompleted: false,
      isDemo,
    },
    {
      itemKey: 'perm-location',
      category: 'Permissions',
      label: 'Disable continuous background geolocation on non-navigation apps',
      guidance: 'Restricts fitness and social apps to "While Using" or approximate city precision.',
      isCompleted: isDemo,
      isDemo,
    },
    {
      itemKey: 'tracker-social',
      category: 'Trackers',
      label: 'Opt out of ad-personalization & third-party tag visibility on public profiles',
      guidance: 'Reduces passive cross-platform profiling and friend-list exposure.',
      isCompleted: false,
      isDemo,
    },
    {
      itemKey: 'cred-mfa',
      category: 'Credentials',
      label: 'Enable app-based or hardware security key MFA on primary email and logins',
      guidance: 'Hardware passkeys or TOTP apps block phishing and credential-stuffing takeovers.',
      isCompleted: isDemo,
      isDemo,
    },
    {
      itemKey: 'cred-manager',
      category: 'Credentials',
      label: 'Use unique generated passphrases per service via a password manager',
      guidance: 'Prevents a single third-party breach from unlocking unrelated accounts.',
      isCompleted: false,
      isDemo,
    },
    {
      itemKey: 'device-lock',
      category: 'Device',
      label: 'Enable full-disk encryption, automatic OS security updates, and screen auto-lock',
      guidance: 'Protects locally cached sessions and offline tokens if a laptop or phone is lost.',
      isCompleted: isDemo,
      isDemo,
    },
  ];
}

export function createDemoSubmissions(): Omit<FootprintSubmission, 'id' | 'createdAt'>[] {
  return [
    {
      label: 'Public GitHub & Portfolio Bio',
      profileUrl: 'https://github.com/evance-demo',
      username: 'evance_bio',
      suppliedContext:
        'Computational design researcher in Zurich. Weekend gravel cyclist with Limmat Velo Club. Speaker at BioCompute Forum 2026. Reachable via evance_bio on forums.',
      webSearchUsed: false,
      isDemo: true,
    },
    {
      label: 'Community Race & Club Roster',
      profileUrl: 'https://example.invalid/limmat-velo/roster',
      username: 'evance_bio',
      suppliedContext:
        'Listed in public 2026 spring gravel challenge results under Elena V., finishing 4th in category near Sihlwald checkpoint.',
      webSearchUsed: false,
      isDemo: true,
    },
  ];
}

export function createDemoDiscoveries(): Omit<FootprintDiscovery, 'id' | 'submissionId'>[] {
  const now = new Date().toISOString();
  return [
    {
      sourceTitle: 'Demo Portfolio Profile Anchor (Fictional Sample)',
      sourceUrl: 'https://example.invalid/evance-demo',
      domain: 'example.invalid',
      retrievedAt: now,
      supportingEvidence: 'Portfolio bio lists handle "evance_bio", city "Zurich", and BioCompute Forum 2026 speaker credit.',
      explanation: 'Demonstrates how a single public biography links occupational specialty, geographic city, and conference calendar.',
      confidence: 'High',
      privacyImplications: 'High signal anchor for tailored conference phishing or cross-account username matching.',
      verificationType: 'user_supplied',
      isDemo: true,
    },
    {
      sourceTitle: 'Demo Cycling Roster Listing (Fictional Sample)',
      sourceUrl: 'https://example.invalid/limmat-velo/roster',
      domain: 'example.invalid',
      retrievedAt: now,
      supportingEvidence: 'Public event table records "Elena V." near Sihlwald checkpoint during spring weekend rides.',
      explanation: 'Shows how community club leaderboards reveal recurring physical corridors even without home addresses.',
      confidence: 'Medium',
      privacyImplications: 'Predictable weekend routine visibility when combined with city-level social handles.',
      verificationType: 'user_supplied',
      isDemo: true,
    },
  ];
}

export function createDemoInferences(): Omit<IdentityInference, 'id' | 'submissionId' | 'createdAt'>[] {
  return [
    {
      twinSection: 'identity',
      exposureCategory: 'Credentials & Handles',
      identifiedInfo: 'Handle "evance_bio" reused across developer portfolio and public cycling forum.',
      potentialInference: 'An observer can correlate technical career history with personal leisure accounts using a single handle query.',
      reasoning: 'Identical handle patterns across unrelated domains make cross-platform identity linking trivial without specialized tools.',
      sourceAttribution: 'User-supplied demo portfolio & forum handle',
      confidence: 'High',
      severity: 'Elevated',
      recommendedAction: 'Use distinct pseudonymous handles for hobbyist forums and professional portfolios.',
      status: 'open',
      isDemo: true,
    },
    {
      twinSection: 'public_locations',
      exposureCategory: 'Location',
      identifiedInfo: 'Frequent mentions of "Zurich" and recurring "Sihlwald checkpoint" weekend route.',
      potentialInference: 'Indicates likely city of residence and predictable Saturday morning outdoor routine windows.',
      reasoning: 'Combining a city-level bio anchor with timestamped club finish logs narrows physical presence to specific local corridors.',
      sourceAttribution: 'Supplied bio + public race roster example',
      confidence: 'High',
      severity: 'Elevated',
      recommendedAction: 'Enable privacy zones on fitness uploads and remove neighborhood-specific race references from public bios.',
      status: 'open',
      isDemo: true,
    },
    {
      twinSection: 'interests',
      exposureCategory: 'Behavioral',
      identifiedInfo: 'Computational design research and gravel cycling.',
      potentialInference: 'High affinity for biotech tooling, precision hardware, and endurance sports communities.',
      reasoning: 'Explicitly stated research specialization and club membership reveal targeted spear-phishing themes (conference invites, gear promos).',
      sourceAttribution: 'Public GitHub & Portfolio Bio (Demo)',
      confidence: 'High',
      severity: 'Low',
      recommendedAction: 'Keep conference speaking announcements high-level and avoid linking personal email addresses to event bios.',
      status: 'open',
      isDemo: true,
    },
    {
      twinSection: 'activities',
      exposureCategory: 'Metadata',
      identifiedInfo: 'Listed speaker appearance at BioCompute Forum 2026.',
      potentialInference: 'Reveals specific travel calendar dates and professional peer clusters.',
      reasoning: 'Public speaker schedules allow social engineers to craft timely impersonation messages referencing conference organizers.',
      sourceAttribution: 'Public GitHub & Portfolio Bio (Demo)',
      confidence: 'Medium',
      severity: 'Moderate',
      recommendedAction: 'Verify conference logistics strictly through official organizer domains rather than inbound direct messages.',
      status: 'open',
      isDemo: true,
    },
    {
      twinSection: 'social_connections',
      exposureCategory: 'Social Graph',
      identifiedInfo: 'Public affiliation with Limmat Velo Club roster.',
      potentialInference: 'Maps close weekend social circle and recurring shared group photos.',
      reasoning: 'Even when your own profile is locked down, club rosters and tagged group photos expose overlapping social ties.',
      sourceAttribution: 'Community Race & Club Roster (Demo)',
      confidence: 'Medium',
      severity: 'Moderate',
      recommendedAction: 'Ask club organizers to list initials only on public leaderboards and review photo-tagging defaults.',
      status: 'open',
      isDemo: true,
    },
    {
      twinSection: 'digital_habits',
      exposureCategory: 'Behavioral',
      identifiedInfo: 'Consistent Friday evening commits and Sunday afternoon forum posts.',
      potentialInference: 'Establishes active timezone (CET/CEST) and typical online availability schedule.',
      reasoning: 'Repeated posting and commit timestamps leak active waking hours even when location fields are omitted.',
      sourceAttribution: 'Demo timestamp pattern analysis',
      confidence: 'Medium',
      severity: 'Low',
      recommendedAction: 'Disable public activity status indicators on community forums.',
      status: 'mitigated',
      isDemo: true,
    },
    {
      twinSection: 'potential_exposure',
      exposureCategory: 'Identity',
      identifiedInfo: 'Publicly listed conference bio combined with unique handle and city.',
      potentialInference: 'Elevated risk of tailored pretexting (fake conference travel changes or club equipment scams).',
      reasoning: 'Three independent data points (profession, city, active hobby) provide enough context for convincing impersonation outreach.',
      sourceAttribution: 'Cross-referenced demo footprint synthesis',
      confidence: 'High',
      severity: 'Critical',
      recommendedAction: 'Separate professional contact aliases from personal handles and audit searchable club listings.',
      status: 'open',
      isDemo: true,
    },
  ];
}

export function createDemoEvents(): Omit<ExposureEvent, 'id'>[] {
  const now = Date.now();
  const hour = 3600 * 1000;
  const day = 24 * hour;
  return [
    {
      title: 'Cross-platform handle correlation detected',
      description: 'The handle "evance_bio" appears in both your technical bio and a public cycling forum profile.',
      category: 'Alert',
      severity: 'Critical',
      source: 'Digital Footprint Analyzer (Demo)',
      reasoning: 'Shared handles allow third parties to merge professional affiliations with recreational routines.',
      recommendedAction: 'Rotate hobby forum username to an unlinked alias.',
      isAlert: true,
      alertStatus: 'unread',
      isDemo: true,
      occurredAt: new Date(now - 3 * hour).toISOString(),
    },
    {
      title: 'Suspicious conference travel pretext flagged in AI Guardian',
      description: 'Demo DM asking to "verify speaker hotel invoice via external form" classified as High Risk scam.',
      category: 'Alert',
      severity: 'Elevated',
      source: 'AI Guardian (Demo)',
      reasoning: 'Combines real public conference schedule with artificial urgency and off-domain credential link.',
      recommendedAction: 'Verify logistics strictly through official conference organizer email.',
      isAlert: true,
      alertStatus: 'unread',
      isDemo: true,
      occurredAt: new Date(now - 8 * hour).toISOString(),
    },
    {
      title: 'Public race roster location overlap',
      description: 'Spring gravel challenge result lists full first name, initial, and Sihlwald checkpoint timing.',
      category: 'Location',
      severity: 'Elevated',
      source: 'Community Roster Sample (Demo)',
      reasoning: 'Predictable recurring route data increases physical routine visibility.',
      recommendedAction: 'Request anonymized bib display on public club pages.',
      isAlert: true,
      alertStatus: 'acknowledged',
      isDemo: true,
      occurredAt: new Date(now - 18 * hour).toISOString(),
    },
    {
      title: 'Pre-share check flagged residential street sign in photo draft',
      description: 'Content Protection detected visible street signage and club badge metadata in sample ride snapshot.',
      category: 'Privacy',
      severity: 'Moderate',
      source: 'Content Protection (Demo)',
      reasoning: 'Unblurred local street markers allow direct neighborhood triangulation.',
      recommendedAction: 'Crop street sign edge and strip EXIF metadata before posting.',
      isAlert: false,
      alertStatus: 'acknowledged',
      isDemo: true,
      occurredAt: new Date(now - 2 * day).toISOString(),
    },
    {
      title: 'Community forum active-status hardened',
      description: 'Online presence indicator switched off in simulated privacy baseline.',
      category: 'Privacy',
      severity: 'Low',
      source: 'Privacy Center (Demo)',
      reasoning: 'Reduces passive observation of active timezone and daily schedule.',
      recommendedAction: 'Keep activity status hidden across secondary accounts.',
      isAlert: false,
      alertStatus: 'resolved',
      isDemo: true,
      occurredAt: new Date(now - 6 * day).toISOString(),
    },
  ];
}

export function createDemoConstellation(): Omit<ConstellationNode, 'id'>[] {
  return [
    {
      name: 'Maya Lin',
      category: 'Friends',
      relationshipRole: 'Close Friend & Travel Peer',
      sharedDataTypes: 'Weekend trip photos, location tags, shared albums',
      exposureLevel: 'High',
      visibilitySetting: 'Public',
      reasoning: 'Publicly tagged travel albums reveal joint itineraries and frequent neighborhood hangouts.',
      sourceModule: 'user_curated',
      verificationType: 'user_supplied',
      confidence: 'Medium',
      sourceUrl: null,
      isDemo: true,
    },
    {
      name: 'Daniel Vance',
      category: 'Family',
      relationshipRole: 'Sibling',
      sharedDataTypes: 'Family surname, holiday check-ins',
      exposureLevel: 'Moderate',
      visibilitySetting: 'Friends-Only',
      reasoning: 'Shared family surname plus occasional holiday tags can confirm kinship links.',
      sourceModule: 'user_curated',
      verificationType: 'user_supplied',
      confidence: 'High',
      sourceUrl: null,
      isDemo: true,
    },
    {
      name: 'ETH Design Lab Alumni',
      category: 'School',
      relationshipRole: 'Graduate Cohort Group',
      sharedDataTypes: 'Graduation year, research thesis, cohort directory',
      exposureLevel: 'Moderate',
      visibilitySetting: 'Public',
      reasoning: 'Public alumni directories expose academic timeline and advisor network.',
      sourceModule: 'footprint_discovery',
      verificationType: 'ai_inference',
      confidence: 'Medium',
      sourceUrl: null,
      isDemo: true,
    },
    {
      name: 'Limmat Velo Club',
      category: 'Sports',
      relationshipRole: 'Weekend Cycling Group',
      sharedDataTypes: 'Route maps, Saturday start times, roster listing',
      exposureLevel: 'High',
      visibilitySetting: 'Public',
      reasoning: 'Predictable Saturday routes and public finish tables reveal physical routine patterns.',
      sourceModule: 'footprint_discovery',
      verificationType: 'user_supplied',
      confidence: 'High',
      sourceUrl: 'https://example.invalid/limmat-velo/roster',
      isDemo: true,
    },
    {
      name: 'BioCompute Forum',
      category: 'Organizations',
      relationshipRole: 'Annual Research Symposium',
      sharedDataTypes: 'Speaker biography, work affiliation, talk abstract',
      exposureLevel: 'Moderate',
      visibilitySetting: 'Public',
      reasoning: 'Provides rich context for targeted professional pretexting and spoofed invites.',
      sourceModule: 'footprint_discovery',
      verificationType: 'user_supplied',
      confidence: 'High',
      sourceUrl: 'https://github.com/evance-demo',
      isDemo: true,
    },
    {
      name: 'OpenHardware Collective',
      category: 'Online Communities',
      relationshipRole: 'Technical Discussion Forum',
      sharedDataTypes: 'Username "evance_bio", commit timestamps, hardware interests',
      exposureLevel: 'High',
      visibilitySetting: 'Public',
      reasoning: 'Reusing the same handle links pseudonymous hobby posts back to your real identity.',
      sourceModule: 'footprint_discovery',
      verificationType: 'ai_inference',
      confidence: 'High',
      sourceUrl: null,
      isDemo: true,
    },
    {
      name: 'Clara Hoffman',
      category: 'Friends',
      relationshipRole: 'Former Studio Colleague',
      sharedDataTypes: 'Endorsements, project credits',
      exposureLevel: 'Low',
      visibilitySetting: 'Friends-Only',
      reasoning: 'Limited to professional endorsements with minimal personal location overlap.',
      sourceModule: 'user_curated',
      verificationType: 'user_supplied',
      confidence: 'Medium',
      sourceUrl: null,
      isDemo: true,
    },
    {
      name: 'Alpine Trail Runners',
      category: 'Sports',
      relationshipRole: 'Seasonal Trail Group',
      sharedDataTypes: 'Event registration initials',
      exposureLevel: 'Low',
      visibilitySetting: 'Private',
      reasoning: 'Roster is private to verified members, limiting external data harvesting.',
      sourceModule: 'user_curated',
      verificationType: 'user_supplied',
      confidence: 'Medium',
      sourceUrl: null,
      isDemo: true,
    },
  ];
}

export function createDemoGuardianAnalyses(): Omit<GuardianAnalysis, 'id' | 'createdAt'>[] {
  return [
    {
      category: 'Scams',
      analysisMode: 'safety',
      inputSummary: 'Unsolicited conference travel reimbursement verification DM',
      submittedText:
        'Hi Elena, BioCompute Travel Desk here — your speaker stipend expires in 2 hours. Confirm your passport number and bank routing at biocompute-refund-verify.example.invalid right away.',
      overallAssessment:
        'This message exhibits strong characteristics of an urgent pretext phishing lure exploiting your publicly listed conference appearance.',
      riskClassification: 'High Risk',
      warningSigns: [
        'Artificial 2-hour deadline pressure to bypass verification',
        'Requests sensitive financial routing and passport identification over a direct message',
        'Uses an unverified external lookalike domain rather than the official organizer domain',
      ],
      supportingEvidence: [
        '"expires in 2 hours" — classic urgency framing',
        '"Confirm your passport number and bank routing" — high-sensitivity solicitation',
        '"biocompute-refund-verify.example.invalid" — mismatched domain pattern',
      ],
      reasoning:
        'Public speaker rosters tell scammers which conferences you attend. Legitimate travel desks do not collect passport numbers or banking details via urgent unverified third-party links.',
      confidenceAndLimitations:
        'High confidence in risk indicators based on the submitted text alone. Domain ownership is not live-queried beyond inspecting the supplied domain string.',
      recommendedNextSteps: [
        'Do not click the link or share identification or banking numbers.',
        'Contact BioCompute Forum organizers directly via their published official website.',
        'Save a screenshot of the sender profile in the Evidence Vault if impersonation continues.',
      ],
      isDemo: true,
    },
    {
      category: 'Online Safety',
      analysisMode: 'trust',
      inputSummary: 'Routine study-group schedule check-in message',
      submittedText:
        'Hey Elena, are you still bringing your notes to Thursday lab review at 3pm? Let me know if you want me to book the quiet room.',
      overallAssessment:
        'No manipulative, coercive, or deceptive indicators detected in this message. It reads as ordinary peer coordination.',
      riskClassification: 'Safe',
      warningSigns: [],
      supportingEvidence: [
        'Context aligns with normal academic scheduling without financial or credential requests',
        'No external links, secrecy demands, or artificial urgency',
      ],
      reasoning:
        'SHADOW calibrates risk levels carefully so benign everyday messages are not misclassified as threats.',
      confidenceAndLimitations:
        'High confidence based strictly on the message text; verify the sender identity normally if the account itself is unfamiliar.',
      recommendedNextSteps: [
        'Reply normally through your established lab or peer channel.',
      ],
      isDemo: true,
    },
  ];
}

export function createDemoEvidenceVault(): Omit<EvidenceVaultItem, 'id' | 'createdAt' | 'hasAttachment'>[] {
  const day = 24 * 3600 * 1000;
  return [
    {
      title: 'Spoofed Conference Travel DM Log',
      category: 'Scams',
      incidentDate: new Date(Date.now() - 1 * day).toISOString(),
      description:
        'Captured message from unverified account claiming to be BioCompute Travel Desk asking for passport details and banking routing within 2 hours.',
      aiSummary:
        'Urgent pretext phishing attempt leveraging public BioCompute Forum speaker listing and lookalike refund URL.',
      attachmentName: null,
      attachmentMime: null,
      attachmentSize: null,
      isDemo: true,
    },
    {
      title: 'Duplicate Forum Handle Impersonation Note',
      category: 'Impersonation',
      incidentDate: new Date(Date.now() - 4 * day).toISOString(),
      description:
        'Lookalike handle "evance_bio_" spotted posting gear giveaway links in regional cycling discussion thread.',
      aiSummary:
        'Minor character-substitution impersonation attempting to exploit club trust; documented for moderator report.',
      attachmentName: null,
      attachmentMime: null,
      attachmentSize: null,
      isDemo: true,
    },
  ];
}

export function createDemoContentScans(): Omit<ContentProtectionScan, 'id' | 'createdAt' | 'hasFile'>[] {
  return [
    {
      title: 'Weekend Ride Photo Caption & Metadata Check (Demo)',
      inputType: 'text',
      fileName: null,
      mimeType: null,
      fileSize: null,
      extractedTextSummary:
        'Draft caption: "Early morning loop past Sihlwald Gate 4 before heading back to my flat near Wiedikon Station! Bib #412."',
      sensitivePiiFindings: [
        'Specific residential transit anchor ("flat near Wiedikon Station") narrows home neighborhood',
        'Exact trail gate + race bib number (#412) links anonymous image to public roster identity',
      ],
      manipulationIndicators: [
        'No synthetic text or deceptive framing detected in user-authored caption.',
      ],
      privacyRiskExplanation:
        'Combining a home neighborhood reference with a searchable bib number lets any public viewer tie your physical routine to your full roster profile.',
      preShareRecommendations: [
        'Replace "flat near Wiedikon Station" with a broader city or omit residence proximity.',
        'Avoid posting readable bib numbers alongside recurring morning schedule timestamps.',
        'Strip camera EXIF GPS metadata prior to upload.',
      ],
      confidenceAndLimitations:
        'High confidence on text-level location exposure. Image EXIF metadata inspection requires uploading the image file directly.',
      biometricConsentGranted: false,
      isDemo: true,
    },
    {
      title: 'Biometric & Image Exposure Baseline (Demo)',
      inputType: 'biometric_reference',
      fileName: null,
      mimeType: null,
      fileSize: null,
      extractedTextSummary:
        'Demo baseline showing how SHADOW evaluates portrait reusability risk (glasses, uniform lighting, public conference headshots) strictly on consented reference uploads.',
      sensitivePiiFindings: [
        'Consistent public speaker headshots across GitHub and conference sites increase reverse-image linkability.',
      ],
      manipulationIndicators: [
        'No live web-wide facial recognition or external biometric scraping is performed.',
      ],
      privacyRiskExplanation:
        'Reusing the identical portrait photo across professional and personal accounts enables simple reverse-image correlation without any biometric database.',
      preShareRecommendations: [
        'Use distinct profile avatars between public technical sites and personal social accounts.',
        'Enable tag review and limit high-resolution portrait downloads where platform controls allow.',
      ],
      confidenceAndLimitations:
        'DEMO INTERFACE BASELINE: SHADOW does not scan external websites or facial-recognition databases.',
      biometricConsentGranted: false,
      isDemo: true,
    },
  ];
}

export function createDemoObserverReport(): Omit<ObserverReport, 'id' | 'createdAt'> {
  return {
    summary:
      'Based strictly on the Demo Persona public portfolio, club roster, and constellation ties, an independent researcher can link Elena’s professional computational design work in Zurich directly to her Saturday gravel cycling routine and upcoming BioCompute Forum attendance.',
    insufficientData: false,
    confirmedFacts: [
      'Works as a computational design researcher referencing Zurich in public bio text.',
      'Uses the handle "evance_bio" on both technical portfolio and discussion forums.',
      'Listed as a 2026 speaker at BioCompute Forum and participant in Limmat Velo Club spring gravel results.',
    ],
    crossSourceConnections: [
      'Identical handle "evance_bio" bridges technical open-source activity with recreational cycling forum posts.',
      'Portfolio bio + BioCompute schedule + Limmat Velo roster establish overlapping geographic presence in Zurich and Sihlwald.',
    ],
    reasonableInferences: [
      'Active in CET/CEST timezone based on Friday/Sunday commit and posting cadence.',
      'Likely receptive to outreach referencing BioCompute speaker logistics or endurance cycling gear.',
    ],
    exposedPersonalInfo: [
      'City of residence (Zurich) and recurring weekend corridor (Sihlwald checkpoint)',
      'Cross-platform handle linkage ("evance_bio")',
      'Peer connections via public group albums and alumni directories',
    ],
    speculationOrGaps:
      'Exact street address, private email credentials, employer contract details, and private direct messages cannot be determined from these public items.',
    confidenceAndEvidence:
      'High confidence on handle linkage and city/event anchors (directly stated in supplied demo texts). Medium confidence on weekly routine predictions (inferred from two seasonal entries).',
    protectiveActions: [
      'Retire "evance_bio" on hobby forums and adopt an unlinked pseudonymous handle.',
      'Request initial-only listing on public cycling club rosters.',
      'Keep BioCompute travel logistics strictly inside verified organizer email channels.',
    ],
    isDemo: true,
  };
}

export function createDemoScoreHistory(): Array<Omit<GuardianScoreSnapshot, 'id'>> {
  const day = 24 * 3600 * 1000;
  return [
    {
      overallScore: 68,
      digitalExposure: 61,
      identityProtection: 64,
      privacy: 66,
      deviceSecurity: 70,
      onlineSafety: 74,
      aiThreatAwareness: 76,
      triggerReason: 'Initial Demo Baseline Snapshot',
      isDemo: true,
      recordedAt: new Date(Date.now() - 10 * day).toISOString(),
    },
    {
      overallScore: 71,
      digitalExposure: 64,
      identityProtection: 68,
      privacy: 70,
      deviceSecurity: 75,
      onlineSafety: 75,
      aiThreatAwareness: 78,
      triggerReason: 'Privacy Center browser & MFA checklist items completed',
      isDemo: true,
      recordedAt: new Date(Date.now() - 5 * day).toISOString(),
    },
    {
      overallScore: 73,
      digitalExposure: 66,
      identityProtection: 70,
      privacy: 70,
      deviceSecurity: 79,
      onlineSafety: 78,
      aiThreatAwareness: 81,
      triggerReason: 'Forum active-status mitigated & Content pre-share scan logged',
      isDemo: true,
      recordedAt: new Date(Date.now() - 1 * day).toISOString(),
    },
  ];
}

export function computeGuardianScore(params: {
  mode: WorkspaceMode;
  inferences: IdentityInference[];
  events: ExposureEvent[];
  constellation: ConstellationNode[];
  guardianAnalyses: GuardianAnalysis[];
  contentScans: ContentProtectionScan[];
  checklist: PrivacyChecklistItem[];
  hasConsent: boolean;
}): GuardianScoreBreakdown {
  const {
    mode,
    inferences,
    events,
    constellation,
    guardianAnalyses,
    contentScans,
    checklist,
    hasConsent,
  } = params;

  const openInferences = inferences.filter((item) => item.status === 'open');
  const mitigatedInferences = inferences.filter((item) => item.status === 'mitigated');
  const unreadAlerts = events.filter((e) => e.isAlert && e.alertStatus === 'unread');
  const highExposureNodes = constellation.filter(
    (n) => n.exposureLevel === 'High' && n.visibilitySetting === 'Public',
  );

  const highRiskGuardian = guardianAnalyses.filter(
    (g) => g.riskClassification === 'High Risk' || g.riskClassification === 'Critical Threat',
  );
  const completedChecklist = checklist.filter((c) => c.isCompleted).length;
  const totalChecklist = checklist.length || 8;
  const checklistRatio = completedChecklist / totalChecklist;

  const totalPiiFindings = contentScans.reduce(
    (acc, scan) => acc + scan.sensitivePiiFindings.length,
    0,
  );

  const severityPenalty = openInferences.reduce((sum, item) => {
    if (item.severity === 'Critical') return sum + 13;
    if (item.severity === 'Elevated') return sum + 8;
    if (item.severity === 'Moderate') return sum + 4;
    return sum + 2;
  }, 0);

  const mitigationBonus = Math.min(14, mitigatedInferences.length * 4);
  const alertPenalty = unreadAlerts.length * 4;
  const constellationPenalty = highExposureNodes.length * 5;

  const hasUserData =
    inferences.length > 0 ||
    events.length > 0 ||
    constellation.length > 0 ||
    guardianAnalyses.length > 0 ||
    contentScans.length > 0;

  const digitalExposure = hasUserData
    ? Math.max(28, Math.min(96, 92 - severityPenalty + mitigationBonus))
    : 85;

  const identityProtection = hasUserData
    ? Math.max(
        32,
        Math.min(
          96,
          89 -
            alertPenalty -
            openInferences.filter(
              (i) => i.exposureCategory === 'Credentials & Handles' || i.exposureCategory === 'Identity',
            ).length *
              7,
        ),
      )
    : 82;

  const privacy = hasUserData
    ? Math.max(30, Math.min(96, 86 - constellationPenalty + Math.round(checklistRatio * 8) - (hasConsent ? 0 : 4)))
    : Math.min(92, 74 + Math.round(checklistRatio * 14));

  const deviceSecurity = Math.max(52, Math.min(96, 62 + Math.round(checklistRatio * 30)));

  const onlineSafety = Math.max(
    38,
    Math.min(
      96,
      86 -
        unreadAlerts.length * 3 -
        highRiskGuardian.length * 5 +
        Math.min(8, guardianAnalyses.length * 2),
    ),
  );

  const aiThreatAwareness = Math.max(
    55,
    Math.min(
      96,
      70 +
        Math.min(12, contentScans.length * 4) +
        Math.min(8, guardianAnalyses.length * 3) +
        (hasConsent ? 4 : 0) -
        Math.min(8, Math.floor(totalPiiFindings / 3)),
    ),
  );

  const overallScore = Math.round(
    digitalExposure * 0.24 +
      identityProtection * 0.22 +
      privacy * 0.2 +
      deviceSecurity * 0.12 +
      onlineSafety * 0.12 +
      aiThreatAwareness * 0.1,
  );

  const statusLabel =
    overallScore >= 82
      ? 'Resilient Posture'
      : overallScore >= 65
        ? 'Moderate Exposure'
        : 'Elevated Exposure';

  const indicators: SecurityIndicator[] = [
    {
      key: 'digitalExposure',
      label: 'Digital Exposure',
      score: digitalExposure,
      status: digitalExposure >= 75 ? 'Strong' : digitalExposure >= 55 ? 'Moderate' : 'Needs Attention',
      explanation: hasUserData
        ? `Derived from ${openInferences.length} open and ${mitigatedInferences.length} mitigated footprint inferences across submitted context.`
        : 'Clean baseline ready for your first Digital Footprint analysis.',
      basis: mode === 'demo' ? 'Simulated Baseline' : 'User-Supplied',
    },
    {
      key: 'identityProtection',
      label: 'Identity Protection',
      score: identityProtection,
      status: identityProtection >= 75 ? 'Strong' : identityProtection >= 55 ? 'Moderate' : 'Needs Attention',
      explanation: `Reflects handle reuse, public bio correlation risk, and ${unreadAlerts.length} unresolved exposure alerts.`,
      basis: mode === 'demo' ? 'Simulated Baseline' : 'Measured',
    },
    {
      key: 'privacy',
      label: 'Privacy',
      score: privacy,
      status: privacy >= 75 ? 'Strong' : privacy >= 55 ? 'Moderate' : 'Needs Attention',
      explanation: `Combines ${highExposureNodes.length} high-exposure public constellation ties with ${completedChecklist}/${totalChecklist} Privacy Center controls.`,
      basis: mode === 'demo' ? 'Simulated Baseline' : 'Measured',
    },
    {
      key: 'deviceSecurity',
      label: 'Device Security',
      score: deviceSecurity,
      status: deviceSecurity >= 75 ? 'Strong' : deviceSecurity >= 55 ? 'Moderate' : 'Needs Attention',
      explanation: `Calculated from ${completedChecklist}/${totalChecklist} completed browser, permission, credential, and device hygiene items in Privacy Center.`,
      basis: 'User-Supplied',
    },
    {
      key: 'onlineSafety',
      label: 'Online Safety',
      score: onlineSafety,
      status: onlineSafety >= 75 ? 'Strong' : onlineSafety >= 55 ? 'Moderate' : 'Needs Attention',
      explanation: `Factors in ${guardianAnalyses.length} AI Guardian safety evaluations (${highRiskGuardian.length} high-risk) and ${unreadAlerts.length} open alerts.`,
      basis: mode === 'demo' ? 'Simulated Baseline' : 'Measured',
    },
    {
      key: 'aiThreatAwareness',
      label: 'AI Threat Awareness',
      score: aiThreatAwareness,
      status: aiThreatAwareness >= 75 ? 'Strong' : 'Moderate',
      explanation: `Reflects ${contentScans.length} Content Protection pre-share & media integrity scans and active Guardian threat awareness.`,
      basis: mode === 'demo' ? 'Simulated Baseline' : 'Measured',
    },
  ];

  const strengths: string[] = indicators
    .filter((i) => i.score >= 76)
    .map((i) => `${i.label} (${i.score}/100): ${i.explanation}`);

  const weaknesses: string[] = indicators
    .filter((i) => i.score < 76)
    .map((i) => `${i.label} (${i.score}/100): ${i.explanation}`);

  const recommendations: GuardianRecommendation[] = [];

  if (openInferences.some((i) => i.exposureCategory === 'Credentials & Handles')) {
    recommendations.push({
      id: 'rec-handles',
      title: 'Decouple reused public usernames',
      rationale: 'Separate technical handles from recreational forum aliases to stop trivial cross-platform linking.',
      impactPoints: 8,
      targetSection: 'digital-identity',
      priority: 'High',
    });
  }

  if (highExposureNodes.length > 0) {
    recommendations.push({
      id: 'rec-constellation',
      title: `Tighten ${highExposureNodes.length} public constellation ties`,
      rationale: 'Public tags from sports clubs and close friends expose predictable weekend routines.',
      impactPoints: 6,
      targetSection: 'privacy-constellation',
      priority: 'High',
    });
  }

  if (completedChecklist < totalChecklist) {
    recommendations.push({
      id: 'rec-checklist',
      title: `Complete remaining ${totalChecklist - completedChecklist} Privacy Center safeguards`,
      rationale: 'Hardening browser permissions, MFA, and password hygiene directly strengthens Device Security and Privacy.',
      impactPoints: 5,
      targetSection: 'privacy-center',
      priority: 'Medium',
    });
  }

  if (unreadAlerts.length > 0) {
    recommendations.push({
      id: 'rec-alerts',
      title: `Review ${unreadAlerts.length} unresolved exposure alerts`,
      rationale: 'Triaging active alerts updates your Digital Twin posture and clears resolved threats.',
      impactPoints: 5,
      targetSection: 'exposure-timeline',
      priority: 'Medium',
    });
  }

  if (recommendations.length === 0) {
    recommendations.push({
      id: 'rec-analyze',
      title: 'Run a fresh Digital Footprint or Content check',
      rationale: 'Analyze a public profile or pre-share image to keep your Digital Twin and Observer Simulation current.',
      impactPoints: 4,
      targetSection: 'digital-identity',
      priority: 'Medium',
    });
  }

  const topOpen = openInferences[0];
  const briefing = {
    headline:
      unreadAlerts.length > 0
        ? `${unreadAlerts.length} exposure ${unreadAlerts.length === 1 ? 'signal needs' : 'signals need'} your review today`
        : 'Your mapped identity posture is steady',
    summary: topOpen
      ? `Primary driver: ${topOpen.identifiedInfo} Addressing open Digital Twin items and Privacy Center controls directly strengthens your score.`
      : 'No unresolved footprint inferences are currently flagged. Use Digital Identity, AI Guardian, or Content Protection to keep monitoring.',
    keyDriver: topOpen
      ? `${topOpen.exposureCategory} · ${topOpen.confidence} confidence`
      : `${completedChecklist}/${totalChecklist} Privacy controls active`,
    generatedLabel: mode === 'demo' ? 'DEMO BRIEFING · Fictional dataset' : 'LIVE POSTURE BRIEFING',
  };

  return {
    overallScore,
    statusLabel,
    explanation:
      'Weighted composite of Digital Exposure (24%), Identity Protection (22%), Privacy (20%), Device Security (12%), Online Safety (12%), and AI Threat Awareness (10%). Every change logs to your score history.',
    indicators,
    strengths,
    weaknesses,
    briefing,
    recommendations,
  };
}
