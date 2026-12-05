import { cache } from "react";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { ensureUserProfile } from "@/lib/data/vocabulary-service";
import { createClient, hasServerSupabaseEnv } from "@/lib/supabase/server";
import type { Profile } from "@/types/database";

export interface RequestAuthContext {
  supabase: SupabaseClient;
  user: User;
  profile: Profile;
}

/**
 * Deduplicates Supabase client creation, user verification, and profile hydration
 * within a single Next.js App Router render pass (layout + nested page).
 */
export const getRequestAuthContext = cache(
  async (): Promise<RequestAuthContext | null> => {
    if (!hasServerSupabaseEnv()) {
      return null;
    }

    const supabase = await createClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error || !user) {
      return null;
    }

    const profile = await ensureUserProfile(supabase, user);
    return { supabase, user, profile };
  },
);
