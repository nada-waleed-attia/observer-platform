"use client";
// EDIT BY NADA: Preserve the established secure credentials and Wialon flows while giving Observer sign-in a clear, accessible form.
import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { FiArrowRight, FiLock, FiUser } from "react-icons/fi";
import AuthFrame from "./AuthFrame";
import { AUTH_DESTINATION, credentialsLogin, safeAuthMessage, wialonLoginUrl } from "./auth-api";

export default function Login({ employee = false }: { employee?: boolean }) { return <AuthFrame kind="login" employee={employee}><LoginForm employee={employee} /></AuthFrame>; }
function LoginForm({ employee }: { employee: boolean }) {
  const [pending, setPending] = useState<"credentials" | "wialon" | null>(null);
  const [error, setError] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const locked = useRef(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (locked.current) return;
    const values = new FormData(event.currentTarget);
    const username = String(values.get("username") ?? ""), password = String(values.get("password") ?? "");
    if (!username.trim() || !password) {
      setError("Enter your username or email and password.");
      return;
    }
    locked.current = true; setPending("credentials"); setError("");
    try { await credentialsLogin(username, password, { accountType: employee ? "employee" : "customer" }); window.location.assign(AUTH_DESTINATION); }
    catch (cause) { setError(safeAuthMessage(cause instanceof Error ? cause.message : undefined, "Login failed", [password])); locked.current = false; setPending(null); }
  }

  async function wialon() {
    if (locked.current) return;
    locked.current = true; setPending("wialon"); setError("");
    try { window.location.assign(await wialonLoginUrl()); }
    catch (cause) {
      setError(safeAuthMessage(cause instanceof Error ? cause.message : undefined, "Wialon login is not configured yet"));
      locked.current = false; setPending(null);
    }
  }

  return <div className="auth-login-card">
    <span className="auth-portal-icon">{employee ? <FiLock /> : <FiUser />}</span>
    <p className="auth-login-eyebrow">{employee ? "EMPLOYEE PORTAL" : "CUSTOMER PORTAL"}</p>
    <h2 id="wialon-login-title">{employee ? "Hello, team." : "Welcome back."}</h2>
    <p className="auth-login-card-copy">{employee ? "Sign in to your team workspace." : "Sign in to keep your world moving."}</p>
    <form id="login-form" className="observer-login-form" onSubmit={event => void submit(event)} aria-busy={pending !== null}>
      <div className="field"><div className="field-header"><label htmlFor="username">Username or email</label></div><input type="text" id="username" name="username" autoComplete="username" placeholder="Enter your username or email" aria-invalid={Boolean(error)} aria-describedby={error ? "error-msg" : undefined} required onChange={() => error && setError("")} /></div>
      <div className="field password-field"><div className="field-header"><label htmlFor="password">Password</label></div><div className="auth-password-control"><input type={passwordVisible ? "text" : "password"} id="password" name="password" autoComplete="current-password" placeholder="Enter your password" aria-invalid={Boolean(error)} aria-describedby={error ? "error-msg" : undefined} required onChange={() => error && setError("")} /><button type="button" className="auth-password-toggle" onClick={() => setPasswordVisible(visible => !visible)} aria-label={passwordVisible ? "Hide password" : "Show password"} aria-pressed={passwordVisible} disabled={pending !== null}>{passwordVisible ? "Hide" : "Show"}</button></div></div>
      {error ? <div className="error-msg" id="error-msg" role="alert">{error}</div> : null}
      <button type="submit" id="submit-btn" className="auth-login-submit" disabled={pending !== null}>{pending === "credentials" ? "Signing in..." : "Sign in"}<FiArrowRight /></button>
    </form>
    {!employee && <><div className="auth-login-divider" aria-hidden="true"><span>or</span></div>
    <button type="button" className="auth-login-wialon" id="passkey-btn" disabled={pending !== null} onClick={() => void wialon()}>
      {pending === "wialon" ? "Connecting to Wialon..." : "Continue with Wialon"}
    </button>
    <p className="auth-login-help">Wialon users enter their email and password on Wialon’s secure page. Your password is never shared with Observer.</p></>}
    <div className="auth-portal-switch">{employee ? "Here for your fleet?" : "Part of the Observer team?"} <Link href={employee ? "/login.html" : "/employee-login.html"} aria-disabled={pending !== null} onClick={event => { if (pending !== null) event.preventDefault(); }}>{employee ? "Customer sign in" : "Employee"}<FiArrowRight /></Link></div>
  </div>;
}
