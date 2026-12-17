import { useCallback, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";

/**
 * Discussions use a Supabase anonymous session: no email or password, just a
 * session kept in this browser and a generated name to post under. Nothing is
 * created until the visitor first answers, votes, posts or asks for a name.
 */
export interface MyProfile {
  handle: string;
  slug: string;
  /** True until the first comment; after that the name is fixed. */
  can_rename: boolean;
  karma: number;
}

/** Anonymous sign-ins are switched off in the Supabase project. */
export class DiscussionsUnavailableError extends Error {}

export const ME_QUERY_KEY = ["me"] as const;

function toProfile(row: MyProfile | undefined): MyProfile | null {
  return row ? { ...row, karma: Number(row.karma) } : null;
}

async function hasSession(): Promise<boolean> {
  const { data } = await supabase.auth.getSession();
  return Boolean(data.session);
}

export async function fetchMyProfile(): Promise<MyProfile | null> {
  if (!(await hasSession())) return null;
  const { data, error } = await supabase.rpc("my_profile");
  if (error) throw error;
  return toProfile((data as MyProfile[] | null)?.[0]);
}

export async function ensureIdentity(): Promise<MyProfile> {
  if (!(await hasSession())) {
    const { error } = await supabase.auth.signInAnonymously();
    if (error) {
      if (
        error.code === "anonymous_provider_disabled" ||
        /anonymous sign-?ins are disabled/i.test(error.message)
      ) {
        throw new DiscussionsUnavailableError("Anonymous sign-ins are disabled.");
      }
      throw error;
    }
  }

  const { data, error } = await supabase.rpc("ensure_profile");
  if (error) throw error;
  const profile = toProfile((data as MyProfile[] | null)?.[0]);
  if (!profile) throw new Error("No profile came back.");
  return profile;
}

export async function rerollHandle(): Promise<MyProfile> {
  const { data, error } = await supabase.rpc("reroll_handle");
  if (error) throw error;
  const profile = toProfile((data as MyProfile[] | null)?.[0]);
  if (!profile) throw new Error("No profile came back.");
  return profile;
}

export function useMe() {
  const queryClient = useQueryClient();

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT") {
        void queryClient.invalidateQueries({ queryKey: ME_QUERY_KEY });
      }
    });
    return () => data.subscription.unsubscribe();
  }, [queryClient]);

  return useQuery({
    queryKey: ME_QUERY_KEY,
    queryFn: fetchMyProfile,
    staleTime: 60_000,
    retry: 1,
  });
}

/** Signs in anonymously and creates a name if needed, then caches the profile. */
export function useEnsureIdentity() {
  const queryClient = useQueryClient();
  return useCallback(async () => {
    const profile = await ensureIdentity();
    queryClient.setQueryData(ME_QUERY_KEY, profile);
    return profile;
  }, [queryClient]);
}

const QUIET_IDENTITY_TIMEOUT_MS = 4000;

/**
 * Gives this browser its disguised name just before an answer is saved, so the
 * day counts towards its streak. Never throws and gives up after a few
 * seconds: with anonymous sign-ins off or the network slow, the answer is
 * simply saved without a name.
 */
export function useQuietIdentity() {
  const ensureIdentity = useEnsureIdentity();
  return useCallback(async () => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        ensureIdentity(),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error("Timed out")), QUIET_IDENTITY_TIMEOUT_MS);
        }),
      ]);
    } catch {
      // The answer matters more than the streak: save it without a name.
    } finally {
      clearTimeout(timer);
    }
  }, [ensureIdentity]);
}

/**
 * Words for the visitor when a discussion call fails. The database raises
 * plain sentences for anything the visitor can fix (P0001); everything else
 * gets a general line.
 */
export function describeError(error: unknown): string {
  if (error instanceof DiscussionsUnavailableError) {
    return "Discussions are not switched on yet. Check back soon.";
  }
  const candidate = error as { code?: string; message?: string } | null;
  if (candidate?.message && (candidate.code === "P0001" || candidate.code === "28000")) {
    return candidate.message;
  }
  return "Something went wrong. Try again in a moment.";
}
