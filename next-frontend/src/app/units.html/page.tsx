// EDIT BY NADA: Preserve the existing All Units compatibility URL while migrating only its Next frontend.
import type { Metadata } from "next";
// EDIT BY NADA: Consume the named route component without creating a duplicate All Units shell.
import { AllUnits } from "@/features/all-units/AllUnits";

export const metadata: Metadata = { title: "Observer - All Units" };

export default function AllUnitsPage() {
 return <AllUnits />;
}
