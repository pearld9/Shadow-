import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  createConstellationNode,
  createVaultItem,
  deleteConstellationNode,
  deleteContentScan,
  deleteFootprintSubmission,
  deleteGuardianAnalysis,
  deletePersonalDataForUser,
  deleteUserAccount,
  deleteVaultItem,
  getContentFileForUser,
  getVaultAttachmentForUser,
  getWorkspaceForUser,
  resetDemoDataForUser,
  saveContentProtectionScan,
  saveFootprintAnalysis,
  saveGuardianAnalysis,
  saveObserverReport,
  toggleChecklistItem,
  updateConstellationNodeVisibility,
  updateEventAlertStatus,
  updateInferenceStatus,
  updateUserSettings,
} from './src/db/queries.ts';
import {
  AiServiceError,
  analyzeContentProtectionWithAI,
  analyzeDigitalFootprintWithAI,
  analyzeGuardianSubmissionWithAI,
  generateObserverSimulationWithAI,
} from './src/lib/ai.ts';
import type { GuardianCategory, WorkspaceMode } from './src/types/shadow.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;
const isProd = process.env.NODE_ENV === 'production';

app.set('trust proxy', 1);
app.disable('x-powered-by');

// Allow up to 8mb JSON bodies specifically on multimodal upload endpoints, 256kb everywhere else
const uploadJsonParser = express.json({ limit: '8mb' });
app.use('/api/shadow/guardian/analyze', uploadJsonParser);
app.use('/api/shadow/vault', uploadJsonParser);
app.use('/api/shadow/content/analyze', uploadJsonParser);
app.use(express.json({ limit: '256kb' }));

// Security headers (preserve iframe embed compatibility for AI Studio Preview)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (isProd) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
});

function getAllowedOrigins(req: Request): Set<string> {
  const allowed = new Set<string>();
  const host = req.get('x-forwarded-host') || req.get('host');
  const proto = req.get('x-forwarded-proto') || req.protocol || 'https';
  if (host) {
    allowed.add(`${proto}://${host}`);
    allowed.add(`https://${host}`);
    if (!isProd) {
      allowed.add(`http://${host}`);
    }
  }
  const appUrl = process.env.APP_URL?.trim();
  if (appUrl) {
    try {
      allowed.add(new URL(appUrl).origin);
    } catch {
      // Ignore malformed placeholder
    }
  }
  return allowed;
}

app.use('/api', (req, res, next) => {
  const origin = req.get('origin');
  if (origin) {
    const allowed = getAllowedOrigins(req);
    if (!allowed.has(origin)) {
      res.status(403).json({ error: 'Forbidden: Cross-origin request denied.' });
      return;
    }
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  }
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
});

const apiBuckets = new Map<string, number[]>();
const aiBuckets = new Map<string, number[]>();

function checkRateLimit(
  buckets: Map<string, number[]>,
  key: string,
  maxRequests: number,
  windowMs: number,
): boolean {
  const now = Date.now();
  const cutoff = now - windowMs;
  const timestamps = (buckets.get(key) ?? []).filter((t) => t > cutoff);
  if (timestamps.length >= maxRequests) {
    buckets.set(key, timestamps);
    return false;
  }
  timestamps.push(now);
  buckets.set(key, timestamps);
  if (buckets.size > 5000) {
    for (const [k, v] of buckets.entries()) {
      if (v.every((t) => t <= cutoff)) buckets.delete(k);
    }
  }
  return true;
}

app.use('/api', (req, res, next) => {
  const ip = req.ip || 'unknown';
  if (!checkRateLimit(apiBuckets, ip, 120, 60_000)) {
    res.status(429).json({ error: 'Too many requests. Please slow down and try again.' });
    return;
  }
  next();
});

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function getSafeUserEmail(req: AuthRequest): string {
  return req.user?.email?.trim() || `user-${req.user!.uid.slice(0, 8)}@shadow.local`;
}

const ALLOWED_UPLOAD_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/pdf',
  'text/plain',
]);
const MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // 4 MB decoded limit

