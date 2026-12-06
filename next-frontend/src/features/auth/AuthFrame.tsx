"use client";
/* eslint-disable @next/next/no-css-tags */
// EDIT BY NADA: Present the secure sign-in with the supplied Observer mark and white wordmark while keeping OAuth on Wialon's secure page.
import type { ReactNode } from "react";
import Image from "next/image";
import WorkspaceHeader from "@/features/operations/WorkspaceHeader";
import { FiActivity, FiArrowUpRight, FiMapPin, FiShield, FiTruck } from "react-icons/fi";
export default function AuthFrame({kind,children,employee = false}:{kind:"login"|"callback";children:ReactNode;employee?:boolean}) {
  return <main className={`preview-shell auth-workspace${kind === "login" ? " auth-workspace--login" : ""}`} lang="en" dir="ltr">
    <link rel="stylesheet" href="/observer-assets/shell.css" />
    <link rel="stylesheet" href="/observer-assets/operations.css" />
    <link rel="stylesheet" href="/observer-assets/empty-ui.css" />
    {kind === "login" && <link rel="stylesheet" href="/observer-assets/auth/login-scene.css" />}
    {kind === "login" ? <section className="auth-login-scene" aria-label="Observer Fleet sign in">
      <div className="auth-scene-grid" aria-hidden="true" />
      <header className="auth-scene-header">
        <div className="auth-login-brand" aria-label="Observer Fleet"><Image src="/observer-assets/auth/login-logo.png" alt="" width={56} height={56} priority /><div><strong>OBSERVER</strong><span>FLEET INTELLIGENCE</span></div></div>
        <span className="auth-scene-label"><span /> Connected. In control.</span>
      </header>
      <div className="auth-login-welcome">
        <p className="auth-login-eyebrow"><span /> EVERY JOURNEY. ONE CLEAR VIEW.</p>
        <h1>Your fleet.<br />A new <em>perspective.</em></h1>
        <p className="auth-login-description">A world in motion. Everything in sight.<br />Your next move starts with Observer.</p>
        <div className="auth-orbit-scene" aria-hidden="true">
          <div className="auth-orbit-halo" />
          <div className="auth-orbit-ring auth-orbit-ring--one" /><div className="auth-orbit-ring auth-orbit-ring--two" /><div className="auth-orbit-ring auth-orbit-ring--three" />
          <div className="auth-orbit-globe"><div className="auth-globe-latitude" /><div className="auth-globe-longitude" /><span className="auth-globe-point auth-globe-point--one" /><span className="auth-globe-point auth-globe-point--two" /><span className="auth-globe-point auth-globe-point--three" /></div>
          <div className="auth-orbit-pin"><FiMapPin /></div>
          <div className="auth-orbit-card auth-orbit-card--fleet"><span className="auth-orbit-icon"><FiTruck /></span><div><small>FLEET CONNECTIVITY</small><strong>Always in view</strong><span><i /> One connected workspace</span></div><FiArrowUpRight /></div>
          <div className="auth-orbit-card auth-orbit-card--signal"><FiActivity /><span>Intelligence in motion</span><div className="auth-signal-bars">{[12,22,17,32,25,40,29,46,34,53,42,58].map((height,index) => <i key={index} style={{height}} />)}</div></div>
          <span className="auth-orbit-coordinate">30.0444° N · 31.2357° E</span>
        </div>
      </div>
      <section className="auth-public-panel" aria-label={employee ? "Employee sign in" : "Customer sign in"}>{children}</section>
      <footer className="auth-scene-footer"><span>© {new Date().getFullYear()} Observer Fleet</span><span><FiShield /> Secure access. Connected operations.</span></footer>
    </section> : <>
      <WorkspaceHeader title="Wialon sign-in" subtitle="Observer Fleet authentication"><span>Secure sign-in</span></WorkspaceHeader>
      <section className="auth-public-panel">{children}</section>
    </>}
  </main>;
}
