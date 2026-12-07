import "server-only"; // 구글 비밀값·토큰은 서버에서만

import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

// 주소록 읽기·쓰기 + 연결한 구글 계정 이메일 표시용
export const GOOGLE_SCOPES = ["openid", "email", "https://www.googleapis.com/auth/contacts"];
export const CALLBACK_PATH = "/api/google/callback";
export const STATE_COOKIE = "google_oauth_state";

export function googleConfig() {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const key = process.env.GOOGLE_TOKEN_KEY;
  if (!clientId || !clientSecret || !key) return null;
  return { clientId, clientSecret, key: Buffer.from(key, "base64") };
}

// ── 토큰 암호화 (AES-256-GCM). DB에는 암호문만 저장 ──────────
export function encryptToken(plain: string, key: Buffer) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), enc].map((b) => b.toString("base64")).join(".");
}

export function decryptToken(stored: string, key: Buffer) {
  const [iv, tag, enc] = stored.split(".").map((s) => Buffer.from(s, "base64"));
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(enc), decipher.final()]).toString("utf8");
}

// ── 구글 OAuth ──────────
export function buildAuthUrl(clientId: string, redirectUri: string, state: string) {
  const u = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  u.search = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: GOOGLE_SCOPES.join(" "),
    access_type: "offline", // 갱신 토큰 받기 (앱이 나중에도 주소록에 접근)
    prompt: "consent",
    state,
  }).toString();
  return u.toString();
}

type TokenResponse = { access_token: string; refresh_token?: string; id_token?: string; expires_in: number };

async function tokenRequest(body: Record<string, string>): Promise<TokenResponse> {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(body),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`구글 토큰 요청 실패 (${res.status}): ${(await res.text()).slice(0, 300)}`);
  return res.json();
}

export function exchangeCode(code: string, redirectUri: string, cfg: { clientId: string; clientSecret: string }) {
  return tokenRequest({
    code,
    client_id: cfg.clientId,
    client_secret: cfg.clientSecret,
    redirect_uri: redirectUri,
    grant_type: "authorization_code",
  });
}

export async function refreshAccessToken(refreshToken: string, cfg: { clientId: string; clientSecret: string }) {
  const t = await tokenRequest({
    refresh_token: refreshToken,
    client_id: cfg.clientId,
    client_secret: cfg.clientSecret,
    grant_type: "refresh_token",
  });
  return t.access_token;
}

export async function revokeToken(token: string) {
  await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(token)}`, {
    method: "POST",
    signal: AbortSignal.timeout(10_000),
  }).catch(() => undefined); // 이미 끊겼어도 괜찮다
}

// 구글이 직접 보내 준 id_token 에서 이메일만 꺼낸다 (표시용)
export function emailFromIdToken(idToken: string | undefined) {
  if (!idToken) return null;
  try {
    const payload = JSON.parse(Buffer.from(idToken.split(".")[1], "base64url").toString("utf8"));
    return typeof payload.email === "string" ? payload.email : null;
  } catch {
    return null;
  }
}
