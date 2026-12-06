"use client";
/* eslint-disable @next/next/no-css-tags */
import { useEffect, useMemo, useState } from "react";
import AllUnitsSidebar from "@/features/all-units/AllUnitsSidebar";
import ObserverIcon from "@/features/observer-reports/ObserverIcon";
import { useDevelopmentSessionUser } from "@/features/auth/development-session";
import { developmentJsonProvider } from "@/features/preview-data/developmentJsonProvider";
import UnitTransfer from "./UnitTransfer";
import WorkspaceHeader from "@/features/operations/WorkspaceHeader";
import Link from "next/link";
import { ContactPicker, PreviewContactsPanel, PreviewHistoryPanel, PreviewQuotaPanel } from "./DevelopmentSmsPanels";
import { readPreviewSms, savePreviewSms, type PreviewSmsState, type PreviewMessage } from "./development-sms-store";
import { phone, type Channel, type Unit } from "./sms-api";

type Section = "send" | "contacts" | "history" | "quota";
type Message = PreviewMessage;
const sections: [Section, string, string][] = [["send", "Send message", "message-square"], ["contacts", "Contacts", "users"], ["history", "Message history", "file-chart-column"], ["quota", "Quota & usage", "chart-column"]];

export default function DevelopmentSmsWorkspace() {
  const user = useDevelopmentSessionUser();
  const [section, setSection] = useState<Section>("send");
  const [channel, setChannel] = useState<Channel>("sms");
  const [source, setSource] = useState<"units" | "contacts">("units");
  const [selected, setSelected] = useState<Unit[]>([]);
  const [fixtureUnits, setFixtureUnits] = useState<Unit[]>([]);
  const [numbers, setNumbers] = useState(""), [text, setText] = useState("");
  const [notice, setNotice] = useState(""), [sendError, setSendError] = useState("");
  const [fixtures, setFixtures] = useState<Message[]>([]);
  const [local, setLocal] = useState<{ userId: string; data: PreviewSmsState } | null>(null);
  const [contactIds, setContactIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true), [error, setError] = useState("");
  useEffect(() => {
    if (!user?.id) return;
    let active = true;
    void developmentJsonProvider.loadSmsWorkspace().then(data => {
      if (!active) return;
      const seed: PreviewSmsState = { fixtureRevision: data.fixtureRevision, contacts: data.contacts, quota: data.quota, attempts: data.messages.filter(row => row.status === "simulated") };
      setLocal({ userId: user.id, data: readPreviewSms(window.localStorage, user.id, seed) });
      setFixtureUnits(data.units); setSelected([]); setContactIds([]);
      setFixtures(data.messages.filter(row => row.status !== "simulated")); setError("");
    }, cause => { if (active) setError(cause instanceof Error ? cause.message : "Messaging JSON files could not be loaded."); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [user?.id]);
  const stored = local?.userId === user?.id ? local?.data : undefined;
  const contacts = stored?.contacts ?? [];
  const messages = useMemo(() => stored ? [...stored.attempts, ...fixtures].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)) : [], [stored, fixtures]);
  const commit = (next: PreviewSmsState) => {
    if (!user?.id || !stored) throw new Error("Wait for your account workspace to load.");
    try { savePreviewSms(window.localStorage, user.id, next); } catch { throw new Error("Local changes could not be saved. Check browser storage and retry."); }
    setLocal({ userId: user.id, data: next });
  };
  const chosenContacts = contacts.filter(contact => contactIds.includes(contact.id));
  const recipients = [...new Set([...selected.map(unit => phone(unit.mobileNumber)), ...chosenContacts.map(contact => phone(contact.phoneNumber)), ...numbers.split(/[,;\n]+/).map(phone)].filter(Boolean))];
  const simulate = () => {
    setSendError(""); setNotice("");
    if (!text.trim()) { setSendError("Write a message before preparing the preview."); return; }
    const entered = numbers.split(/[,;\n]+/).map(value => value.trim()).filter(Boolean);
    if (entered.some(value => !phone(value)) || selected.some(unit => !phone(unit.mobileNumber))) { setSendError("Review the recipient phone numbers."); return; }
    if (!recipients.length) { setSendError("Choose recipients or add phone numbers manually."); return; }
    const createdAt = new Date().toISOString();
    const attempts = recipients.map((recipient, index): Message => {
      const unit = selected.find(item => phone(item.mobileNumber) === recipient), contact = chosenContacts.find(item => phone(item.phoneNumber) === recipient);
      return { id: `LOCAL-PREVIEW-${createdAt}-${index}`, createdAt, recipient, unitId: unit ? String(unit.id) : "", unitName: unit?.name ?? contact?.name ?? "Manual recipient", deviceId: unit?.serialNumber, customerName: unit?.accountGroup, channel, source: unit ? "unit" : contact ? "saved_group" : "manual", status: "simulated", message: text.trim() };
    });
    try { if (!stored) throw new Error("Wait for your account workspace to load."); commit({ ...stored, attempts: [...attempts, ...stored.attempts].slice(0, 1000) }); setNotice(`Preview prepared for ${recipients.length} recipient${recipients.length === 1 ? "" : "s"}. No messages were sent. Saved locally for this Development account.`); }
    catch (cause) { setSendError(cause instanceof Error ? cause.message : "The preview could not be saved."); }
  };
  const switchSection = (next: Section) => { setSection(next); setNotice(""); setSendError(""); };
  return <main id="operations-app" className="preview-shell operations-app sms-app sms-restored" lang="en" dir="ltr">
    <link rel="stylesheet" href="/observer-assets/shell.css" /><link rel="stylesheet" href="/observer-assets/all-units.css" /><link rel="stylesheet" href="/observer-assets/operations.css" /><link rel="stylesheet" href="/observer-assets/sms-unit-transfer.css" /><link rel="stylesheet" href="/observer-assets/sms-workspace.css?v=restored-panels-2" /><link rel="stylesheet" href="/observer-assets/empty-ui.css" /><link rel="stylesheet" href="/observer-assets/sms-polish.css" />
    <AllUnitsSidebar user={user} busy={loading} onRetry={() => window.location.reload()} activePath="/sms.html" />
    <section className="operations-content sms-content" aria-label="SMS / WhatsApp messaging center">
      <WorkspaceHeader className="operations-hero--sms" title="SMS" subtitle="Messaging center" logoSrc="/observer-assets/observe-logo.png" user={user}>
        <div className="sms-hero-side"><div className="sms-hero-art" aria-hidden="true"><i className="sms-hero-orbit" /><span className="sms-hero-bubble sms-hero-bubble--back"><ObserverIcon name="message-square" /></span><span className="sms-hero-bubble sms-hero-bubble--front"><ObserverIcon name="message-square" /><i /><i /><i /></span><span className="sms-hero-spark" /></div><Link href="/index.html" prefetch={false}><ObserverIcon name="arrow-left" />Dashboard</Link></div>
      </WorkspaceHeader>
      <div className="sms-section-tabs" role="tablist" aria-label="Messaging sections">{sections.map(([value, label, icon], index) => <button key={value} type="button" role="tab" id={`sms-section-${value}`} aria-selected={section === value} aria-controls={`sms-panel-${value}`} tabIndex={section === value ? 0 : -1} onClick={() => switchSection(value)} onKeyDown={event => { if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return; event.preventDefault(); const next = event.key === "Home" ? 0 : event.key === "End" ? sections.length - 1 : (index + (event.key === "ArrowRight" ? 1 : -1) + sections.length) % sections.length; switchSection(sections[next][0]); document.getElementById(`sms-section-${sections[next][0]}`)?.focus(); }}><ObserverIcon name={icon} />{label}</button>)}</div>
      {section === "send" ? <section id="sms-panel-send" className="sms-compose-panel" role="tabpanel" aria-labelledby="sms-section-send">
        <div className="sms-channel-tabs" role="group" aria-label="Message channel">{(["sms", "whatsapp"] as Channel[]).map(value => <button key={value} type="button" aria-pressed={channel === value} onClick={() => { setChannel(value); setNotice(""); }}><ObserverIcon name="message-square" />{value === "sms" ? "SMS (Vodafone)" : "WhatsApp"}</button>)}</div>
        <section className="sms-recipients" aria-label="Message recipients">
          <header><h3>Recipients</h3><div><div className="sms-recipient-source" role="group" aria-label="Recipient source">{(["units", "contacts"] as const).map(value => <button key={value} type="button" aria-pressed={source === value} onClick={() => { setSource(value); setNotice(""); }}>{value === "units" ? "Units" : "Contacts"}</button>)}</div><button type="button" className="sms-refresh" onClick={() => setNotice(source === "units" ? `${fixtureUnits.length} sample units loaded from the SMS units JSON file. No Wialon connection or device command is used.` : `${contacts.length} sample contacts loaded from the contacts JSON file.`)}>Refresh</button></div></header>
          {source === "units" ? <UnitTransfer units={stored ? fixtureUnits : []} selected={selected} onChange={setSelected} loading={loading} pending={false} error={error} refresh={() => {}} /> : <ContactPicker contacts={contacts} selected={contactIds} onChange={setContactIds} />}
          <p className="sms-fixture-caption">Synthetic JSON data · sample units and reserved test numbers · no live delivery.</p>
        </section>
        <details className="sms-manual-numbers"><summary>Add numbers manually{numbers.trim() ? ` (${recipients.length})` : ""}</summary><label htmlFor="sms-manual-numbers">Phone numbers</label><textarea id="sms-manual-numbers" rows={3} value={numbers} onChange={event => { setNumbers(event.target.value); setNotice(""); }} placeholder={"01000000000, +201100000000\nor one number per line"} /><p>Separate numbers with commas or new lines. Egyptian and international formats are accepted.</p></details>
        <label className="sms-message-label" htmlFor="sms-message">Message</label><textarea id="sms-message" className="sms-message-input" dir="auto" rows={5} value={text} onChange={event => { setText(event.target.value); setNotice(""); }} placeholder="Write your message..." />
        {channel === "whatsapp" ? <p className="sms-channel-notice">Use WhatsApp for recipients who can receive business messages, including an approved template when required.</p> : null}
        <details className="sms-message-preview"><summary><ObserverIcon name="message-square" />Message preview</summary><div className="sms-preview-content"><div><strong>{channel === "sms" ? "SMS" : "WhatsApp"}</strong><span>{recipients.length} recipient{recipients.length === 1 ? "" : "s"} · {text.length} characters</span></div><p dir="auto">{text || "Your message appears here."}</p></div></details>
        <footer className="sms-compose-footer"><button type="button" onClick={simulate}><ObserverIcon name="message-square" />Simulate message</button><span>Preview only · messages are not sent.</span></footer>
        {sendError ? <p className="result-row result-fail" role="alert">{sendError}</p> : null}{notice ? <p className="sms-compose-notice" role="status">{notice}</p> : null}
      </section> : null}
      {section === "contacts" ? <section id="sms-panel-contacts" className="sms-compose-panel" role="tabpanel" aria-labelledby="sms-section-contacts"><PreviewContactsPanel contacts={contacts} selected={contactIds} onSelection={setContactIds} onSave={next => { if (!stored) throw new Error("Wait for your account workspace to load."); commit({ ...stored, contacts: next }); }} onMessage={() => { setSection("send"); setSource("contacts"); }} /></section> : null}
      {section === "history" ? <section id="sms-panel-history" className="sms-compose-panel" role="tabpanel" aria-labelledby="sms-section-history"><PreviewHistoryPanel messages={messages} loading={loading} error={error} /></section> : null}
      {section === "quota" && stored ? <section id="sms-panel-quota" className="sms-compose-panel" role="tabpanel" aria-labelledby="sms-section-quota"><PreviewQuotaPanel quota={stored.quota} attempts={stored.attempts} messages={messages} onSave={quota => commit({ ...stored, quota })} /></section> : null}
    </section>
  </main>;
}
