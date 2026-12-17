// Service worker registration (ARQUITECTURA §13, destino A). Only the `pwa` build registers it:
// the `single` build (Claude artifact, WebView, HTML file) never does, and embed mode does not
// depend on it (§11.2). Every failure is swallowed: the app works the same without it.

export type SwStatus =
  'skipped-target' | 'skipped-embed' | 'unsupported' | 'insecure' | 'registered' | 'failed';

export interface SwEnv {
  target: string;
  embed: boolean;
  isSecureContext: boolean;
  /** `navigator.serviceWorker`, absent in sandboxed frames and old browsers. */
  container?: { register(url: string, opts?: { scope?: string }): Promise<unknown> } | undefined;
  swUrl?: string;
}

export async function registerServiceWorker(env: SwEnv): Promise<SwStatus> {
  if (env.target !== 'pwa') return 'skipped-target';
  if (env.embed) return 'skipped-embed';
  if (!env.isSecureContext) return 'insecure';
  if (!env.container) return 'unsupported';
  try {
    await env.container.register(env.swUrl ?? './sw.js', { scope: './' });
    return 'registered';
  } catch {
    return 'failed';
  }
}
