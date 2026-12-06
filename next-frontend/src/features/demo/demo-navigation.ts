// EDIT BY NADA: Allow-list every local Demo destination; never route a Demo sidebar click to a live integration.
export const demoPages = [
  ["/index.html", "Dashboard"],
  ["/units.html", "Units"],
  ["/observer-reports.html", "Observer Reports"],
  ["/wialon-reports.html", "Wialon Reports"],
  ["/sms.html", "SMS / WhatsApp"],
  ["/maintenance.html", "Maintenance requests"],
  ["/installations.html", "Installations"],
  ["/operation-report.html", "Operation Report"],
  ["/admin-users.html", "Admin users"],
  ["/wialon-hosting.html", "Wialon Hosting"],
] as const;

export function demoDestination(path: string) {
  return demoPages.find(([url]) => url === path)?.[0];
}
