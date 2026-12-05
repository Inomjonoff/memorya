import { redirect } from "next/navigation";
import { LiveInstructorClient } from "@/components/instructor/live-instructor-client";
import { getRequestAuthContext } from "@/lib/supabase/request-context";

export const dynamic = "force-dynamic";

export default async function InstructorPage() {
  const ctx = await getRequestAuthContext();
  if (!ctx) redirect("/login");

  return <LiveInstructorClient />;
}