function validateUploadedFile(raw: unknown): {
  fileName: string;
  mimeType: string;
  base64Data: string;
  byteSize: number;
} | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as { fileName?: unknown; mimeType?: unknown; base64Data?: unknown };
  const fileName =
    typeof obj.fileName === 'string'
      ? obj.fileName.replace(/[^\w.\- ()]/g, '_').slice(0, 120)
      : 'upload';
  let mimeType = typeof obj.mimeType === 'string' ? obj.mimeType.trim().toLowerCase() : '';
  if (mimeType === 'image/jpg') {
    mimeType = 'image/jpeg';
  }
  let base64Data = typeof obj.base64Data === 'string' ? obj.base64Data.trim() : '';

  if (!ALLOWED_UPLOAD_MIMES.has(mimeType)) {
    throw new Error('Unsupported file type. Allowed: PNG, JPG, WEBP, PDF, TXT.');
  }

  const dataUrlPrefix = /^data:[^;]+(?:;[^;,]+)*;base64,/i;
  if (dataUrlPrefix.test(base64Data)) {
    base64Data = base64Data.replace(dataUrlPrefix, '');
  }
  base64Data = base64Data.replace(/\s+/g, '');

  if (!base64Data || !/^[A-Za-z0-9+/=]+$/.test(base64Data)) {
    throw new Error('Invalid uploaded file encoding.');
  }

  const buf = Buffer.from(base64Data, 'base64');
  if (buf.byteLength === 0 || buf.byteLength > MAX_UPLOAD_BYTES) {
    throw new Error('Uploaded file must be between 1 byte and 4 MB.');
  }

  return { fileName, mimeType, base64Data, byteSize: buf.byteLength };
}

const VALID_GUARDIAN_CATEGORIES = new Set<GuardianCategory>([
  'Bullying',
  'Manipulation',
  'Grooming Indicators',
  'Scams',
  'Impersonation',
  'Identity Theft',
  'Suspicious Recruitment',
  'Online Safety',
]);

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'shadow' });
});

app.get('/api/shadow/workspace', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const email = getSafeUserEmail(req);
    const displayName = typeof req.user!.name === 'string' ? req.user!.name : null;
    const photoUrl = typeof req.user!.picture === 'string' ? req.user!.picture : null;

    const workspace = await getWorkspaceForUser(uid, email, displayName, photoUrl);
    res.json(workspace);
  } catch (error: unknown) {
    console.error('Error loading SHADOW workspace:', error);
    res.status(500).json({ error: 'Unable to load workspace right now. Please try again.' });
  }
});

app.patch('/api/shadow/settings', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const {
      workspaceMode,
      consentFootprintAnalysis,
      consentWebSearch,
      consentBiometricExposure,
      retentionDays,
    } = req.body ?? {};

    const updates: {
      workspaceMode?: WorkspaceMode;
      consentFootprintAnalysis?: boolean;
      consentWebSearch?: boolean;
      consentBiometricExposure?: boolean;
      retentionDays?: number;
    } = {};

    if (workspaceMode !== undefined) {
      if (workspaceMode !== 'demo' && workspaceMode !== 'personal') {
        res.status(400).json({ error: 'Invalid workspace mode.' });
        return;
      }
      updates.workspaceMode = workspaceMode;
    }

    if (consentFootprintAnalysis !== undefined) {
      if (typeof consentFootprintAnalysis !== 'boolean') {
        res.status(400).json({ error: 'Footprint consent flag must be boolean.' });
        return;
      }
      updates.consentFootprintAnalysis = consentFootprintAnalysis;
    }

    if (consentWebSearch !== undefined) {
      if (typeof consentWebSearch !== 'boolean') {
        res.status(400).json({ error: 'Web search consent flag must be boolean.' });
        return;
      }
      updates.consentWebSearch = consentWebSearch;
    }

    if (consentBiometricExposure !== undefined) {
      if (typeof consentBiometricExposure !== 'boolean') {
        res.status(400).json({ error: 'Biometric exposure consent flag must be boolean.' });
        return;
      }
      updates.consentBiometricExposure = consentBiometricExposure;
    }

    if (retentionDays !== undefined) {
      const parsedDays = Number(retentionDays);
      if (!Number.isInteger(parsedDays) || ![30, 90, 180, 365].includes(parsedDays)) {
        res.status(400).json({ error: 'Retention days must be 30, 90, 180, or 365.' });
        return;
      }
      updates.retentionDays = parsedDays;
    }

    if (Object.keys(updates).length === 0) {
      res.status(400).json({ error: 'No valid settings updates provided.' });
      return;
    }

    const updated = await updateUserSettings(uid, updates);
    if (!updated) {
      res.status(404).json({ error: 'User profile not found.' });
      return;
    }
    res.json({ ok: true });
  } catch (error: unknown) {
    console.error('Error updating settings:', error);
    res.status(500).json({ error: 'Failed to update settings.' });
  }
});

