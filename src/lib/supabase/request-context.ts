import { cache } from "react";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { GUEST_COOKIE_NAME, verifyGuestToken } from "@/lib/auth/guest";
import {
  buildGuestUser,
  buildInitialGuestSnapshot,
  loadGuestSnapshotFromDb,
  type GuestSnapshotPayload,
} from "@/lib/auth/guest-server";
import { ensureUserProfile } from "@/lib/data/vocabulary-service";
import { createClient, hasServerSupabaseEnv } from "@/lib/supabase/server";
import type { InterfaceLanguage, Profile } from "@/types/database";

export interface RequestAuthContext {
  supabase: SupabaseClient;
  user: User;
  profile: Profile;
  isGuest: boolean;
  guestSnapshot: GuestSnapshotPayload | null;
}

/**
 * Deduplicates Supabase client creation, user verification, and profile hydration
 * within a single Next.js App Router render pass (layout + nested page).
 * Supports both registered Supabase accounts and signed 7-day Guest sessions.
 */
export const getRequestAuthContext = cache(
  async (): Promise<RequestAuthContext | null> => {
    const cookieStore = await cookies();
    const rawGuestCookie = cookieStore.get(GUEST_COOKIE_NAME)?.value;
    const rawUiLang = cookieStore.get("memorya_ui_lang")?.value;
    const preferredLang: InterfaceLanguage =
      rawUiLang === "en" || rawUiLang === "ru" ? rawUiLang : "uz";

    if (!hasServerSupabaseEnv()) {
      const guestToken = await verifyGuestToken(rawGuestCookie);
      if (!guestToken) return null;
      const snapshot = buildInitialGuestSnapshot(guestToken.id, preferredLang);
      return {
        supabase: null as unknown as SupabaseClient,
        user: buildGuestUser(guestToken.id),
        profile: snapshot.profile,
        isGuest: true,
        guestSnapshot: snapshot,
      };
    }

    const supabase = await createClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (!error && user) {
      const profile = await ensureUserProfile(supabase, user);
      return {
        supabase,
        user,
        profile,
        isGuest: false,
        guestSnapshot: null,
      };
    }

    const guestToken = await verifyGuestToken(rawGuestCookie);
    if (!guestToken) {
      return null;
    }

    const dbResult = await loadGuestSnapshotFromDb(supabase, guestToken);
    const snapshot =
      dbResult.status === "ok"
        ? dbResult.snapshot
        : buildInitialGuestSnapshot(guestToken.id, preferredLang);

    return {
      supabase,
      user: buildGuestUser(guestToken.id, snapshot.profile.created_at),
      profile: snapshot.profile,
      isGuest: true,
      guestSnapshot: snapshot,
    };
  },
);
