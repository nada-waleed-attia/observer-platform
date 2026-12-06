// EDIT BY NADA: Only the three existing authentication contracts; backend cookies remain the sole session authority.
type AuthResponse = { success?: boolean; error?: unknown; message?: unknown; url?: unknown };
type LoginPortal = { accountType: "customer" | "employee" };
export const AUTH_DESTINATION = "/index.html";
export const CALLBACK_REDIRECT_DELAY = 400;

// EDIT BY NADA: Never display a password/token even if an upstream error echoes its literal or URL-encoded form.
export function safeAuthMessage(value: unknown, fallback: string, secrets: readonly string[] = []): string {
  if (typeof value !== "string" || !value) return fallback;
  let result = value;
  for (const secret of secrets) {
    if (!secret) continue;
    const forms = [secret];
    try { forms.push(encodeURIComponent(secret), encodeURI(secret), new URLSearchParams({ value: secret }).toString().slice(6)); } catch { /* EDIT BY NADA: An ill-formed Unicode secret must still be redacted literally. */ }
    for (const form of forms) if (form) result = result.split(form).join("[redacted]");
  }
  return result;
}

async function json(response: Response): Promise<AuthResponse> {
  let data: unknown;
  try { data = await response.json(); } catch { throw new Error("Server returned an invalid response."); }
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("Server returned an invalid response.");
  return data as AuthResponse;
}

export async function credentialsLogin(username: string, password: string, portal?: LoginPortal): Promise<void> {
  try {
    const response = await fetch("/api/login", {
      method: "POST", credentials: "same-origin", cache: "no-store", redirect: "error",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: username.trim(), password, ...portal }),
    });
    const data = await json(response);
    // EDIT BY NADA: The original credentials page decides from data.success; no new user-response fields are required.
    if (!data.success) throw new Error(safeAuthMessage(data.error, "Login failed", [password]));
  } catch (cause) {
    throw new Error(safeAuthMessage(cause instanceof Error ? cause.message : undefined, "Login failed", [password]));
  }
}

export async function wialonLoginUrl(): Promise<string> {
  const response = await fetch("/api/wialon-oauth-url", { credentials: "same-origin", cache: "no-store", redirect: "error" });
  const data = await json(response);
  if (!data.success) throw new Error(safeAuthMessage(data.error, "Wialon login is not configured yet"));
  // EDIT BY NADA: Use the server's exact URL without inventing OAuth parameters, domains, or callback configuration.
  // Reject non-web schemes/embedded credentials rather than treating malformed configuration as an executable destination.
  if (typeof data.url !== "string") throw new Error("Wialon login is not configured yet");
  let url: URL;
  try { url = new URL(data.url); } catch { throw new Error("Wialon login is not configured yet"); }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) throw new Error("Wialon login is not configured yet");
  return data.url;
}

export function callbackAccessToken(hash: string, search: string): string | null {
  const fragment = new URLSearchParams(hash.startsWith("#") ? hash.substring(1) : hash).get("access_token");
  if (fragment) return fragment;
  return new URLSearchParams(search).get("access_token") || null;
}

export async function exchangeWialonToken(accessToken: string): Promise<void> {
  try {
    const response = await fetch("/api/login/wialon-token", {
      method: "POST", credentials: "include", cache: "no-store", redirect: "error",
      headers: { "Content-Type": "application/json" }, body: JSON.stringify({ access_token: accessToken }),
    });
    const data = await json(response);
    if (!response.ok || !data.success) throw new Error(safeAuthMessage(data.error || data.message, `Login failed (${response.status})`, [accessToken]));
  } catch (cause) {
    throw new Error(safeAuthMessage(cause instanceof Error ? cause.message : undefined, "Unable to complete Wialon login.", [accessToken]));
  }
}
