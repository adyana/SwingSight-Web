/**
 * Browser capability assessment (L2): report what's missing up front
 * instead of failing mid-analysis. Pure over an injected environment
 * shape so it is unit-testable; the recorder passes the real globals.
 * Soft policy (decision): missing capabilities produce a dismissible
 * warning banner, never a hard gate — analysis may still work.
 */
export interface CapabilityEnv {
  hasWebAssembly: boolean;
  hasWebGL: boolean;
  hasMediaDevices: boolean;
  hasIndexedDB: boolean;
}

export interface CapabilityReport {
  env: CapabilityEnv;
  /** Human-readable names of missing capabilities (empty = fully supported). */
  missing: string[];
}

export function assessCapabilities(env: CapabilityEnv): CapabilityReport {
  const missing: string[] = [];
  if (!env.hasWebAssembly) missing.push('WebAssembly (pose detection)');
  if (!env.hasWebGL) missing.push('WebGL (3D tracer)');
  if (!env.hasMediaDevices) missing.push('camera access (live recording)');
  if (!env.hasIndexedDB) missing.push('IndexedDB (session saving)');
  return { env, missing };
}

/** Probe the real browser environment. Never throws. */
export function probeBrowserCapabilities(): CapabilityReport {
  let hasWebGL = false;
  try {
    const canvas = document.createElement('canvas');
    hasWebGL = Boolean(
      canvas.getContext('webgl2') || canvas.getContext('webgl'),
    );
  } catch {
    hasWebGL = false;
  }
  return assessCapabilities({
    hasWebAssembly: typeof WebAssembly !== 'undefined',
    hasWebGL,
    hasMediaDevices: Boolean(navigator.mediaDevices?.getUserMedia),
    hasIndexedDB: 'indexedDB' in window,
  });
}
