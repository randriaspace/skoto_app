import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");

  if (!code) {
    return NextResponse.json({ error: "Le lien d’authentification est invalide ou expiré." }, { status: 400 });
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    return NextResponse.json({ error: "La vérification du lien a échoué. Demandez un nouveau lien." }, { status: 400 });
  }

  const requestedPath = requestUrl.searchParams.get("next") ?? "/";
  const safePath =
    requestedPath.startsWith("/") &&
    !requestedPath.startsWith("//") &&
    !requestedPath.includes("\\")
      ? requestedPath
      : "/";
  const destination = new URL(safePath, requestUrl.origin);

  return NextResponse.redirect(
    destination.origin === requestUrl.origin
      ? destination
      : new URL("/", requestUrl.origin),
  );
}