// Digital Footprint Analyzer (with optional Gemini Google Search Grounding)
app.post('/api/shadow/footprint/analyze', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    if (!checkRateLimit(aiBuckets, uid, 12, 5 * 60_000)) {
      res.status(429).json({
        error: 'Analysis rate limit reached (max 12 AI requests per 5 minutes). Please wait briefly.',
      });
      return;
    }

    const email = getSafeUserEmail(req);
    const workspace = await getWorkspaceForUser(uid, email);

    if (!workspace.profile?.consentFootprintAnalysis) {
      res.status(403).json({
        error: 'Explicit footprint analysis consent is required before processing supplied profile data.',
      });
      return;
    }

    const { label, profileUrl, username, suppliedContext, enablePublicSearch } = req.body ?? {};
    const usePublicSearch = Boolean(enablePublicSearch);
    if (usePublicSearch && !workspace.profile?.consentWebSearch) {
      res.status(403).json({
        error: 'Enable Public Web Grounding consent before running live search grounding.',
      });
      return;
    }

    const cleanLabel = typeof label === 'string' ? label.trim().slice(0, 120) : '';
    const cleanUrl =
      typeof profileUrl === 'string' && profileUrl.trim() ? profileUrl.trim().slice(0, 300) : null;
    const cleanUsername =
      typeof username === 'string' && username.trim() ? username.trim().slice(0, 80) : null;
    const cleanContext =
      typeof suppliedContext === 'string' ? suppliedContext.trim().slice(0, 4000) : '';

    if (!cleanLabel || !cleanContext || cleanContext.length < 15) {
      res.status(400).json({
        error: 'Please provide a descriptive label and at least 15 characters of context to analyze.',
      });
      return;
    }

    if (cleanUrl && !isValidHttpUrl(cleanUrl)) {
      res.status(400).json({ error: 'Profile URL must start with http:// or https://.' });
      return;
    }

    const analysis = await analyzeDigitalFootprintWithAI({
      label: cleanLabel,
      profileUrl: cleanUrl,
      username: cleanUsername,
      suppliedContext: cleanContext,
      enablePublicSearch: usePublicSearch,
    });

    await saveFootprintAnalysis({
      uid,
      label: cleanLabel,
      profileUrl: cleanUrl,
      username: cleanUsername,
      suppliedContext: cleanContext,
      webSearchUsed: usePublicSearch,
      isDemo: workspace.mode === 'demo',
      discoveries: analysis.discoveries,
      inferences: analysis.inferences,
      constellationSuggestions: analysis.constellationSuggestions,
      timelineEvent: analysis.timelineEvent,
    });

    const updatedWorkspace = await getWorkspaceForUser(uid, email);
    res.json({
      analysisSummary: analysis.summary,
      limitationsNote: analysis.limitationsNote,
      workspace: updatedWorkspace,
    });
  } catch (error: unknown) {
    console.error('Footprint analysis route failed:', error);
    if (error instanceof AiServiceError) {
      res.status(error.statusCode).json({ error: error.message });
      return;
    }
    res.status(500).json({ error: 'Unable to complete Digital Footprint analysis.' });
  }
});

app.delete('/api/shadow/footprint/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid submission id.' });
      return;
    }
    const ok = await deleteFootprintSubmission(uid, id);
    if (!ok) {
      res.status(404).json({ error: 'Footprint submission not found.' });
      return;
    }
    res.json({ ok: true });
  } catch (error) {
    console.error('Error deleting footprint submission:', error);
    res.status(500).json({ error: 'Failed to delete footprint submission.' });
  }
});

