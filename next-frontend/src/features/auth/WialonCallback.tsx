"use client";
/* eslint-disable @next/next/no-location-assign-relative-destination */
// EDIT BY NADA: Preserve fragment-first extraction and server-owned session establishment without logging URLs, tokens or errors.
import { useEffect, useRef, useState } from "react";
import AuthFrame from "./AuthFrame";
import { AUTH_DESTINATION, CALLBACK_REDIRECT_DELAY, callbackAccessToken, exchangeWialonToken } from "./auth-api";

type State = { phase: "reading" | "authenticating" | "success" | "error"; error: string };
export default function WialonCallback() { return <AuthFrame kind="callback"><CallbackContent /></AuthFrame>; }
function CallbackContent() {
  const [state, setState] = useState<State>({ phase: "reading", error: "" });
  const attempt = useRef<Promise<void> | null>(null);
  useEffect(() => {
    let active = true;
    let redirect: ReturnType<typeof setTimeout> | undefined;
    // EDIT BY NADA: Defer until the mounted browser document; effect replay shares one token exchange and cancels redirect timers.
    const start = setTimeout(() => {
      const token = callbackAccessToken(window.location.hash, window.location.search);
      if (!token) { setState({ phase: "error", error: "Wialon did not return an access token. Please sign in again." }); return; }
      setState({ phase: "authenticating", error: "" });
      attempt.current ??= exchangeWialonToken(token);
      void attempt.current.then(() => {
        if (!active) return;
        setState({ phase: "success", error: "" });
        redirect = setTimeout(() => window.location.replace(AUTH_DESTINATION), CALLBACK_REDIRECT_DELAY);
      }, cause => {
        if (active) setState({ phase: "error", error: cause instanceof Error && !/\p{Script=Arabic}/u.test(cause.message) ? cause.message : "Unable to complete Wialon login." });
      });
    }, 0);
    return () => { active = false; clearTimeout(start); clearTimeout(redirect); };
  }, []);
  const failed = state.phase === "error", complete = state.phase === "success";
  return <div className="box">
    <div className="brand"><div className="logo">O</div><div className="brand-name"><strong>OBSERVER</strong><span>Fleet Intelligence</span></div></div>
    <div className="loader-wrap"><div id="loader" className="loader" style={{ display: failed || complete ? "none" : undefined }} /></div>
    <h2>Signing you in...</h2>
    <div id="status" role="status" className={complete ? "success" : undefined} style={{ display: undefined }}>{complete ? "Login successful. Opening Observer..." : failed ? "Sign-in could not be completed." : state.phase === "authenticating" ? "Authenticating with Observer..." : "Connecting to Wialon..."}</div>
    <div className="connection"><span className="connection-dot" />Secure Wialon Connection</div>
    <div id="error" className="error" role="alert" style={{ display: failed ? "block" : "none" }}>{state.error}</div>
    <div id="retry" style={{ display: failed ? "block" : "none" }}><a href="/login.html" onClick={event => { event.preventDefault(); window.location.assign("/login.html"); }}>Back to login</a></div>
    <div className="footer">Observer Fleet Management Platform</div>
  </div>;
}
