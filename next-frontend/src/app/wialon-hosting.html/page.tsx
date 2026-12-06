// EDIT BY NADA: This is the authenticated application entry point for the external Wialon Hosting console; it makes no automatic third-party request.
import WialonHostingWorkspace from "@/features/wialon-reports/WialonHostingWorkspace";
export const metadata={title:"Wialon Hosting"};
export default function WialonHostingPage() {
 return <WialonHostingWorkspace/>;
}
