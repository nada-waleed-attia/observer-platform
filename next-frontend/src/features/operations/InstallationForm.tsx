"use client";

// EDIT BY NADA: Keep installation creation on the existing authenticated multipart API contract.
import { useEffect, useRef, useState, type FormEvent, type PointerEvent } from "react";
import type { InstallationCompany } from "./operations-api";

type OperationsClient = typeof import("./operations-api");

export type InstallationFormProps = {
  companies: InstallationCompany[];
  close: () => void;
  client: OperationsClient;
};

export default function InstallationForm({ companies, close, client }: InstallationFormProps) {
  const [company, setCompany] = useState("");
  const [unitResult, setUnitResult] = useState<{ company: string; units: { id: string; name: string }[]; error: string } | null>(null);
  const [vehicles, setVehicles] = useState<{ key: number; source: "wialon" | "manual" }[]>([{ key: 0, source: "wialon" }]);
  const [signature, setSignature] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const nextVehicleKey = useRef(1);
  const units = unitResult?.company === company ? unitResult.units : [];
  const unitsLoading = Boolean(company) && unitResult?.company !== company;
  const unitError = unitResult?.company === company ? unitResult.error : "";

  useEffect(() => {
    if (!company) return;
    let active = true;
    void client.loadInstallationUnits(company).then((rows) => {
      if (active) setUnitResult({
        company,
        units: rows.map((row) => ({ id: String(row._id ?? row.id ?? ""), name: row.name ?? row.unitName ?? "" })).filter((row) => row.id && row.name),
        error: "",
      });
    }, (cause: unknown) => {
      if (active) setUnitResult({ company, units: [], error: cause instanceof Error ? cause.message : "Units are unavailable." });
    });
    return () => { active = false; };
  }, [company, client]);

  const point = (event: PointerEvent<HTMLCanvasElement>) => {
    const node = canvas.current;
    if (!node) return;
    const rect = node.getBoundingClientRect();
    return { x: (event.clientX - rect.left) * (node.width / rect.width), y: (event.clientY - rect.top) * (node.height / rect.height) };
  };
  const draw = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return;
    const node = canvas.current, position = point(event);
    if (!node || !position) return;
    const context = node.getContext("2d");
    if (!context) return;
    context.lineTo(position.x, position.y); context.stroke(); setSignature(node.toDataURL("image/png"));
  };
  const start = (event: PointerEvent<HTMLCanvasElement>) => {
    const node = canvas.current, position = point(event);
    if (!node || !position) return;
    drawing.current = true; node.setPointerCapture(event.pointerId);
    const context = node.getContext("2d");
    if (!context) return;
    context.beginPath(); context.lineWidth = 2; context.lineCap = "round"; context.strokeStyle = "#31553a"; context.moveTo(position.x, position.y);
  };
  const addVehicle = () => setVehicles((current) => [...current, { key: nextVehicleKey.current++, source: "wialon" }]);
  const removeVehicle = (key: number) => setVehicles((current) => current.length > 1 ? current.filter((vehicle) => vehicle.key !== key) : current);
  const setVehicleSource = (key: number, source: "wialon" | "manual") => setVehicles((current) => current.map((vehicle) => vehicle.key === key ? { ...vehicle, source } : vehicle));
  const clearSignature = () => {
    const node = canvas.current;
    node?.getContext("2d")?.clearRect(0, 0, node.width, node.height);
    setSignature("");
  };
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formElement = event.currentTarget, form = new FormData(formElement);
    const items = vehicles.map((vehicle) => {
      const selectedId = String(form.get(`unitId-${vehicle.key}`) ?? "");
      const selected = vehicle.source === "wialon" ? units.find((unit) => unit.id === selectedId) : undefined;
      const unitName = selected?.name ?? String(form.get(`manualName-${vehicle.key}`) ?? "").trim();
      const unitId = selected?.id ?? String(form.get(`manualId-${vehicle.key}`) ?? "").trim();
      return {
        unitId, unitName,
        imei: String(form.get(`imei-${vehicle.key}`) ?? "").trim(),
        serialNumber: String(form.get(`serialNumber-${vehicle.key}`) ?? "").trim(),
        simNumber: String(form.get(`simNumber-${vehicle.key}`) ?? "").trim(),
        notes: String(form.get(`notes-${vehicle.key}`) ?? "").trim(),
      };
    });
    if (!company || !form.get("installationDate") || !form.get("employeeName") || !form.get("jobTitle") || items.some((item) => !item.unitName || !item.unitId) || !signature) {
      setError("Complete the company, date, technician, each vehicle and the electronic signature."); return;
    }
    const body = new FormData();
    body.append("companyId", company);
    body.append("installationDate", String(form.get("installationDate")));
    body.append("employeeName", String(form.get("employeeName")));
    body.append("jobTitle", String(form.get("jobTitle")));
    body.append("signature", signature);
    body.append("items", JSON.stringify(items));
    for (const [index, vehicle] of vehicles.entries()) {
      const photoInput = formElement.elements.namedItem(`photos-${vehicle.key}`);
      if (photoInput instanceof HTMLInputElement) for (const file of Array.from(photoInput.files ?? [])) body.append(`photos_${index}`, file);
    }
    setBusy(true); setError("");
    try { await client.createInstallation(body); close(); location.reload(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "The installation report could not be saved."); }
    finally { setBusy(false); }
  };

  return <div className="operations-modal installation-modal" role="dialog" aria-modal="true" aria-labelledby="installation-form-title">
    <form className="installation-form" onSubmit={submit}>
      <header className="installation-form-header">
        <div><p>OBSERVER · INSTALLATION RECORD</p><h2 id="installation-form-title">New installation report</h2><span>Record the installation, add vehicle and device details, then sign to confirm.</span></div>
        <button type="button" className="operations-close" aria-label="Close installation report" onClick={close}>×</button>
      </header>
      <div className="installation-form-body">
        <section className="installation-form-section">
          <div className="installation-section-heading"><h3>Installation details</h3><p>Choose the company and the date the installation took place.</p></div>
          <div className="installation-form-grid">
            <label>Company<select required value={company} onChange={(event) => { setCompany(event.target.value); setUnitResult(null); setError(""); }}><option value="">Select a company…</option>{companies.map((item) => <option value={item._id} key={item._id}>{item.name}</option>)}</select></label>
            <label>Installation date<input required name="installationDate" type="date" /></label>
          </div>
        </section>
        <section className="installation-form-section">
          <div className="installation-section-heading installation-vehicles-heading"><div><h3>Vehicles &amp; devices</h3><p>Select a Wialon unit or enter a vehicle manually.</p></div><span>{vehicles.length} {vehicles.length === 1 ? "vehicle" : "vehicles"}</span></div>
          {vehicles.map((vehicle, index) => <fieldset className="installation-vehicle-card" key={vehicle.key}>
            <legend>Vehicle details{vehicles.length > 1 ? ` ${index + 1}` : ""}</legend>
            <div className="installation-source-control"><span>Vehicle data source</span><div role="group" aria-label={`Vehicle ${index + 1} data source`}><button type="button" className={vehicle.source === "wialon" ? "is-active" : ""} aria-pressed={vehicle.source === "wialon"} onClick={() => setVehicleSource(vehicle.key, "wialon")}>From Wialon</button><button type="button" className={vehicle.source === "manual" ? "is-active" : ""} aria-pressed={vehicle.source === "manual"} onClick={() => setVehicleSource(vehicle.key, "manual")}>Manual entry</button></div></div>
            {vehicle.source === "wialon" ? <label>Vehicle number / name<select required name={`unitId-${vehicle.key}`} defaultValue="" disabled={!company || unitsLoading}><option value="">{!company ? "Choose a company first" : unitsLoading ? "Loading vehicles…" : "Select a vehicle…"}</option>{units.map((unit) => <option value={unit.id} key={unit.id}>{unit.name}</option>)}</select></label> : <div className="installation-form-grid"><label>Vehicle number / name<input required name={`manualName-${vehicle.key}`} placeholder="Enter vehicle number or name" /></label><label>Vehicle ID<input required name={`manualId-${vehicle.key}`} placeholder="Enter vehicle ID" /></label></div>}
            {unitError && vehicle.source === "wialon" ? <p className="operations-form-error" role="alert">{unitError}</p> : null}
            <div className="installation-form-grid installation-device-grid"><label>IMEI<input name={`imei-${vehicle.key}`} inputMode="numeric" /></label><label>Device serial number<input name={`serialNumber-${vehicle.key}`} /></label><label>SIM mobile number<input name={`simNumber-${vehicle.key}`} inputMode="tel" /></label></div>
            <label>Vehicle notes<textarea name={`notes-${vehicle.key}`} rows={2} /></label>
            <label>Installation photos<input name={`photos-${vehicle.key}`} type="file" multiple accept="image/*" /></label>
            {vehicles.length > 1 ? <button type="button" className="installation-remove-vehicle" onClick={() => removeVehicle(vehicle.key)}>Remove vehicle</button> : null}
          </fieldset>)}
          <button type="button" className="installation-add-vehicle" onClick={addVehicle}>+ Add vehicle</button>
        </section>
        <section className="installation-form-section">
          <div className="installation-section-heading"><h3>Technician details</h3><p>Who completed this installation?</p></div>
          <div className="installation-form-grid"><label>Employee name<input required name="employeeName" /></label><label>Job title<input required name="jobTitle" /></label></div>
        </section>
        <section className="installation-form-section">
          <div className="installation-section-heading"><h3>Confirm installation</h3><p>Sign below to complete the installation record.</p></div>
          <div className="installation-signature-heading"><strong>Electronic signature</strong><span>{signature ? "Signed" : "Not signed"}</span></div>
          <canvas ref={canvas} className="operations-signature installation-signature" width="900" height="180" aria-label="Draw your electronic signature" onPointerDown={start} onPointerMove={draw} onPointerUp={() => { drawing.current = false; }} onPointerCancel={() => { drawing.current = false; }} />
          <div className="installation-signature-actions"><span>Use your mouse or finger to sign</span><button type="button" className="operations-clear-signature" onClick={clearSignature}>Clear signature</button></div>
        </section>
        {error ? <p className="operations-form-error installation-submit-error" role="alert">{error}</p> : null}
      </div>
      <footer className="installation-form-footer"><span>Complete the installation details and add an electronic signature.</span><div><button type="button" className="installation-cancel" onClick={close}>Cancel</button><button type="submit" disabled={busy}>{busy ? "Saving…" : "Save report"}</button></div></footer>
    </form>
  </div>;
}