// Observer Simulation
app.post('/api/shadow/observer/generate', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    if (!checkRateLimit(aiBuckets, uid, 12, 5 * 60_000)) {
      res.status(429).json({
        error: 'Analysis rate limit reached. Please try again in a few minutes.',
      });
      return;
    }

    const email = getSafeUserEmail(req);
    const workspace = await getWorkspaceForUser(uid, email);
    const focusPrompt =
      typeof req.body?.focusPrompt === 'string' ? req.body.focusPrompt.trim().slice(0, 1200) : '';

    const sim = await generateObserverSimulationWithAI({
      focusPrompt,
      submissions: workspace.submissions,
      discoveries: workspace.discoveries,
      inferences: workspace.inferences,
      constellation: workspace.constellation,
      contentFindings: workspace.contentScans.flatMap((c) => c.sensitivePiiFindings),
    });

    await saveObserverReport({
      uid,
      ...sim,
      isDemo: workspace.mode === 'demo',
    });

    const updatedWorkspace = await getWorkspaceForUser(uid, email);
    res.json({ report: sim, workspace: updatedWorkspace });
  } catch (error: unknown) {
    console.error('Observer Simulation failed:', error);
    if (error instanceof AiServiceError) {
      res.status(error.statusCode).json({ error: error.message });
      return;
    }
    res.status(500).json({ error: 'Unable to run Observer Simulation.' });
  }
});

// AI Guardian
app.post('/api/shadow/guardian/analyze', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    if (!checkRateLimit(aiBuckets, uid, 12, 5 * 60_000)) {
      res.status(429).json({
        error: 'Analysis rate limit reached. Please try again shortly.',
      });
      return;
    }

    const { category, analysisMode, submittedText, senderContext, attachment } = req.body ?? {};
    if (!VALID_GUARDIAN_CATEGORIES.has(category)) {
      res.status(400).json({ error: 'Select a valid Guardian category.' });
      return;
    }
    const modeVal: 'safety' | 'trust' = analysisMode === 'trust' ? 'trust' : 'safety';
    const cleanText =
      typeof submittedText === 'string' ? submittedText.trim().slice(0, 6000) : '';
    const cleanSender =
      typeof senderContext === 'string' ? senderContext.trim().slice(0, 500) : '';

    let validatedFile: ReturnType<typeof validateUploadedFile> = null;
    if (attachment) {
      try {
        validatedFile = validateUploadedFile(attachment);
      } catch (e: unknown) {
        res.status(400).json({ error: e instanceof Error ? e.message : 'Invalid attachment.' });
        return;
      }
    }

    if (cleanText.length < 10 && !validatedFile) {
      res.status(400).json({
        error: 'Enter at least 10 characters of message/link content or upload a screenshot.',
      });
      return;
    }

    const email = getSafeUserEmail(req);
    const workspace = await getWorkspaceForUser(uid, email);

    const analysis = await analyzeGuardianSubmissionWithAI({
      category,
      analysisMode: modeVal,
      submittedText: cleanText || '(See attached screenshot/document)',
      senderContext: cleanSender,
      attachment: validatedFile,
    });

    await saveGuardianAnalysis({
      uid,
      category,
      analysisMode: modeVal,
      submittedText: cleanText || `[Uploaded file: ${validatedFile?.fileName}]`,
      inputSummary: analysis.inputSummary,
      overallAssessment: analysis.overallAssessment,
      riskClassification: analysis.riskClassification,
      warningSigns: analysis.warningSigns,
      supportingEvidence: analysis.supportingEvidence,
      reasoning: analysis.reasoning,
      confidenceAndLimitations: analysis.confidenceAndLimitations,
      recommendedNextSteps: analysis.recommendedNextSteps,
      timelineEvent: analysis.timelineEvent,
      isDemo: workspace.mode === 'demo',
    });

    const updatedWorkspace = await getWorkspaceForUser(uid, email);
    res.status(201).json({ workspace: updatedWorkspace });
  } catch (error: unknown) {
    console.error('Guardian analysis failed:', error);
    if (error instanceof AiServiceError) {
      res.status(error.statusCode).json({ error: error.message });
      return;
    }
    res.status(500).json({ error: 'Unable to complete AI Guardian analysis.' });
  }
});

app.delete('/api/shadow/guardian/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid analysis id.' });
      return;
    }
    const ok = await deleteGuardianAnalysis(req.user!.uid, id);
    if (!ok) {
      res.status(404).json({ error: 'Guardian analysis not found.' });
      return;
    }
    res.json({ ok: true });
  } catch (error) {
    console.error('Error deleting Guardian analysis:', error);
    res.status(500).json({ error: 'Failed to delete Guardian analysis.' });
  }
});

