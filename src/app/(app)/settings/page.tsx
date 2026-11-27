import { redirect } from "next/navigation";
import { SettingsClient } from "@/components/settings/settings-client";
import { ensureUserProfile } from "@/lib/data/vocabulary-service";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const profile = await ensureUserProfile(supabase, user);

  return (
    <SettingsClient
      initialProfile={profile}
      userEmail={user.email ?? null}
    />
  );
}
