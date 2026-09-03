import { describe, it, expect } from 'vitest';
import {
  validateVideoFile,
  MAX_VIDEO_BYTES,
  ALLOWED_EXTENSIONS,
  ALLOWED_MIME_TYPES,
} from '../uploadValidation';

function fakeFile(opts: { name: string; size?: number; type?: string }): File {
  // Allocate minimal content; override .size to report the desired value.
  // Node's File constructor ignores a size parameter so we patch it.
  const buf = new ArrayBuffer(Math.min(opts.size ?? 0, 1024));
  const file = new File([buf], opts.name, { type: opts.type ?? '' });
  if (opts.size !== undefined && opts.size > 1024) {
    Object.defineProperty(file, 'size', { value: opts.size, configurable: true });
  }
  return file;
}

describe('uploadValidation constants', () => {
  it('MAX_VIDEO_BYTES is 100 MB', () => {
    expect(MAX_VIDEO_BYTES).toBe(100 * 1024 * 1024);
  });

  it('ALLOWED_EXTENSIONS matches .mp4 and .webm (case-insensitive)', () => {
    expect(ALLOWED_EXTENSIONS.test('swing.mp4')).toBe(true);
    expect(ALLOWED_EXTENSIONS.test('swing.webm')).toBe(true);
    expect(ALLOWED_EXTENSIONS.test('swing.MP4')).toBe(true);
    expect(ALLOWED_EXTENSIONS.test('swing.WEBM')).toBe(true);
  });

  it('ALLOWED_EXTENSIONS rejects other extensions', () => {
    expect(ALLOWED_EXTENSIONS.test('swing.mov')).toBe(false);
    expect(ALLOWED_EXTENSIONS.test('swing.avi')).toBe(false);
    expect(ALLOWED_EXTENSIONS.test('swing.mkv')).toBe(false);
    expect(ALLOWED_EXTENSIONS.test('notavideo')).toBe(false);
  });

  it('ALLOWED_MIME_TYPES includes video/mp4 and video/webm', () => {
    expect(ALLOWED_MIME_TYPES).toContain('video/mp4');
    expect(ALLOWED_MIME_TYPES).toContain('video/webm');
    expect(ALLOWED_MIME_TYPES).toHaveLength(2);
  });
});

describe('validateVideoFile', () => {
  it('rejects null', () => {
    expect(validateVideoFile(null).valid).toBe(false);
    expect(validateVideoFile(null).error).toBe('missing-file');
  });

  it('rejects undefined', () => {
    expect(validateVideoFile(undefined).valid).toBe(false);
    expect(validateVideoFile(undefined).error).toBe('missing-file');
  });

  it('rejects file exceeding 100 MB', () => {
    const file = fakeFile({ name: 'huge.mp4', size: MAX_VIDEO_BYTES + 1, type: 'video/mp4' });
    const r = validateVideoFile(file);
    expect(r.valid).toBe(false);
    expect(r.error).toBe('file-too-large');
    expect(r.errorMessage).toContain('100 MB');
  });

  it('accepts file exactly at 100 MB boundary', () => {
    const file = fakeFile({ name: 'exact.mp4', size: MAX_VIDEO_BYTES, type: 'video/mp4' });
    expect(validateVideoFile(file).valid).toBe(true);
  });

  it('accepts a small file', () => {
    const file = fakeFile({ name: 'small.mp4', size: 1024 * 50, type: 'video/mp4' });
    expect(validateVideoFile(file).valid).toBe(true);
  });

  it('rejects .mov extension', () => {
    const r = validateVideoFile(fakeFile({ name: 'swing.mov', size: 1024, type: 'video/quicktime' }));
    expect(r.valid).toBe(false);
    expect(r.error).toBe('invalid-extension');
  });

  it('rejects .avi extension', () => {
    const r = validateVideoFile(fakeFile({ name: 'swing.avi', size: 1024, type: 'video/x-msvideo' }));
    expect(r.valid).toBe(false);
    expect(r.error).toBe('invalid-extension');
  });

  it('rejects .mkv extension', () => {
    const r = validateVideoFile(fakeFile({ name: 'swing.mkv', size: 1024 }));
    expect(r.valid).toBe(false);
    expect(r.error).toBe('invalid-extension');
  });

  it('accepts .mp4 and .webm', () => {
    expect(validateVideoFile(fakeFile({ name: 's.mp4', size: 1024, type: 'video/mp4' })).valid).toBe(true);
    expect(validateVideoFile(fakeFile({ name: 's.webm', size: 1024, type: 'video/webm' })).valid).toBe(true);
  });

  it('accepts .MP4 uppercase extension', () => {
    expect(validateVideoFile(fakeFile({ name: 'SWING.MP4', size: 1024, type: 'video/mp4' })).valid).toBe(true);
  });

  it('rejects non-video MIME type even with .mp4 extension', () => {
    const r = validateVideoFile(fakeFile({ name: 'fake.mp4', size: 1024, type: 'application/octet-stream' }));
    expect(r.valid).toBe(false);
    expect(r.error).toBe('invalid-mime-type');
  });

  it('rejects image MIME type with .mp4 extension', () => {
    const r = validateVideoFile(fakeFile({ name: 'image.mp4', size: 1024, type: 'image/png' }));
    expect(r.valid).toBe(false);
    expect(r.error).toBe('invalid-mime-type');
  });

  it('accepts .mp4 with empty MIME type (browser may not populate it)', () => {
    expect(validateVideoFile(fakeFile({ name: 'swing.mp4', size: 1024, type: '' })).valid).toBe(true);
  });

  it('oversized .mov gives file-too-large (checked before extension)', () => {
    const r = validateVideoFile(fakeFile({ name: 'huge.mov', size: MAX_VIDEO_BYTES + 1, type: 'video/quicktime' }));
    expect(r.valid).toBe(false);
    expect(r.error).toBe('file-too-large');
  });
});
