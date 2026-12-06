// EDIT BY NADA: This workspace invokes only the confirmed, permission-protected Wialon report routes after an explicit user action.
import WialonReportsWorkspace from "@/features/wialon-reports/WialonReportsWorkspace";
export const metadata={title:"Wialon Reports"};
export default function WialonReportsPage() {
 return <WialonReportsWorkspace/>;
}