// Smart Evidence Vault
app.post('/api/shadow/vault', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const { title, category, incidentDate, description, attachment } = req.body ?? {};
    const cleanTitle = typeof title === 'string' ? title.trim().slice(0, 140) : '';
    const cleanCategory = typeof category === 'string' ? category.trim().slice(0, 60) : 'Online Safety';
    const cleanDesc = typeof description === 'string' ? description.trim().slice(0, 4000) : '';

    if (!cleanTitle || cleanDesc.length < 10) {
      res.status(400).json({
        error: 'Provide a descriptive title and at least 10 characters of incident details.',
      });
      return;
    }

    let validatedFile: ReturnType<typeof validateUploadedFile> = null;
    if (attachment) {
      try {
        validatedFile = validateUploadedFile(attachment);
      } catch (e: unknown) {
        res.status(400).json({ error: e instanceof Error ? e.message : 'Invalid attachment.' });
        return;
      }
    }

    const parsedDate = incidentDate ? new Date(String(incidentDate)) : new Date();
    const safeDate = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;

    const email = getSafeUserEmail(req);
    const workspace = await getWorkspaceForUser(uid, email);

    const aiSummary = `${cleanCategory} record logged (${cleanDesc.slice(0, 160)}${cleanDesc.length > 160 ? '...' : ''})`;

    await createVaultItem({
      uid,
      title: cleanTitle,
      category: cleanCategory,
      incidentDate: safeDate,
      description: cleanDesc,
      aiSummary,
      attachmentName: validatedFile?.fileName ?? null,
      attachmentMime: validatedFile?.mimeType ?? null,
      attachmentSize: validatedFile?.byteSize ?? null,
      attachmentData: validatedFile?.base64Data ?? null,
      isDemo: workspace.mode === 'demo',
    });

    const updatedWorkspace = await getWorkspaceForUser(uid, email);
    res.status(201).json({ workspace: updatedWorkspace });
  } catch (error) {
    console.error('Error saving Evidence Vault item:', error);
    res.status(500).json({ error: 'Failed to save Evidence Vault entry.' });
  }
});

app.get('/api/shadow/vault/:id/file', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid vault item id.' });
      return;
    }
    const file = await getVaultAttachmentForUser(req.user!.uid, id);
    if (!file || !file.attachmentData || !file.attachmentMime) {
      res.status(404).json({ error: 'Evidence attachment not found.' });
      return;
    }
    const buf = Buffer.from(file.attachmentData, 'base64');
    res.setHeader('Content-Type', file.attachmentMime);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'");
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${(file.attachmentName || 'evidence').replace(/[^\w.\-]/g, '_')}"`,
    );
    res.send(buf);
  } catch (error) {
    console.error('Error streaming vault attachment:', error);
    res.status(500).json({ error: 'Unable to retrieve attachment.' });
  }
});

app.delete('/api/shadow/vault/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid vault item id.' });
      return;
    }
    const ok = await deleteVaultItem(req.user!.uid, id);
    if (!ok) {
      res.status(404).json({ error: 'Evidence Vault entry not found.' });
      return;
    }
    res.json({ ok: true });
  } catch (error) {
    console.error('Error deleting Evidence Vault entry:', error);
    res.status(500).json({ error: 'Failed to delete Evidence Vault entry.' });
  }
});

