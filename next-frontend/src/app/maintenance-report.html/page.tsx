// EDIT BY NADA: Keep the former report URL as a compatibility redirect; the active frontend route is Operation Report.
import { redirect } from "next/navigation";
export default function Page() {
 redirect("/operation-report.html");
}
