// EDIT BY NADA: Preserve legacy bookmarks while making Support Tickets the single maintenance entry point.
import { redirect } from "next/navigation";
export default function MaintenanceRequestsPage() {
  redirect("/maintenance.html");
}
