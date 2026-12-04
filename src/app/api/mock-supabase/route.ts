import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  DEMO_ADMIN_ID,
  DEMO_RESPONSABLE_ID,
  MOCK_SESSION_COOKIE,
  executeMockQuery,
  executeMockRpc,
  getMockAuthUser,
  getMockStore,
  resolveMockUserId,
  type MockQueryPayload,
} from "@/lib/supabase/mock-store";

type MockRpcRequest = {
  kind: "rpc";
  fn: string;
  args: Record<string, unknown>;
};

type MockQueryRequest = {
  kind: "query";
  payload: MockQueryPayload;
};

type MockAuthRequest = {
  kind: "auth";
  action: "getUser" | "getClaims" | "signInWithPassword" | "signOut" | "resetPasswordForEmail" | "updateUser" | "exchangeCodeForSession";
  email?: string;
};

type MockRequestBody = MockRpcRequest | MockQueryRequest | MockAuthRequest;

export async function POST(request: Request) {
  let body: MockRequestBody;
  try {
    body = (await request.json()) as MockRequestBody;
  } catch {
    return NextResponse.json({ error: { message: "Requête invalide." } }, { status: 400 });
  }

  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get(MOCK_SESSION_COOKIE)?.value;
  const userId = resolveMockUserId(sessionCookie);

  if (body.kind === "query") {
    const result = executeMockQuery(body.payload, userId);
    return NextResponse.json(result);
  }

  if (body.kind === "rpc") {
    const result = executeMockRpc(body.fn, body.args ?? {}, userId);
    return NextResponse.json(result);
  }

  if (body.kind === "auth") {
    if (body.action === "getUser") {
      return NextResponse.json({
        data: { user: getMockAuthUser(userId) },
        error: null,
      });
    }

    if (body.action === "getClaims") {
      return NextResponse.json({
        data: userId ? { claims: { sub: userId } } : null,
        error: null,
      });
    }

    if (body.action === "signInWithPassword") {
      const store = getMockStore();
      const normalizedEmail = (body.email ?? "").trim().toLowerCase();
      let matchedId = Object.entries(store.emails).find(
        ([, email]) => email.toLowerCase() === normalizedEmail,
      )?.[0];

      if (!matchedId) {
        matchedId = normalizedEmail.includes("responsable")
          ? DEMO_RESPONSABLE_ID
          : DEMO_ADMIN_ID;
      }

      const profile = store.profiles.find((p) => p.id === matchedId);
      if (!profile || !profile.active) {
        return NextResponse.json({
          data: { user: null, session: null },
          error: { message: "Ce compte est désactivé." },
        });
      }

      const user = getMockAuthUser(matchedId);
      const response = NextResponse.json({
        data: { user, session: { access_token: "mock-token", user } },
        error: null,
      });
      response.cookies.set(MOCK_SESSION_COOKIE, matchedId, {
        path: "/",
        sameSite: "lax",
      });
      return response;
    }

    if (body.action === "signOut") {
      const response = NextResponse.json({ error: null });
      response.cookies.set(MOCK_SESSION_COOKIE, "signed_out", {
        path: "/",
        sameSite: "lax",
      });
      return response;
    }

    if (
      body.action === "resetPasswordForEmail" ||
      body.action === "updateUser" ||
      body.action === "exchangeCodeForSession"
    ) {
      return NextResponse.json({
        data: { user: getMockAuthUser(userId) },
        error: null,
      });
    }
  }

  return NextResponse.json({ error: { message: "Action non reconnue." } }, { status: 400 });
}
