import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

/**
 * Download grants: a self-contained, HMAC-signed ticket that lets a browser fetch a file
 * without presenting an API key. Minted by POST /v1/download-links for an authenticated
 * caller; redeemed by GET /v1/file before `exp`.
 *
 * The grant binds the exact download parameters, so a leaked link can only fetch that one
 * file within its TTL — it cannot be widened into arbitrary downloads. It is NOT single-use
 * (browsers retry and probe a download), so `jti` lets the route cap how often one grant is redeemed.
 */
export interface DownloadGrant {
  keyId: string;
  accountId: string;
  /** Unique id of this grant, the handle for the redemption cap. Absent on grants minted before it existed. */
  jti?: string;
  url: string;
  kind: 'video' | 'audio';
  maxHeight?: number;
  audioFormat?: 'original' | 'mp3';
  /** Render the video as a 512×512 GIF sticker. */
  sticker?: boolean;
  /** Unix seconds. */
  exp: number;
}

export const DOWNLOAD_GRANT_TTL_SECONDS = 15 * 60;

export const newGrantId = (): string => randomBytes(12).toString('base64url');

/** The pepper also hashes API keys, signs registration puzzles and fingerprints: a prefix keeps each use apart. */
const mac = (secret: string, payload: string): Buffer => createHmac('sha256', secret).update(`grant:${payload}`).digest();

export function signDownloadGrant(secret: string, grant: DownloadGrant): string {
  const payload = Buffer.from(JSON.stringify(grant), 'utf8').toString('base64url');
  return `${payload}.${mac(secret, payload).toString('base64url')}`;
}

/** Returns the grant, or null when the token is malformed, forged or expired. */
export function verifyDownloadGrant(secret: string, token: string, nowMs = Date.now()): DownloadGrant | null {
  const dot = token.lastIndexOf('.');
  if (dot <= 0) return null;
  const payload = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  const want = mac(secret, payload);
  const got = Buffer.from(sig, 'base64url');
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  try {
    const grant = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as DownloadGrant;
    if (typeof grant.exp !== 'number' || grant.exp * 1000 <= nowMs) return null;
    if (!grant.keyId || !grant.accountId || typeof grant.url !== 'string' || grant.url.length === 0) return null;
    if (grant.kind !== 'video' && grant.kind !== 'audio') return null;
    return grant;
  } catch {
    return null;
  }
}