// Content Protection (Multimodal Pre-Share & Biometric Reference Hygiene)
app.post('/api/shadow/content/analyze', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    if (!checkRateLimit(aiBuckets, uid, 12, 5 * 60_000)) {
      res.status(429).json({
        error: 'Analysis rate limit reached. Please try again shortly.',
      });
      return;
    }

    const { title, inputType, textContent, file, biometricConsentGranted } = req.body ?? {};
    const validTypes = new Set(['text', 'image', 'screenshot', 'document', 'biometric_reference']);
    if (!validTypes.has(inputType)) {
      res.status(400).json({ error: 'Invalid Content Protection input type.' });
      return;
    }

    const cleanTitle = typeof title === 'string' ? title.trim().slice(0, 140) : '';
    const cleanText = typeof textContent === 'string' ? textContent.trim().slice(0, 8000) : '';

    let validatedFile: ReturnType<typeof validateUploadedFile> = null;
    if (file) {
      try {
        validatedFile = validateUploadedFile(file);
      } catch (e: unknown) {
        res.status(400).json({ error: e instanceof Error ? e.message : 'Invalid file upload.' });
        return;
      }
    }

    if (!cleanTitle) {
      res.status(400).json({ error: 'Please provide a descriptive scan title.' });
      return;
    }

    if (cleanText.length < 5 && !validatedFile) {
      res.status(400).json({
        error: 'Enter text content or upload a supported file (PNG, JPG, WEBP, PDF, TXT).',
      });
      return;
    }

    const email = getSafeUserEmail(req);
    const workspace = await getWorkspaceForUser(uid, email);

    if (inputType === 'biometric_reference') {
      const hasConsent =
        Boolean(biometricConsentGranted) || Boolean(workspace.profile?.consentBiometricExposure);
      if (!hasConsent) {
        res.status(403).json({
          error: 'Explicit consent is required before evaluating a Biometric & Image Exposure reference image.',
        });
        return;
      }
    }

    const result = await analyzeContentProtectionWithAI({
      title: cleanTitle,
      inputType,
      textContent: cleanText,
      file: validatedFile,
    });

    await saveContentProtectionScan({
      uid,
      title: cleanTitle,
      inputType,
      fileName: validatedFile?.fileName ?? null,
      mimeType: validatedFile?.mimeType ?? null,
      fileSize: validatedFile?.byteSize ?? null,
      fileData: validatedFile?.base64Data ?? null,
      extractedTextSummary: result.extractedTextSummary,
      sensitivePiiFindings: result.sensitivePiiFindings,
      manipulationIndicators: result.manipulationIndicators,
      privacyRiskExplanation: result.privacyRiskExplanation,
      preShareRecommendations: result.preShareRecommendations,
      confidenceAndLimitations: result.confidenceAndLimitations,
      biometricConsentGranted: Boolean(biometricConsentGranted),
      isDemo: workspace.mode === 'demo',
    });

    const updatedWorkspace = await getWorkspaceForUser(uid, email);
    res.status(201).json({ workspace: updatedWorkspace });
  } catch (error: unknown) {
    console.error('Content Protection scan failed:', error);
    if (error instanceof AiServiceError) {
      res.status(error.statusCode).json({ error: error.message });
      return;
    }
    res.status(500).json({ error: 'Unable to complete Content Protection scan.' });
  }
});

app.get('/api/shadow/content/:id/file', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid scan id.' });
      return;
    }
    const file = await getContentFileForUser(req.user!.uid, id);
    if (!file || !file.fileData || !file.mimeType) {
      res.status(404).json({ error: 'Protected media file not found.' });
      return;
    }
    const buf = Buffer.from(file.fileData, 'base64');
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'");
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${(file.fileName || 'scan-file').replace(/[^\w.\-]/g, '_')}"`,
    );
    res.send(buf);
  } catch (error) {
    console.error('Error streaming private content file:', error);
    res.status(500).json({ error: 'Unable to load private file.' });
  }
});

app.delete('/api/shadow/content/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid scan id.' });
      return;
    }
    const ok = await deleteContentScan(req.user!.uid, id);
    if (!ok) {
      res.status(404).json({ error: 'Content Protection scan not found.' });
      return;
    }
    res.json({ ok: true });
  } catch (error) {
    console.error('Error deleting Content Protection scan:', error);
    res.status(500).json({ error: 'Failed to delete Content Protection scan.' });
  }
});

// Privacy Center Checklist & Breach Monitor
app.patch('/api/shadow/privacy/checklist/:key', requireAuth, async (req: AuthRequest, res) => {
  try {
    const key = String(req.params.key || '').trim();
    const { isCompleted } = req.body ?? {};
    if (!key || typeof isCompleted !== 'boolean') {
      res.status(400).json({ error: 'Invalid checklist update payload.' });
      return;
    }
    const updated = await toggleChecklistItem(req.user!.uid, key, isCompleted);
    if (!updated) {
      res.status(404).json({ error: 'Checklist item not found.' });
      return;
    }
    res.json({ ok: true });
  } catch (error) {
    console.error('Error updating checklist item:', error);
    res.status(500).json({ error: 'Failed to update privacy checklist item.' });
  }
});

