// EDIT BY NADA: Match the Preview entry flow by preserving the legacy dashboard URL and its existing rewrite.
import { redirect } from "next/navigation";

export default function Home() {
  redirect("/index.html");
}
