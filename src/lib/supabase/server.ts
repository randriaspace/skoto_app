import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getSupabaseConfig, isSupabaseConfigured } from "./config";
import type { Database } from "./database.types";
import { createMockSupabaseClient, type MockExecutor } from "./mock-client";
import {
  DEMO_ADMIN_ID,
  DEMO_RESPONSABLE_ID,
  MOCK_SESSION_COOKIE,
  executeMockQuery,
  executeMockRpc,
  getMockAuthUser,
  getMockStore,
  resolveMockUserId,
} from "./mock-store";

export async function createClient(): Promise<ReturnType<typeof createServerClient<Database>>> {
  const cookieStore = await cookies();

  if (!isSupabaseConfigured()) {
    const serverMockExecutor: MockExecutor = {
      async query(payload) {
        const userId = resolveMockUserId(cookieStore.get(MOCK_SESSION_COOKIE)?.value);
        return executeMockQuery(payload, userId);
      },
      async rpc(fn, args) {
        const userId = resolveMockUserId(cookieStore.get(MOCK_SESSION_COOKIE)?.value);
        return executeMockRpc(fn, args, userId);
      },
      async auth(action, extra) {
        const userId = resolveMockUserId(cookieStore.get(MOCK_SESSION_COOKIE)?.value);
        if (action === "getUser") {
          return { data: { user: getMockAuthUser(userId) }, error: null };
        }
        if (action === "getClaims") {
          return { data: userId ? { claims: { sub: userId } } : null, error: null };
        }
        if (action === "signInWithPassword") {
          const store = getMockStore();
          const email = (extra?.email ?? "").trim().toLowerCase();
          let matchedId = Object.entries(store.emails).find(
            ([, e]) => e.toLowerCase() === email,
          )?.[0];
          if (!matchedId) {
            matchedId = email.includes("responsable") ? DEMO_RESPONSABLE_ID : DEMO_ADMIN_ID;
          }
          cookieStore.set(MOCK_SESSION_COOKIE, matchedId, { path: "/", sameSite: "lax" });
          return { data: { user: getMockAuthUser(matchedId) }, error: null };
        }
        if (action === "signOut") {
          cookieStore.set(MOCK_SESSION_COOKIE, "signed_out", { path: "/", sameSite: "lax" });
          return { error: null };
        }
        return { data: { user: getMockAuthUser(userId) }, error: null };
      },
    };
    return createMockSupabaseClient(serverMockExecutor) as unknown as ReturnType<
      typeof createServerClient<Database>
    >;
  }

  const { url, publishableKey } = getSupabaseConfig();

  return createServerClient<Database>(url, publishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value, options }) => {
          cookieStore.set(name, value, options);
        });
      },
    },
  });
}
