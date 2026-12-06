// EDIT BY NADA: Opt-in server-side Next rewrites reuse Express; this module never opens a connection.
/** @param {Record<string, string | undefined>} env */
export function stagingRewrites(env = process.env) {
  const value = env.OBSERVER_EXPRESS_ORIGIN?.trim();
  if (!value) return [];
  if (env.OBSERVER_STAGING_ISOLATED !== "true") throw new Error("Staging isolation must be approved before configuring Express.");
  const origin = new URL(value);
  if (!["http:","https:"].includes(origin.protocol) || !["127.0.0.1","[::1]"].includes(origin.hostname) || origin.username || origin.password || origin.pathname !== "/" || origin.search || origin.hash) {
    throw new Error("Express must be a credential-free loopback origin inside the isolated Staging host.");
  }
  if ((origin.port || (origin.protocol === "https:" ? "443" : "80")) === (env.PORT || "3000")) throw new Error("Express and Next must use different ports.");
  // EDIT BY NADA: Next's native proxy preserves methods/body/cookie headers; do not implement a second API/auth server.
  // EDIT BY NADA: Preserve the existing workspace allowlist; SMS additions require their own explicit opt-in below.
  // EDIT BY NADA: Operational screens are forwarded only in explicitly approved isolated Staging.
  const sources = ["/api/me","/api/logout","/api/dashboard","/api/reports/view","/api/reports/view-sensors","/api/reports/export","/api/reports/export-sensors","/api/reports/export-pdf","/api/maintenance","/api/maintenance/:path*","/api/installations","/api/installations/:path*"];
  // EDIT BY NADA: Add only production SMS dependencies, never /api/* or /api/sms/:path*; no default target or activation.
  // Shared /api/me and /api/logout are already present. Backend methods, permissions and cookies remain authoritative.
  if (env.OBSERVER_STAGING_SMS_ENABLED === "true") sources.push(
    "/api/sms/units", "/api/contacts/groups", "/api/contacts", "/api/contacts/:id",
    "/api/sms/send", "/api/sms/report", "/api/sms/report/export",
    "/api/sms/quota-settings", "/api/sms/status", "/api/server-ip"
  );
  return sources.map(source=>({source,destination:`${origin.origin}${source}`}));
}