app.post('/api/shadow/privacy/breach-check', requireAuth, async (req: AuthRequest, res) => {
  try {
    const requestedEmail =
      typeof req.body?.email === 'string' && req.body.email.trim()
        ? req.body.email.trim().slice(0, 200)
        : getSafeUserEmail(req);

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(requestedEmail)) {
      res.status(400).json({ error: 'Enter a valid email address to check.' });
      return;
    }

    const hibpKey = process.env.HIBP_API_KEY?.trim();
    if (!hibpKey) {
      res.json({
        configured: false,
        email: requestedEmail,
        breaches: [],
        message:
          'Breach Monitor requires a configured Have I Been Pwned API key (HIBP_API_KEY in Settings > Secrets). SHADOW never invents or simulates breach hits.',
      });
      return;
    }

    const hibpRes = await fetch(
      `https://haveibeenpwned.com/api/v3/breachedaccount/${encodeURIComponent(requestedEmail)}?truncateResponse=false`,
      {
        headers: {
          'hibp-api-key': hibpKey,
          'user-agent': 'SHADOW-Digital-Identity-Platform',
        },
      },
    );

    if (hibpRes.status === 404) {
      res.json({
        configured: true,
        email: requestedEmail,
        breaches: [],
        message: `No known breaches found in Have I Been Pwned for ${requestedEmail}.`,
      });
      return;
    }

    if (!hibpRes.ok) {
      res.status(502).json({
        error: `Breach provider returned status ${hibpRes.status}. Verify HIBP_API_KEY quota and validity.`,
      });
      return;
    }

    const rawBreaches = (await hibpRes.json()) as Array<{
      Name?: string;
      Domain?: string;
      BreachDate?: string;
      DataClasses?: string[];
      Description?: string;
    }>;

    const breaches = rawBreaches.slice(0, 25).map((b) => ({
      name: String(b.Name ?? 'Unknown Breach'),
      domain: String(b.Domain ?? ''),
      breachDate: String(b.BreachDate ?? ''),
      dataClasses: Array.isArray(b.DataClasses) ? b.DataClasses.map(String) : [],
      description: String(b.Description ?? '').replace(/<[^>]+>/g, ''),
    }));

    res.json({
      configured: true,
      email: requestedEmail,
      breaches,
      message:
        breaches.length > 0
          ? `Found ${breaches.length} verified breach record(s) for ${requestedEmail}.`
          : `No known breaches found for ${requestedEmail}.`,
    });
  } catch (error) {
    console.error('Breach check failed:', error);
    res.status(500).json({ error: 'Unable to complete breach lookup.' });
  }
});

// Inferences, Events, Constellation & Account Management
app.patch('/api/shadow/inferences/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const id = Number(req.params.id);
    const { status } = req.body ?? {};
    if (!Number.isInteger(id) || id <= 0 || !['open', 'mitigated', 'dismissed'].includes(status)) {
      res.status(400).json({ error: 'Invalid inference update payload.' });
      return;
    }
    const updated = await updateInferenceStatus(uid, id, status);
    if (!updated) {
      res.status(404).json({ error: 'Inference item not found.' });
      return;
    }
    res.json({ ok: true });
  } catch (error) {
    console.error('Error updating inference:', error);
    res.status(500).json({ error: 'Failed to update inference.' });
  }
});

app.patch('/api/shadow/events/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const id = Number(req.params.id);
    const { alertStatus } = req.body ?? {};
    if (
      !Number.isInteger(id) ||
      id <= 0 ||
      !['unread', 'acknowledged', 'resolved'].includes(alertStatus)
    ) {
      res.status(400).json({ error: 'Invalid alert status payload.' });
      return;
    }
    const updated = await updateEventAlertStatus(uid, id, alertStatus);
    if (!updated) {
      res.status(404).json({ error: 'Timeline event not found.' });
      return;
    }
    res.json({ ok: true });
  } catch (error) {
    console.error('Error updating event:', error);
    res.status(500).json({ error: 'Failed to update alert status.' });
  }
});

