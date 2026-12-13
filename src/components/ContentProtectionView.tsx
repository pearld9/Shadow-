import { useState, type ChangeEvent, type DragEvent, type FormEvent } from 'react';
import {
  AlertTriangle,
  Download,
  Eye,
  FileText,
  Image as ImageIcon,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  downloadProtectedFile,
  readFileForUpload,
  type UploadedFilePayload,
} from '../lib/fileUpload.ts';
import type { ContentProtectionScan, ShadowWorkspaceData } from '../types/shadow.ts';

interface ContentProtectionViewProps {
  workspace: ShadowWorkspaceData;
  isAuthenticated: boolean;
  onSignIn: () => void;
  onToggleBiometricConsent: (consent: boolean) => Promise<void>;
  onAnalyzeContent: (payload: {
    title: string;
    inputType: 'text' | 'image' | 'screenshot' | 'document' | 'biometric_reference';
    textContent: string;
    file?: UploadedFilePayload | null;
    biometricConsentGranted: boolean;
  }) => Promise<void>;
  onDeleteScan: (scanId: number) => Promise<void>;
}

export function ContentProtectionView({
  workspace,
  isAuthenticated,
  onSignIn,
  onToggleBiometricConsent,
  onAnalyzeContent,
  onDeleteScan,
}: ContentProtectionViewProps) {
  const [title, setTitle] = useState('');
  const [inputType, setInputType] = useState<
    'text' | 'image' | 'screenshot' | 'document' | 'biometric_reference'
  >('screenshot');
  const [textContent, setTextContent] = useState('');
  const [file, setFile] = useState<UploadedFilePayload | null>(null);
  const [dragActive, setDragActive] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [togglingConsent, setTogglingConsent] = useState(false);
  const [downloadingId, setDownloadingId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectedScanId, setSelectedScanId] = useState<number | null>(
    workspace.contentScans[0]?.id ?? null,
  );
  const [historySearch, setHistorySearch] = useState('');
  const [historyTypeFilter, setHistoryTypeFilter] = useState<
    'all' | 'text' | 'image' | 'screenshot' | 'document' | 'biometric_reference'
  >('all');

  const biometricConsent = workspace.profile?.consentBiometricExposure ?? false;

  const filteredScans = workspace.contentScans.filter((s) => {
    const matchesType = historyTypeFilter === 'all' || s.inputType === historyTypeFilter;
    const q = historySearch.trim().toLowerCase();
    const matchesSearch =
      !q ||
      s.title.toLowerCase().includes(q) ||
      s.extractedTextSummary.toLowerCase().includes(q) ||
      (s.fileName ?? '').toLowerCase().includes(q);
    return matchesType && matchesSearch;
  });

  const selectedScan: ContentProtectionScan | null =
    filteredScans.find((s) => s.id === selectedScanId) ??
    filteredScans[0] ??
    workspace.contentScans[0] ??
    null;

  const processSelectedFile = async (f: File) => {
    setErrorMsg(null);
    try {
      const payload = await readFileForUpload(f);
      setFile(payload);
      if (!title.trim()) {
        setTitle(`Pre-share review: ${f.name.slice(0, 80)}`);
      }
      if (payload.mimeType === 'application/pdf' || payload.mimeType === 'text/plain') {
        if (inputType !== 'biometric_reference') setInputType('document');
      } else if (inputType === 'text' || inputType === 'document') {
        setInputType('image');
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to read uploaded file.');
    }
  };

  const handleFileInput = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (f) void processSelectedFile(f);
  };

  const handleDrop = (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setDragActive(false);
    const f = e.dataTransfer.files?.[0];
    if (f) void processSelectedFile(f);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!isAuthenticated) {
      setErrorMsg('Sign in with Google to run multimodal Content Protection inspections.');
      return;
    }
    if (inputType === 'biometric_reference' && !biometricConsent) {
      setErrorMsg('Please grant explicit Biometric & Image Exposure consent before scanning a reference photo.');
      return;
    }

    setSubmitting(true);
    try {
      await onAnalyzeContent({
        title: title.trim() || 'Untitled Pre-Share Check',
        inputType,
        textContent,
        file,
        biometricConsentGranted: biometricConsent,
      });
      setHistoryTypeFilter('all');
      setHistorySearch('');
      setSelectedScanId(null);
      setTitle('');
      setTextContent('');
      setFile(null);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Content Protection scan failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleConsentClick = async () => {
    setTogglingConsent(true);
    setErrorMsg(null);
    try {
      await onToggleBiometricConsent(!biometricConsent);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update consent.');
    } finally {
      setTogglingConsent(false);
    }
  };

  const handleDownloadScanFile = async (scanId: number, fileName: string) => {
    setDownloadingId(scanId);
    setErrorMsg(null);
    try {
      await downloadProtectedFile(`/api/shadow/content/${scanId}/file`, fileName);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to download private file.');
    } finally {
      setDownloadingId(null);
    }
  };

  const handleDeleteScanClick = async (scanId: number) => {
    setDeletingId(scanId);
    try {
      await onDeleteScan(scanId);
      if (selectedScanId === scanId) {
        setSelectedScanId(null);
      }
    } finally {
      setDeletingId(null);
    }
  };

  const loadSamplePreShare = () => {
    setInputType('text');
    setTitle('Pre-Share Draft Post Check');
    setTextContent(
      'Just wrapped up shift at Meridian Biotech Building 4! Here is my temporary visitor pass ID 88412 and direct work cell +41-44-555-0192 if anyone needs to reach me.',
    );
    setFile(null);
    setErrorMsg(null);
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-white/[0.08]">
        <div className="space-y-1.5">
          <div className="text-xs text-zinc-400">
            Content Protection · {workspace.isDemoData ? 'DEMO DATA' : 'PERSONAL VAULT'}
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-white">
            Pre-Share Privacy & Media Integrity Inspection
          </h1>
          <p className="text-sm text-zinc-400 max-w-2xl">
            Inspect captions, images, screenshots, or documents before sharing to catch exposed PII, location clues, and misleading content cues. Uploaded files remain private to your account and can be deleted anytime.
          </p>
        </div>

        <button
          type="button"
          onClick={loadSamplePreShare}
          className="self-start px-3.5 py-2 rounded-lg bg-[#161822] hover:bg-[#1E2130] border border-white/[0.08] text-xs text-zinc-200 transition-colors whitespace-nowrap cursor-pointer"
        >
          Load Sample Draft Post
        </button>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Upload & Scan Form */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 rounded-xl bg-[#111218] border border-white/[0.08] p-6 space-y-5"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-semibold text-white">Inspect Content</h2>
            <span className="text-xs text-zinc-400">PNG · JPG · WEBP · PDF · TXT</span>
          </div>

          <div>
            <label className="block text-xs text-zinc-300 mb-1.5">Inspection Mode</label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'screenshot', label: 'Screenshot' },
                  { id: 'image', label: 'Image' },
                  { id: 'document', label: 'Document' },
                  { id: 'text', label: 'Caption / Text' },
                  { id: 'biometric_reference', label: 'Portrait Hygiene' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setInputType(m.id)}
                  className={`px-2.5 py-1.5 rounded-lg border text-xs transition-colors cursor-pointer whitespace-nowrap ${
                    inputType === m.id
                      ? 'bg-[#7C6CF6]/20 border-[#7C6CF6] text-white font-medium'
                      : 'bg-[#09090D] border-white/[0.08] text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="cp-title" className="block text-xs text-zinc-300 mb-1.5">
              Scan title *
            </label>
            <input
              id="cp-title"
              type="text"
              required
              maxLength={140}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., LinkedIn badge photo draft"
              className="w-full rounded-lg bg-[#09090D] border border-white/[0.1] px-3.5 py-2 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-[#7C6CF6]"
            />
          </div>

          {/* Drag & Drop / File Uploader with Preview, Replace, Remove */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-zinc-300">File upload (optional)</span>
              {file && (
                <div className="flex items-center gap-3">
                  <label className="text-[#9D91FF] hover:text-white cursor-pointer">
                    Replace
                    <input
                      type="file"
                      accept=".png,.jpg,.jpeg,.webp,.pdf,.txt,image/png,image/jpeg,image/webp,application/pdf,text/plain"
                      onChange={handleFileInput}
                      className="hidden"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setFile(null)}
                    className="text-rose-300 hover:text-rose-200 cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              )}
            </div>

            {file ? (
              <div className="rounded-lg bg-[#09090D] border border-white/[0.1] p-3 space-y-2.5">
                {file.previewUrl && (
                  <img
                    src={file.previewUrl}
                    alt={file.fileName}
                    className="w-full max-h-48 object-contain rounded bg-black/40"
                  />
                )}
                <div className="flex items-center gap-2.5 text-xs">
                  {file.previewUrl ? (
                    <ImageIcon className="h-4 w-4 text-[#9D91FF] shrink-0" />
                  ) : (
                    <FileText className="h-4 w-4 text-[#9D91FF] shrink-0" />
                  )}
                  <span className="text-zinc-100 truncate flex-1">{file.fileName}</span>
                  <span className="font-mono-tabular text-zinc-500 shrink-0">
                    {(file.byteSize / 1024).toFixed(1)} KB
                  </span>
                </div>
              </div>
            ) : (
              <label
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={handleDrop}
                className={`flex flex-col items-center justify-center gap-1.5 px-4 py-6 rounded-lg border border-dashed text-center transition-colors cursor-pointer ${
                  dragActive
                    ? 'bg-[#7C6CF6]/10 border-[#7C6CF6] text-white'
                    : 'bg-[#09090D] border-white/[0.14] text-zinc-400 hover:border-[#7C6CF6]/60 hover:text-zinc-200'
                }`}
              >
                <Upload className="h-5 w-5 text-[#9D91FF]" />
                <span className="text-xs font-medium">Drop image, screenshot, PDF, or TXT here</span>
                <span className="text-[11px] text-zinc-500">or click to browse · max 4 MB</span>
                <input
                  type="file"
                  accept=".png,.jpg,.jpeg,.webp,.pdf,.txt,image/png,image/jpeg,image/webp,application/pdf,text/plain"
                  onChange={handleFileInput}
                  className="hidden"
                />
              </label>
            )}
          </div>

          <div>
            <label htmlFor="cp-text" className="block text-xs text-zinc-300 mb-1.5">
              Caption, post copy, or notes to inspect alongside file
            </label>
            <textarea
              id="cp-text"
              rows={4}
              maxLength={8000}
              value={textContent}
              onChange={(e) => setTextContent(e.target.value)}
              placeholder="Paste caption text, email excerpt, or context you plan to share publicly..."
              className="w-full rounded-lg bg-[#09090D] border border-white/[0.1] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-[#7C6CF6]"
            />
          </div>

          {/* Biometric & Image Exposure Consent Gate */}
          {inputType === 'biometric_reference' && (
            <div className="rounded-lg bg-[#161822] border border-white/[0.08] p-4 space-y-2.5">
              <div className="text-xs font-medium text-white flex items-center gap-2">
                <Eye className="h-4 w-4 text-[#9D91FF]" />
                <span>Biometric & Image Exposure Consent & Limitations</span>
              </div>
              <p className="text-[11px] text-zinc-400 leading-relaxed">
                SHADOW evaluates visible privacy cues in your uploaded portrait (background badges, street signs, reverse-image reuse risk). It does NOT perform internet-wide facial recognition or query external biometric databases.
              </p>
              {isAuthenticated && (
                <button
                  type="button"
                  disabled={togglingConsent}
                  onClick={() => void handleToggleConsentClick()}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 ${
                    biometricConsent
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                      : 'bg-white/[0.08] text-zinc-200 hover:bg-white/[0.14]'
                  }`}
                >
                  {togglingConsent
                    ? 'Saving...'
                    : biometricConsent
                      ? 'Reference Image Consent Active'
                      : 'Grant Reference Image Consent'}
                </button>
              )}
            </div>
          )}

          {!isAuthenticated && (
            <div className="rounded-lg bg-[#161822] border border-white/[0.08] p-4 space-y-2">
              <div className="text-xs font-medium text-white">Sign in required for Content Protection</div>
              <p className="text-xs text-zinc-400">
                Sign in with Google to upload files for multimodal inspection and manage private file deletion.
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

          {errorMsg && (
            <div role="alert" className="rounded-lg bg-rose-500/10 border border-rose-500/30 p-3 text-xs text-rose-200">
              {errorMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || !isAuthenticated}
            className="w-full py-2.5 px-4 rounded-lg bg-[#7C6CF6] hover:bg-[#6D5CE7] disabled:opacity-45 text-white text-sm font-medium transition-colors flex items-center justify-center gap-2 cursor-pointer"
          >
            <Sparkles className="h-4 w-4" />
            <span>{submitting ? 'Inspecting content...' : 'Run Pre-Share Inspection'}</span>
          </button>
        </form>

        {/* Results & Scan History */}
        <div className="lg:col-span-7 space-y-6">
          {selectedScan ? (
            <div className="rounded-xl bg-[#111218] border border-white/[0.08] p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-white/[0.06]">
                <div>
                  <div className="text-xs text-zinc-400">
                    <span>{selectedScan.inputType.replace('_', ' ')}</span>
                    <span className="mx-1.5 text-zinc-600">·</span>
                    <span className="font-mono-tabular">
                      {new Date(selectedScan.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <h2 className="font-display text-xl font-semibold text-white mt-1">
                    {selectedScan.title}
                  </h2>
                </div>

                <div className="flex items-center gap-2">
                  {selectedScan.hasFile && isAuthenticated && (
                    <button
                      type="button"
                      disabled={downloadingId === selectedScan.id}
                      onClick={() =>
                        void handleDownloadScanFile(
                          selectedScan.id,
                          selectedScan.fileName || 'protected-content',
                        )
                      }
                      className="px-3 py-1.5 rounded-md bg-white/[0.08] hover:bg-white/[0.14] disabled:opacity-50 text-xs text-zinc-100 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>
                        {downloadingId === selectedScan.id ? 'Downloading...' : 'Download Private File'}
                      </span>
                    </button>
                  )}
                  {isAuthenticated && (
                    <button
                      type="button"
                      disabled={deletingId === selectedScan.id}
                      onClick={() => void handleDeleteScanClick(selectedScan.id)}
                      aria-label={`Delete ${selectedScan.title}`}
                      className="p-2 text-zinc-500 hover:text-rose-300 disabled:opacity-45 transition-colors cursor-pointer"
                    >
                      {deletingId === selectedScan.id ? (
                        <span className="text-[11px] text-zinc-400">Deleting...</span>
                      ) : (
                        <Trash2 className="h-4 w-4" />
                      )}
                    </button>
                  )}
                </div>
              </div>

              {/* Pre-Share Exposure Summary Strip */}
              <div className="grid grid-cols-3 gap-px rounded-lg overflow-hidden bg-white/[0.06] border border-white/[0.06]">
                <div className="bg-[#0C0D12] px-3.5 py-2.5">
                  <div className="text-[11px] text-zinc-500">PII Findings</div>
                  <div
                    className={`font-mono-tabular text-base font-semibold mt-0.5 ${
                      selectedScan.sensitivePiiFindings.length > 0 ? 'text-amber-300' : 'text-emerald-400'
                    }`}
                  >
                    {selectedScan.sensitivePiiFindings.length}
                  </div>
                </div>
                <div className="bg-[#0C0D12] px-3.5 py-2.5">
                  <div className="text-[11px] text-zinc-500">Integrity Cues</div>
                  <div className="font-mono-tabular text-base font-semibold text-zinc-100 mt-0.5">
                    {selectedScan.manipulationIndicators.length}
                  </div>
                </div>
                <div className="bg-[#0C0D12] px-3.5 py-2.5">
                  <div className="text-[11px] text-zinc-500">Pre-Share Actions</div>
                  <div className="font-mono-tabular text-base font-semibold text-[#C4BDFF] mt-0.5">
                    {selectedScan.preShareRecommendations.length}
                  </div>
                </div>
              </div>

              <div className="space-y-4 text-xs leading-relaxed">
                <div>
                  <div className="text-zinc-500 mb-1">Extracted summary</div>
                  <p className="text-zinc-200">{selectedScan.extractedTextSummary}</p>
                </div>

                <div className="pt-3 border-t border-white/[0.06]">
                  <div className="text-zinc-500 mb-1.5 flex items-center gap-1.5">
                    {selectedScan.sensitivePiiFindings.length > 0 ? (
                      <AlertTriangle className="h-3.5 w-3.5 text-amber-300" />
                    ) : (
                      <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                    )}
                    <span>Sensitive PII & location exposure findings</span>
                  </div>
                  {selectedScan.sensitivePiiFindings.length === 0 ? (
                    <p className="text-emerald-400">No sensitive PII indicators detected.</p>
                  ) : (
                    <ul className="space-y-1 text-zinc-200 list-disc list-inside">
                      {selectedScan.sensitivePiiFindings.map((f, i) => (
                        <li key={i}>{f}</li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="pt-3 border-t border-white/[0.06]">
                  <div className="text-zinc-500 mb-1.5">Misleading / synthetic content indicators</div>
                  <ul className="space-y-1 text-zinc-300 list-disc list-inside">
                    {selectedScan.manipulationIndicators.map((m, i) => (
                      <li key={i}>{m}</li>
                    ))}
                  </ul>
                </div>

                <div className="pt-3 border-t border-white/[0.06]">
                  <div className="text-zinc-500 mb-1">Privacy risk explanation</div>
                  <p className="text-zinc-300">{selectedScan.privacyRiskExplanation}</p>
                </div>

                <div className="pt-3 border-t border-white/[0.06]">
                  <div className="text-zinc-500 mb-1.5">Recommended pre-share actions</div>
                  <ul className="space-y-1 text-[#C4BDFF] list-decimal list-inside">
                    {selectedScan.preShareRecommendations.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                </div>

                <div className="pt-3 border-t border-white/[0.06]">
                  <div className="text-zinc-500 mb-1">Confidence & limitations</div>
                  <p className="text-zinc-400">{selectedScan.confidenceAndLimitations}</p>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-xl bg-[#111218] border border-white/[0.08] p-12 text-center space-y-2">
              <Eye className="h-8 w-8 text-zinc-500 mx-auto" />
              <div className="text-sm font-medium text-white">No Content Protection scans yet</div>
              <p className="text-xs text-zinc-400 max-w-md mx-auto">
                Upload an image, screenshot, document, or caption on the left to check for accidental PII exposure before publishing.
              </p>
            </div>
          )}

          {/* Scan History */}
          {workspace.contentScans.length > 0 && (
            <div className="rounded-xl bg-[#111218] border border-white/[0.08] p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h3 className="font-display text-base font-semibold text-white">
                  Inspection History ({filteredScans.length})
                </h3>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="h-3.5 w-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="search"
                      value={historySearch}
                      onChange={(e) => setHistorySearch(e.target.value)}
                      placeholder="Filter scans..."
                      className="pl-8 pr-2.5 py-1.5 rounded-md bg-[#09090D] border border-white/[0.1] text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#7C6CF6] w-36"
                    />
                  </div>
                  <select
                    value={historyTypeFilter}
                    onChange={(e) =>
                      setHistoryTypeFilter(
                        e.target.value as
                          | 'all'
                          | 'text'
                          | 'image'
                          | 'screenshot'
                          | 'document'
                          | 'biometric_reference',
                      )
                    }
                    className="rounded-md bg-[#09090D] border border-white/[0.1] px-2.5 py-1.5 text-xs text-zinc-200 focus:outline-none"
                  >
                    <option value="all">All Modes</option>
                    <option value="screenshot">Screenshot</option>
                    <option value="image">Image</option>
                    <option value="document">Document</option>
                    <option value="text">Caption / Text</option>
                    <option value="biometric_reference">Portrait Hygiene</option>
                  </select>
                </div>
              </div>

              {filteredScans.length === 0 ? (
                <div className="py-8 text-center space-y-2 border-t border-white/[0.06]">
                  <div className="text-xs text-zinc-400">No scans match your filter.</div>
                  <button
                    type="button"
                    onClick={() => {
                      setHistorySearch('');
                      setHistoryTypeFilter('all');
                    }}
                    className="px-3 py-1.5 rounded-md bg-white/[0.08] hover:bg-white/[0.14] text-xs font-medium text-white cursor-pointer"
                  >
                    Reset filters
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-white/[0.06]">
                  {filteredScans.map((scan) => (
                    <button
                      key={scan.id}
                      type="button"
                      onClick={() => setSelectedScanId(scan.id)}
                      className={`w-full py-3 px-2 text-left flex items-center justify-between gap-4 rounded transition-colors cursor-pointer ${
                        selectedScan?.id === scan.id ? 'bg-white/[0.06]' : 'hover:bg-white/[0.03]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs text-zinc-400">
                          <span>{scan.inputType.replace('_', ' ')}</span>
                          <span className="mx-1.5 text-zinc-600">·</span>
                          <span>{scan.sensitivePiiFindings.length} PII findings</span>
                          {scan.fileName && (
                            <>
                              <span className="mx-1.5 text-zinc-600">·</span>
                              <span>{scan.fileName}</span>
                            </>
                          )}
                        </div>
                        <div className="text-sm text-zinc-100 truncate mt-0.5">{scan.title}</div>
                      </div>
                      <span className="font-mono-tabular text-xs text-zinc-500 shrink-0">
                        {new Date(scan.createdAt).toLocaleDateString()}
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
  );
}
