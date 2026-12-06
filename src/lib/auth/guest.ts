export const GUEST_COOKIE_NAME = "memorya_guest";
export const GUEST_INACTIVITY_DAYS = 7;
export const GUEST_INACTIVITY_MS = GUEST_INACTIVITY_DAYS * 24 * 60 * 60 * 1000;

export interface GuestTokenPayload {
  id: string;
  sec: string;
  lastActiveAt: number;
}

function getGuestSigningSecret(): string {
  return (
    process.env.GUEST_COOKIE_SECRET?.trim() ||
    process.env.GEMINI_API_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
    "memorya-guest-dev-fallback-secret"
  );
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(str: string): Uint8Array | null {
  try {
    const padded = str.replace(/-/g, "+").replace(/_/g, "/") + "==".slice(0, (4 - (str.length % 4)) % 4);
    const binary = atob(padded);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      out[i] = binary.charCodeAt(i);
    }
    return out;
  } catch {
    return null;
  }
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  const enc = new TextEncoder().encode(secret);
  return globalThis.crypto.subtle.importKey(
    "raw",
    enc,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

export async function signGuestToken(payload: GuestTokenPayload): Promise<string> {
  const encodedBody = toBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const key = await importHmacKey(getGuestSigningSecret());
  const sigBuffer = await globalThis.crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(encodedBody),
  );
  const encodedSig = toBase64Url(new Uint8Array(sigBuffer));
  return `${encodedBody}.${encodedSig}`;
}

export async function verifyGuestToken(
  rawCookieValue: string | undefined | null,
): Promise<GuestTokenPayload | null> {
  if (!rawCookieValue || !rawCookieValue.includes(".")) return null;
  const parts = rawCookieValue.split(".");
  if (parts.length !== 2) return null;
  const [encodedBody, encodedSig] = parts;
  if (!encodedBody || !encodedSig) return null;

  const sigBytes = fromBase64Url(encodedSig);
  if (!sigBytes) return null;

  try {
    const key = await importHmacKey(getGuestSigningSecret());
    const sigBuffer = new ArrayBuffer(sigBytes.byteLength);
    new Uint8Array(sigBuffer).set(sigBytes);
    const ok = await globalThis.crypto.subtle.verify(
      "HMAC",
      key,
      sigBuffer,
      new TextEncoder().encode(encodedBody),
    );
    if (!ok) return null;

    const bodyBytes = fromBase64Url(encodedBody);
    if (!bodyBytes) return null;
    const parsed = JSON.parse(new TextDecoder().decode(bodyBytes)) as Partial<GuestTokenPayload>;
    if (
      typeof parsed.id !== "string" ||
      typeof parsed.sec !== "string" ||
      typeof parsed.lastActiveAt !== "number"
    ) {
      return null;
    }

    if (Date.now() - parsed.lastActiveAt > GUEST_INACTIVITY_MS) {
      return null;
    }

    return {
      id: parsed.id,
      sec: parsed.sec,
      lastActiveAt: parsed.lastActiveAt,
    };
  } catch {
    return null;
  }
}

export function createGuestCredentials(): GuestTokenPayload {
  const randomBytes = new Uint8Array(24);
  globalThis.crypto.getRandomValues(randomBytes);
  return {
    id: globalThis.crypto.randomUUID(),
    sec: toBase64Url(randomBytes),
    lastActiveAt: Date.now(),
  };
}
