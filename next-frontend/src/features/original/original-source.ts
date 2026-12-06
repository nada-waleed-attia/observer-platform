// EDIT BY NADA: Server-only assembly of local, immutable original frontend snapshots; no backend imports or requests.
import {readFileSync} from "node:fs";
import path from "node:path";
export type OriginalKind="maintenance"|"installations"|"maintenance-report";
export const originalTitles={maintenance:"Maintenance Requests",installations:"Installations","maintenance-report":"Operation Report"} as const;
export function readOriginalSource(kind:OriginalKind) {
  const root=path.join(process.cwd(),"src/features/original"),source=readFileSync(path.join(root,"sources",kind+".html"),"utf8");
  const theme=readFileSync(path.join(root,"original-theme.css"),"utf8");
  const logo=readFileSync(path.join(process.cwd(),"public/observer-assets/observe-logo.png")).toString("base64");
  const presentation=readFileSync(path.join(root,"original-presentation.js"),"utf8").replace("__OBSERVER_LOGO__",`data:image/png;base64,${logo}`);
  const runtime=[...source.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)].map(match=>match[1]).join("\n").replace(/\r/g,"")
    .replace(/(?:window\.)?location\.href\s*=\s*['"]\/login\.html['"]\s*;/g,"window.__originalNavigate('/login.html');")
    .replace(/console\.log\(\s*'Logged in user:'\s*,\s*currentUser\s*\);/g,"/* EDIT BY NADA: Do not log session identities. */");
  // EDIT BY NADA: Restore the original validation interaction while releasing its pre-existing stuck submit button.
  const repaired=kind==="maintenance"?runtime.replace("if (!vehicleIds.length) {","if (!vehicleIds.length) { /* EDIT BY NADA */ submitBtn.disabled=false;submitBtn.textContent=originalBtnText;"):runtime;
  const font=readFileSync(path.join(process.cwd(),"public/observer-assets/cairo-variable.ttf")).toString("base64");
  const html=source.replace(/<script[^>]*>[\s\S]*?<\/script>/gi,"").replace(/<link[^>]+(?:fonts\.googleapis|fonts\.gstatic)[^>]*>/gi,"")
    .replace("</head>",`<style>/* EDIT BY NADA: Shared Next-only light sage theme. */${theme}</style><style>/* EDIT BY NADA: Same Cairo family, locally embedded; no font service request. */@font-face{font-family:Cairo;src:url(data:font/ttf;base64,${font}) format('truetype');font-weight:100 1000;font-display:swap}</style></head>`);
  const driver=readFileSync(path.join(root,"original-runtime.js"),"utf8").replace("export default function","function");
  return {html,runtime:repaired,driver,presentation};
}
