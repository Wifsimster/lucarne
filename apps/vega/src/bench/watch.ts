import {photoUrl, type PlexServerTarget} from '@lucarne/plex';

export const IMAGE_TIMEOUT_MS = 10000;

export type Emit = (record: Record<string, unknown>) => void;

export function blurredUri(
  target: PlexServerTarget,
  art: string,
  width: number,
  height: number,
  blur: number,
): string {
  return photoUrl(target, art, width, height, {blur});
}

export function guard(ms: number, onTimeout: () => void): () => void {
  const handle = setTimeout(onTimeout, ms);
  return () => clearTimeout(handle);
}

export function watchImage(id: string, emit: Emit, uri: string) {
  const startedAt = Date.now();
  let settled = false;
  const cancel = guard(IMAGE_TIMEOUT_MS, () => {
    if (settled) return;
    emit({
      kind: 'error',
      id,
      reason: 'image-timeout',
      timeoutMs: IMAGE_TIMEOUT_MS,
      host: hostOf(uri),
    });
  });
  const settle = (event: 'load' | 'error', detail?: unknown) => {
    if (settled) return;
    settled = true;
    cancel();
    emit({
      kind: 'image',
      id,
      event,
      ms: Date.now() - startedAt,
      ...(detail === undefined ? {} : {detail: redact(detail)}),
    });
  };
  return {
    onLoad: () => settle('load'),
    onError: (error?: unknown) => settle('error', error),
    cancel,
  };
}

const TOKEN_PARAM =
  /([?&\s]?[\w-]*(?:token|auth|key|secret|password)[\w-]*=)[^&\s"']*/gi;

export function redact(text: unknown): string {
  return String(text).replace(TOKEN_PARAM, '$1***');
}

export function hostOf(uri: string): string {
  const match = /^[a-z]+:\/\/([^/?#]+)/i.exec(uri);
  return match ? match[1] : 'inconnu';
}
