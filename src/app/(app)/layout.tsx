import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { AppProvider } from "@/components/providers/app-provider";
import { ensureUserProfile } from "@/lib/data/vocabulary-service";
import { createClient, hasServerSupabaseEnv } from "@/lib/supabase/server";

export default async function ProtectedAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  if (!hasServerSupabaseEnv()) {
    redirect("/login");
  }

  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    redirect("/login");
  }

  const profile = await ensureUserProfile(supabase, user);

  return (
    <AppProvider initialProfile={profile}>
      <AppShell userEmail={user.email ?? null}>{children}</AppShell>
    </AppProvider>
  );
}
