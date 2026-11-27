import { redirect } from "next/navigation";

export default function AnalyzerRedirectPage() {
  redirect("/vocabulary?tab=analyze");
}
