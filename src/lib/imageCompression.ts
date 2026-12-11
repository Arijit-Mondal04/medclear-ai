export const MAX_NON_IMAGE_UPLOAD_BYTES = Math.floor(3.2 * 1024 * 1024); // ~3.2 MB safe under Vercel 4.5 MB limit
export const MAX_IMAGE_EDGE_PX = 1800;
export const IMAGE_RECOMPRESS_THRESHOLD_BYTES = Math.floor(1.5 * 1024 * 1024); // 1.5 MB

export const PDF_UPLOAD_LIMIT_ERROR =
  'PDF exceeds the 3.2 MB upload limit. Please upload a smaller PDF or take a clear photo/screenshot of the report.';

export const PAYLOAD_413_ERROR =
  'The uploaded file is too large for the server limit (4.5 MB). Please upload a smaller PDF or a compressed photo.';

export function computeScaledDimensions(
  width: number,
  height: number,
  maxEdge = MAX_IMAGE_EDGE_PX
): { width: number; height: number } {
  if (width <= 0 || height <= 0) {
    return { width: 1, height: 1 };
  }
  const longest = Math.max(width, height);
  if (longest <= maxEdge) {
    return { width: Math.round(width), height: Math.round(height) };
  }
  const scale = maxEdge / longest;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

export function validateUploadPayloadSize(
  file: File,
  maxBytes = MAX_NON_IMAGE_UPLOAD_BYTES
): { valid: true } | { valid: false; error: string } {
  const isImage = file.type.toLowerCase().startsWith('image/');
  if (!isImage && file.size > maxBytes) {
    return { valid: false, error: PDF_UPLOAD_LIMIT_ERROR };
  }
  if (isImage && file.size > maxBytes) {
    return {
      valid: false,
      error:
        'Image exceeds the 3.2 MB upload limit after optimization. Please crop or upload a smaller photo.',
    };
  }
  return { valid: true };
}

export async function parseApiResponseSafe<T>(
  response: Response,
  fallbackError: string
): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  if (response.status === 413) {
    return { ok: false, error: PAYLOAD_413_ERROR };
  }

  let rawText = '';
  try {
    rawText = await response.text();
  } catch {
    return { ok: false, error: fallbackError };
  }

  let parsed: unknown = null;
  if (rawText.trim().length > 0) {
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = null;
    }
  }

  if (!response.ok) {
    if (
      parsed &&
      typeof parsed === 'object' &&
      'error' in parsed &&
      typeof (parsed as Record<string, unknown>).error === 'string' &&
      (parsed as Record<string, string>).error.trim().length > 0
    ) {
      return { ok: false, error: (parsed as Record<string, string>).error };
    }

    const plainText = rawText.trim();
    if (plainText && !plainText.startsWith('<')) {
      return { ok: false, error: plainText.slice(0, 220) };
    }

    return { ok: false, error: fallbackError };
  }

  if (parsed === null) {
    return { ok: false, error: fallbackError };
  }

  return { ok: true, data: parsed as T };
}

function canvasToJpegBlob(
  canvas: HTMLCanvasElement,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/jpeg', quality);
  });
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Failed to decode image file.'));
    };
    img.src = url;
  });
}

function toJpegFileName(originalName: string): string {
  const trimmed = originalName.trim() || 'lab-report';
  const withoutExt = trimmed.replace(/\.[^.]+$/, '');
  return `${withoutExt || 'lab-report'}.jpg`;
}

/**
 * Compresses browser image uploads on an offscreen canvas (longest edge <= 1800px,
 * JPEG quality 0.85 or 0.75 when > 1.5 MB). Non-image files (e.g. PDFs) pass through untouched.
 */
export async function compressImageForUpload(file: File): Promise<File> {
  if (!file.type.toLowerCase().startsWith('image/')) {
    return file;
  }
  if (typeof document === 'undefined') {
    return file;
  }

  let bitmap: ImageBitmap | null = null;
  let fallbackImg: HTMLImageElement | null = null;

  try {
    if (typeof createImageBitmap === 'function') {
      try {
        bitmap = await createImageBitmap(file);
      } catch {
        fallbackImg = await loadImageElement(file);
      }
    } else {
      fallbackImg = await loadImageElement(file);
    }

    const naturalWidth = bitmap ? bitmap.width : (fallbackImg?.naturalWidth ?? 0);
    const naturalHeight = bitmap ? bitmap.height : (fallbackImg?.naturalHeight ?? 0);
    if (naturalWidth <= 0 || naturalHeight <= 0) {
      return file;
    }

    const { width, height } = computeScaledDimensions(
      naturalWidth,
      naturalHeight,
      MAX_IMAGE_EDGE_PX
    );

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return file;
    }

    // Fill white background so transparent PNG text remains crisp after JPEG conversion
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);

    if (bitmap) {
      ctx.drawImage(bitmap, 0, 0, width, height);
    } else if (fallbackImg) {
      ctx.drawImage(fallbackImg, 0, 0, width, height);
    }

    let compressedBlob = await canvasToJpegBlob(canvas, 0.85);
    if (!compressedBlob) {
      return file;
    }

    if (compressedBlob.size > IMAGE_RECOMPRESS_THRESHOLD_BYTES) {
      const tighterBlob = await canvasToJpegBlob(canvas, 0.75);
      if (tighterBlob) {
        compressedBlob = tighterBlob;
      }
    }

    return new File([compressedBlob], toJpegFileName(file.name), {
      type: 'image/jpeg',
      lastModified: file.lastModified,
    });
  } catch {
    return file;
  } finally {
    bitmap?.close();
  }
}
