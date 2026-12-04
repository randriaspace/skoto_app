"use client";

import { createBrowserClient } from "@supabase/ssr";
import { getSupabaseConfig, isSupabaseConfigured } from "./config";
import type { Database } from "./database.types";
import { createMockSupabaseClient, type MockExecutor } from "./mock-client";

const browserMockExecutor: MockExecutor = {
  async query(payload) {
    const res = await fetch("/api/mock-supabase", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "query", payload }),
    });
    return res.json();
  },
  async rpc(fn, args) {
    const res = await fetch("/api/mock-supabase", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "rpc", fn, args }),
    });
    return res.json();
  },
  async auth(action, extra) {
    const res = await fetch("/api/mock-supabase", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "auth", action, ...extra }),
    });
    return res.json();
  },
};

export function createClient(): ReturnType<typeof createBrowserClient<Database>> {
  if (!isSupabaseConfigured()) {
    return createMockSupabaseClient(browserMockExecutor) as unknown as ReturnType<
      typeof createBrowserClient<Database>
    >;
  }

  const { url, publishableKey } = getSupabaseConfig();
  return createBrowserClient<Database>(url, publishableKey);
}
