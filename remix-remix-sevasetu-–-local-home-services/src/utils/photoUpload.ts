export const MIN_WORK_PHOTOS = 3;
export const MAX_WORK_PHOTOS = 6;
export const MAX_PHOTO_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export const ALLOWED_PHOTO_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export const ALLOWED_PHOTO_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'] as const;

export interface PhotoFileLike {
  name: string;
  size: number;
  type: string;
  lastModified?: number;
}

export interface PhotoSelectionResult<T extends PhotoFileLike> {
  accepted: T[];
  rejectedErrors: string[];
  exceededMaxLimit: boolean;
  duplicatesSkipped: number;
}

export interface UploadedPhotoFileInfo {
  originalName: string;
  url: string;
  size: number;
  mimeType: string;
}

export interface MultiPhotoUploadResponse {
  urls: string[];
  files: UploadedPhotoFileInfo[];
  count: number;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function hasAllowedPhotoExtension(fileName: string): boolean {
  const lower = fileName.trim().toLowerCase();
  return ALLOWED_PHOTO_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

export function isAllowedPhotoMimeOrExt(file: Pick<PhotoFileLike, 'name' | 'type'>): boolean {
  const mime = (file.type || '').trim().toLowerCase();
  if (mime) {
    if (mime === 'image/jpg') return true;
    return (ALLOWED_PHOTO_MIME_TYPES as readonly string[]).includes(mime);
  }
  return hasAllowedPhotoExtension(file.name);
}

export function validatePhotoFile(file: PhotoFileLike): string | null {
  if (!isAllowedPhotoMimeOrExt(file)) {
    return `${file.name} is not a valid image`;
  }
  if (file.size <= 0) {
    return `${file.name} is empty`;
  }
  if (file.size > MAX_PHOTO_SIZE_BYTES) {
    return `${file.name} is larger than 5 MB`;
  }
  return null;
}

export function getPhotoIdentityKey(file: Pick<PhotoFileLike, 'name' | 'size' | 'lastModified'>): string {
  return `${file.name}::${file.size}::${file.lastModified ?? 0}`;
}

export function processPhotoSelection<
  E extends Pick<PhotoFileLike, 'name' | 'size' | 'lastModified'>,
  T extends PhotoFileLike,
>(
  existing: E[],
  incoming: T[],
  maxPhotos = MAX_WORK_PHOTOS
): PhotoSelectionResult<T> {
  const seenKeys = new Set(existing.map((item) => getPhotoIdentityKey(item)));
  const rejectedErrors: string[] = [];
  const validCandidates: T[] = [];
  let duplicatesSkipped = 0;

  for (const file of incoming) {
    const key = getPhotoIdentityKey(file);
    if (seenKeys.has(key)) {
      duplicatesSkipped += 1;
      continue;
    }
    const err = validatePhotoFile(file);
    if (err) {
      rejectedErrors.push(err);
      continue;
    }
    seenKeys.add(key);
    validCandidates.push(file);
  }

  const remainingSlots = Math.max(0, maxPhotos - existing.length);
  const exceededMaxLimit = validCandidates.length > remainingSlots;
  const accepted = validCandidates.slice(0, remainingSlots);

  return {
    accepted,
    rejectedErrors,
    exceededMaxLimit,
    duplicatesSkipped,
  };
}

export function orderPhotosWithCover<T extends { id: string }>(
  items: T[],
  coverId: string | null | undefined
): T[] {
  if (!coverId || items.length <= 1) return items;
  const coverItem = items.find((item) => item.id === coverId);
  if (!coverItem) return items;
  return [coverItem, ...items.filter((item) => item.id !== coverId)];
}

export function uploadPhotosMultipart(
  files: File[],
  onProgress?: (percent: number) => void
): Promise<MultiPhotoUploadResponse> {
  return new Promise((resolve, reject) => {
    if (files.length === 0) {
      resolve({ urls: [], files: [], count: 0 });
      return;
    }

    const formData = new FormData();
    for (const file of files) {
      formData.append('photos', file);
    }

    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/uploads/photos');
    // Note: intentionally NOT setting Content-Type header so browser adds multipart boundary

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0 && onProgress) {
        const pct = Math.min(99, Math.max(5, Math.round((event.loaded / event.total) * 100)));
        onProgress(pct);
      }
    };

    xhr.onload = () => {
      let parsed: Record<string, unknown> = {};
      try {
        parsed = JSON.parse(xhr.responseText || '{}') as Record<string, unknown>;
      } catch {
        parsed = {};
      }

      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(100);
        const urls = Array.isArray(parsed.urls)
          ? parsed.urls.filter((u): u is string => typeof u === 'string')
          : [];
        const uploadedFiles = Array.isArray(parsed.files)
          ? (parsed.files as UploadedPhotoFileInfo[])
          : [];
        resolve({
          urls,
          files: uploadedFiles,
          count: typeof parsed.count === 'number' ? parsed.count : urls.length,
        });
        return;
      }

      const errorMessage =
        typeof parsed.error === 'string' && parsed.error.trim()
          ? parsed.error
          : `Upload failed with status ${xhr.status}`;
      reject(new Error(errorMessage));
    };

    xhr.onerror = () => {
      reject(new Error('Network error while uploading photos. Please check your connection and retry.'));
    };

    xhr.onabort = () => {
      reject(new Error('Photo upload was cancelled.'));
    };

    xhr.send(formData);
  });
}
