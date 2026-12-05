import { redirect } from "next/navigation";
import { SettingsClient } from "@/components/settings/settings-client";
import { getRequestAuthContext } from "@/lib/supabase/request-context";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const ctx = await getRequestAuthContext();
  if (!ctx) redirect("/login");

  return (
    <SettingsClient
      initialProfile={ctx.profile}
      userEmail={ctx.user.email ?? null}
    />
  );
}