app.post('/api/shadow/constellation', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const email = getSafeUserEmail(req);
    const workspace = await getWorkspaceForUser(uid, email);

    const { name, category, relationshipRole, sharedDataTypes, visibilitySetting } = req.body ?? {};
    const validCategories = [
      'Friends',
      'Family',
      'School',
      'Sports',
      'Organizations',
      'Online Communities',
    ];
    const validVisibility = ['Public', 'Friends-Only', 'Private'];

    if (
      typeof name !== 'string' ||
      !name.trim() ||
      !validCategories.includes(category) ||
      typeof relationshipRole !== 'string' ||
      !relationshipRole.trim() ||
      typeof sharedDataTypes !== 'string' ||
      !sharedDataTypes.trim() ||
      !validVisibility.includes(visibilitySetting)
    ) {
      res.status(400).json({ error: 'Please complete all constellation relationship fields.' });
      return;
    }

    const exposureLevel =
      visibilitySetting === 'Public'
        ? 'High'
        : visibilitySetting === 'Friends-Only'
          ? 'Moderate'
          : 'Low';
    const reasoning =
      visibilitySetting === 'Public'
        ? `Public visibility on ${sharedDataTypes.trim()} allows unauthenticated observers to map this tie.`
        : visibilitySetting === 'Friends-Only'
          ? `Restricted to mutual connections, though secondary resharing of ${sharedDataTypes.trim()} remains possible.`
          : `Private relationship boundary minimizes external inference from ${sharedDataTypes.trim()}.`;

    const created = await createConstellationNode(uid, {
      name: name.trim().slice(0, 80),
      category,
      relationshipRole: relationshipRole.trim().slice(0, 100),
      sharedDataTypes: sharedDataTypes.trim().slice(0, 160),
      exposureLevel,
      visibilitySetting,
      reasoning,
      isDemo: workspace.mode === 'demo',
    });

    res.status(201).json({ node: created });
  } catch (error) {
    console.error('Error adding constellation node:', error);
    res.status(500).json({ error: 'Failed to add constellation relationship.' });
  }
});

app.patch('/api/shadow/constellation/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const id = Number(req.params.id);
    const { visibilitySetting } = req.body ?? {};
    if (
      !Number.isInteger(id) ||
      id <= 0 ||
      !['Public', 'Friends-Only', 'Private'].includes(visibilitySetting)
    ) {
      res.status(400).json({ error: 'Invalid visibility setting.' });
      return;
    }
    const exposureLevel =
      visibilitySetting === 'Public'
        ? 'High'
        : visibilitySetting === 'Friends-Only'
          ? 'Moderate'
          : 'Low';
    const updated = await updateConstellationNodeVisibility(
      uid,
      id,
      visibilitySetting,
      exposureLevel,
    );
    if (!updated) {
      res.status(404).json({ error: 'Constellation node not found.' });
      return;
    }
    res.json({ ok: true });
  } catch (error) {
    console.error('Error updating constellation node:', error);
    res.status(500).json({ error: 'Failed to update visibility.' });
  }
});

app.delete('/api/shadow/constellation/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid node id.' });
      return;
    }
    const ok = await deleteConstellationNode(uid, id);
    if (!ok) {
      res.status(404).json({ error: 'Constellation node not found.' });
      return;
    }
    res.json({ ok: true });
  } catch (error) {
    console.error('Error deleting constellation node:', error);
    res.status(500).json({ error: 'Failed to delete constellation node.' });
  }
});

app.delete('/api/shadow/personal-data', requireAuth, async (req: AuthRequest, res) => {
  try {
    await deletePersonalDataForUser(req.user!.uid);
    res.json({ ok: true });
  } catch (error) {
    console.error('Error deleting personal data:', error);
    res.status(500).json({ error: 'Failed to delete personal data.' });
  }
});

app.delete('/api/shadow/account', requireAuth, async (req: AuthRequest, res) => {
  try {
    await deleteUserAccount(req.user!.uid);
    res.json({ ok: true });
  } catch (error) {
    console.error('Error deleting user account:', error);
    res.status(500).json({ error: 'Failed to delete account records.' });
  }
});

app.post('/api/shadow/demo/reset', requireAuth, async (req: AuthRequest, res) => {
  try {
    await resetDemoDataForUser(req.user!.uid);
    res.json({ ok: true });
  } catch (error) {
    console.error('Error resetting demo data:', error);
    res.status(500).json({ error: 'Failed to reset demo data.' });
  }
});

// Explicit API 404 before SPA fallback
app.all('/api/*', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

async function startServer() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distPath, {
        index: false,
        maxAge: '1h',
      }),
    );
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  // Global Express error handler — never expose stack traces
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof SyntaxError && 'body' in err) {
      res.status(400).json({ error: 'Invalid JSON request body.' });
      return;
    }
    if (
      typeof err === 'object' &&
      err !== null &&
      'type' in err &&
      (err as { type?: unknown }).type === 'entity.too.large'
    ) {
      res.status(413).json({ error: 'Request payload is too large (max 4 MB file attachment).' });
      return;
    }
    console.error('Unhandled Express error:', err);
    res.status(500).json({ error: 'An unexpected server error occurred.' });
  });

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SHADOW server listening on http://0.0.0.0:${PORT} (${isProd ? 'production' : 'development'})`);
  });
}

startServer();
