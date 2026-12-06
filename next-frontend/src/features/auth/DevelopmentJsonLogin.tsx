"use client";

// EDIT BY NADA: Customers enter directly; employee departments use verified administrator accounts.
import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FiArrowRight, FiEye, FiEyeOff, FiLock, FiUser } from "react-icons/fi";
import AuthFrame from "./AuthFrame";
import { registerDevelopmentAccount, startDevelopmentSession, useDevelopmentSessionUser, verifyDevelopmentSessionUser } from "./development-session";

export default function DevelopmentJsonLogin({ employee = false }: { employee?: boolean }) {
  const router = useRouter();
  const user = useDevelopmentSessionUser();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [passwordVisible, setPasswordVisible] = useState(false);
  const locked = useRef(false);

  useEffect(() => {
    let active = true;
    void verifyDevelopmentSessionUser().then(valid => {
      if (active && valid) router.replace("/index.html");
    }).catch((cause: unknown) => {
      if (active) setError(cause instanceof Error ? cause.message : "Your session could not be verified.");
    });
    return () => { active = false; };
  }, [router]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (locked.current || user) return;
    locked.current = true;
    setPending(true);
    setError("");
    const values = new FormData(event.currentTarget);
    try {
      if (mode === "register" && !employee) {
        await registerDevelopmentAccount(String(values.get("displayName") ?? ""), String(values.get("email") ?? ""), String(values.get("password") ?? ""));
      } else {
        await startDevelopmentSession(String(values.get("email") ?? ""), String(values.get("password") ?? ""), employee ? "admin" : "customer");
      }
      router.push("/index.html");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to sign in. Please try again.");
      locked.current = false;
      setPending(false);
    }
  }

  return <AuthFrame kind="login" employee={employee}>
    <section className="auth-login-card development-json-login" aria-labelledby="development-json-login-title">
      <span className="auth-portal-icon">{employee ? <FiLock /> : <FiUser />}</span>
      <p className="auth-login-eyebrow">{employee ? "EMPLOYEE PORTAL" : "CUSTOMER PORTAL"}</p>
      <h2 id="development-json-login-title">{mode === "register" ? "Create your account" : employee ? "Hello, team." : "Welcome back."}</h2>
      <p className="auth-login-card-copy">{mode === "register" ? "Your fleet’s next chapter starts here." : employee ? "Sign in to your team workspace." : "Sign in to keep your world moving."}</p>
      <form key={mode} className="development-json-login__form observer-login-form" onSubmit={event => void submit(event)} aria-busy={pending} onChange={() => error && setError("")}>
        {mode === "register" && !employee && <div className="field"><label htmlFor="development-display-name">Full name</label><input id="development-display-name" name="displayName" autoComplete="name" placeholder="Your full name" required minLength={2} disabled={pending} /></div>}
        <div className="field"><label htmlFor="development-email">Email address</label><input id="development-email" name="email" type="email" autoComplete="username" placeholder="you@company.com" required disabled={pending} aria-invalid={Boolean(error)} aria-describedby={error ? "development-login-error" : undefined} /></div>
        <div className="field"><label htmlFor="development-password">Password</label><div className="auth-password-control"><input id="development-password" name="password" type={passwordVisible ? "text" : "password"} autoComplete={mode === "register" ? "new-password" : "current-password"} placeholder={mode === "register" ? "At least 8 characters" : "Enter your password"} required minLength={mode === "register" ? 8 : undefined} disabled={pending} aria-invalid={Boolean(error)} aria-describedby={error ? "development-login-error" : undefined} /><button type="button" className="auth-password-toggle" onClick={() => setPasswordVisible(visible => !visible)} aria-label={passwordVisible ? "Hide password" : "Show password"} aria-pressed={passwordVisible} disabled={pending}>{passwordVisible ? <FiEyeOff /> : <FiEye />}</button></div></div>
        {error && <p id="development-login-error" role="alert" className="error-msg">{error}</p>}
        <button className="auth-login-submit" type="submit" disabled={pending || Boolean(user)}>{pending ? "Please wait…" : mode === "register" ? "Create account" : "Sign in"}<FiArrowRight /></button>
      </form>
      {!employee && <p className="auth-account-switch">{mode === "login" ? "New to Observer?" : "Already have an account?"} <button type="button" className="development-json-login__mode-switch" onClick={() => { setMode(mode === "login" ? "register" : "login"); setPasswordVisible(false); setError(""); }} disabled={pending}>{mode === "login" ? "Create account" : "Sign in"}</button></p>}
      <div className="auth-portal-switch">{employee ? "Here for your fleet?" : "Part of the Observer team?"} <Link href={employee ? "/login.html" : "/employee-login.html"} aria-disabled={pending} onClick={event => { if (pending) event.preventDefault(); }}>{employee ? "Customer sign in" : "Employee"}<FiArrowRight /></Link></div>
      <small className="auth-login-help auth-development-note">Local preview only. Never use your real Wialon password here.</small>
    </section>
  </AuthFrame>;
}
