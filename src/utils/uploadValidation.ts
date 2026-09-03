/**
 * Video upload validation constants and helpers.
 *
 * Centralised here so the constraints can be imported by both the UI
 * component and the test suite without duplicating magic values.
 */

export const MAX_VIDEO_BYTES = 100 * 1024 * 1024; // 100 MB
export const ALLOWED_EXTENSIONS = /\.(mp4|webm)$/i;
export const ALLOWED_MIME_TYPES = ['video/mp4', 'video/webm'] as const;

export type UploadValidationError =
  | 'missing-file'
  | 'file-too-large'
  | 'invalid-extension'
  | 'invalid-mime-type';

export interface UploadValidationResult {
  valid: boolean;
  error: UploadValidationError | null;
  errorMessage: string | null;
}

/**
 * Validate a video file against the prototype constraints:
 *  - Must be non-null / have a name
 *  - Must be ≤ 100 MB
 *  - Must have a .mp4 or .webm extension (case-insensitive)
 *  - MIME type, when present, must be one of the allowed video MIME types
 */
export function validateVideoFile(
  file: File | null | undefined,
): UploadValidationResult {
  if (!file || !file.name) {
    return { valid: false, error: 'missing-file', errorMessage: 'No file selected.' };
  }

  if (file.size > MAX_VIDEO_BYTES) {
    return {
      valid: false,
      error: 'file-too-large',
      errorMessage: 'Video exceeds the 100 MB prototype limit.',
    };
  }

  if (!ALLOWED_EXTENSIONS.test(file.name)) {
    return {
      valid: false,
      error: 'invalid-extension',
      errorMessage:
        'Use an MP4 or WebM video. MOV and unsupported codecs cannot be analyzed in this browser.',
    };
  }

  // Some browsers don't populate file.type; only reject when it IS present
  // and doesn't match.
  if (file.type && !ALLOWED_MIME_TYPES.includes(file.type as any)) {
    return {
      valid: false,
      error: 'invalid-mime-type',
      errorMessage:
        'Use an MP4 or WebM video. MOV and unsupported codecs cannot be analyzed in this browser.',
    };
  }

  return { valid: true, error: null, errorMessage: null };
}
