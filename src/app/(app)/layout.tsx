import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { AppProvider } from "@/components/providers/app-provider";
import { getRequestAuthContext } from "@/lib/supabase/request-context";

export default async function ProtectedAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const ctx = await getRequestAuthContext();
  if (!ctx) {
    redirect("/login");
  }

  return (
    <AppProvider
      initialProfile={ctx.profile}
      isGuest={ctx.isGuest}
      initialGuestSnapshot={ctx.guestSnapshot}
    >
      <AppShell userEmail={ctx.user.email ?? null} isGuest={ctx.isGuest}>
        {children}
      </AppShell>
    </AppProvider>
  );
}
