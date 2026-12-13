import { authFetch } from './firebase.ts';

export interface UploadedFilePayload {
  fileName: string;
  mimeType: string;
  base64Data: string;
  byteSize: number;
  previewUrl: string | null;
}

const ALLOWED_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/pdf',
  'text/plain',
]);

export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // 4 MB

function inferMimeType(file: File): string {
  const rawType = file.type.toLowerCase().trim();
  if (rawType === 'image/jpg') return 'image/jpeg';
  if (ALLOWED_MIMES.has(rawType)) return rawType;

  const lowerName = file.name.toLowerCase();
  if (lowerName.endsWith('.png')) return 'image/png';
  if (lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg')) return 'image/jpeg';
  if (lowerName.endsWith('.webp')) return 'image/webp';
  if (lowerName.endsWith('.pdf')) return 'application/pdf';
  if (lowerName.endsWith('.txt')) return 'text/plain';
  return rawType;
}

export async function readFileForUpload(file: File): Promise<UploadedFilePayload> {
  const mimeType = inferMimeType(file);
  if (!ALLOWED_MIMES.has(mimeType)) {
    throw new Error('Unsupported file format. Accepted formats: PNG, JPG, WEBP, PDF, TXT.');
  }
  if (file.size <= 0 || file.size > MAX_UPLOAD_BYTES) {
    throw new Error('File must be between 1 byte and 4 MB.');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.readAsDataURL(file);
  });

  const commaIdx = dataUrl.indexOf(',');
  const base64Data = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  const previewUrl = mimeType.startsWith('image/') ? dataUrl : null;

  return {
    fileName: file.name,
    mimeType,
    base64Data,
    byteSize: file.size,
    previewUrl,
  };
}

export async function downloadProtectedFile(apiPath: string, fallbackName: string): Promise<void> {
  const res = await authFetch(apiPath);
  if (!res.ok) {
    throw new Error('Unable to retrieve private file.');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fallbackName;
  a.click();
  URL.revokeObjectURL(url);
}
