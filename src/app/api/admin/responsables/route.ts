import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getMockStore } from "@/lib/supabase/mock-store";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";

const responsableDetails = z.object({
  email: z.string().trim().email(),
  full_name: z.string().trim().min(2).max(120),
  birth_date: z.string().date().nullable(),
  sex: z.enum(["Garçon", "Fille"]).nullable(),
  guardian_name: z.string().trim().max(120).nullable(),
  guardian_phone: z.string().trim().max(40).nullable(),
  notes: z.string().trim().max(2000).nullable(),
  level_id: z.string().uuid(),
  entry_date: z.string().date(),
});
const responsableInput = z.discriminatedUnion("action", [
  responsableDetails.extend({ action: z.literal("create") }),
  responsableDetails.extend({
    action: z.literal("promote"),
    member_id: z.string().uuid(),
  }),
]);

type AdminClient = ReturnType<typeof createSupabaseClient<Database>>;

async function removeInvitedAccount(
  admin: AdminClient,
  userId: string,
  memberId?: string,
) {
  if (memberId) {
    const { error } = await admin.from("members").delete().eq("id", memberId);
    if (error) return `La fiche créée n’a pas pu être annulée : ${error.message}`;
  }

  const { error } = await admin.auth.admin.deleteUser(userId);
  return error ? `Le compte invité n’a pas pu être annulé : ${error.message}` : null;
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Le contenu envoyé n’est pas un JSON valide." }, { status: 400 });
  }

  const parsed = responsableInput.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Vérifiez les informations du Responsable." }, { status: 400 });
  }
  const input = parsed.data;

  const sessionClient = await createClient();
  const { data: authData, error: authError } = await sessionClient.auth.getUser();
  if (authError || !authData.user) {
    return Response.json({ error: "Connectez-vous pour continuer." }, { status: 401 });
  }

  const { data: actor, error: profileError } = await sessionClient
    .from("profiles")
    .select("role, active")
    .eq("id", authData.user.id)
    .maybeSingle();
  if (profileError) {
    return Response.json({ error: "Impossible de vérifier vos autorisations." }, { status: 500 });
  }
  if (!actor?.active || actor.role !== "admin") {
    return Response.json({ error: "Seul un administrateur peut gérer les Responsables." }, { status: 403 });
  }

  if (!isSupabaseConfigured()) {
    const store = getMockStore();
    const level = store.levels.find((l) => l.id === input.level_id);
    if (!level) {
      return Response.json({ error: "Le niveau sélectionné n’existe plus." }, { status: 400 });
    }
    if (input.action === "promote") {
      const existing = store.members.find((m) => m.id === input.member_id);
      if (!existing || existing.member_kind !== "member" || existing.profile_id) {
        return Response.json({ error: "Ce membre a déjà été promu ou n’existe plus." }, { status: 409 });
      }
    }

    const now = new Date().toISOString();
    const userId = crypto.randomUUID();
    store.profiles.push({
      id: userId,
      full_name: input.full_name,
      role: "responsable",
      active: true,
      created_at: now,
    });
    store.emails[userId] = input.email;

    let memberId: string;
    if (input.action === "create") {
      memberId = crypto.randomUUID();
      store.members.push({
        id: memberId,
        full_name: input.full_name,
        email: input.email,
        birth_date: input.birth_date,
        sex: input.sex,
        guardian_name: input.guardian_name,
        guardian_phone: input.guardian_phone,
        notes: input.notes,
        level_id: input.level_id,
        entry_date: input.entry_date,
        member_kind: "responsable",
        profile_id: userId,
        responsable_id: userId,
        photo_url: null,
        archived_at: null,
        created_at: now,
        updated_at: now,
      });
    } else {
      const target = store.members.find((m) => m.id === input.member_id)!;
      Object.assign(target, {
        full_name: input.full_name,
        email: input.email,
        birth_date: input.birth_date,
        sex: input.sex,
        guardian_name: input.guardian_name,
        guardian_phone: input.guardian_phone,
        notes: input.notes,
        level_id: input.level_id,
        entry_date: input.entry_date,
        member_kind: "responsable",
        profile_id: userId,
        responsable_id: userId,
        updated_at: now,
      });
      memberId = target.id;
    }

    store.responsable_levels.push({
      profile_id: userId,
      level_id: input.level_id,
      assigned_at: now,
    });
    store.audit_log.unshift({
      id: crypto.randomUUID(),
      actor_id: authData.user.id,
      table_name: "members",
      record_id: memberId,
      operation: input.action === "create" ? "INSERT" : "UPDATE",
      changed_fields: ["member_kind", "profile_id", "level_id"],
      created_at: now,
    });

    return Response.json({ member_id: memberId }, { status: input.action === "create" ? 201 : 200 });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) {
    return Response.json(
      { error: "La clé serveur Supabase manque. Configurez SUPABASE_SERVICE_ROLE_KEY côté serveur." },
      { status: 503 },
    );
  }

  const admin = createSupabaseClient<Database>(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: level, error: levelError } = await admin
    .from("levels")
    .select("id")
    .eq("id", input.level_id)
    .maybeSingle();
  if (levelError) {
    return Response.json({ error: "Impossible de vérifier le niveau choisi." }, { status: 500 });
  }
  if (!level) {
    return Response.json({ error: "Le niveau sélectionné n’existe plus." }, { status: 400 });
  }

  if (input.action === "promote") {
    const { data: member, error: memberError } = await admin
      .from("members")
      .select("id, member_kind, profile_id")
      .eq("id", input.member_id)
      .maybeSingle();
    if (memberError) {
      return Response.json({ error: "Impossible de vérifier le membre sélectionné." }, { status: 500 });
    }
    if (!member || member.member_kind !== "member" || member.profile_id) {
      return Response.json({ error: "Ce membre a déjà été promu ou n’existe plus." }, { status: 409 });
    }
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  const { data: invitation, error: invitationError } = await admin.auth.admin.inviteUserByEmail(
    input.email,
    {
      data: { full_name: input.full_name },
      redirectTo: new URL("/auth/callback", appUrl).toString(),
    },
  );
  if (invitationError) {
    return Response.json({ error: `L’invitation n’a pas pu être envoyée : ${invitationError.message}` }, { status: 400 });
  }
  if (!invitation.user) {
    return Response.json({ error: "Supabase n’a pas retourné le compte invité." }, { status: 502 });
  }

  const userId = invitation.user.id;
  const memberValues = {
    full_name: input.full_name,
    email: input.email,
    birth_date: input.birth_date,
    sex: input.sex,
    guardian_name: input.guardian_name,
    guardian_phone: input.guardian_phone,
    notes: input.notes,
    level_id: input.level_id,
    entry_date: input.entry_date,
    member_kind: "responsable" as const,
    profile_id: userId,
    responsable_id: userId,
  };

  let memberId: string | undefined;
  if (input.action === "create") {
    const { data: createdMember, error } = await admin
      .from("members")
      .insert(memberValues)
      .select("id")
      .single();
    if (error) {
      const cleanupError = await removeInvitedAccount(admin, userId);
      return Response.json(
        { error: cleanupError ?? `Le compte a été invité, mais sa fiche n’a pas pu être créée : ${error.message}` },
        { status: 500 },
      );
    }
    memberId = createdMember.id;
  } else {
    const { data: promotedMember, error } = await admin
      .from("members")
      .update(memberValues)
      .eq("id", input.member_id)
      .eq("member_kind", "member")
      .is("profile_id", null)
      .select("id")
      .maybeSingle();
    if (error || !promotedMember) {
      const cleanupError = await removeInvitedAccount(admin, userId);
      return Response.json(
        { error: cleanupError ?? (error
          ? `Le membre n’a pas pu être promu : ${error.message}`
          : "Le membre a été modifié entre-temps. Actualisez la page.") },
        { status: error ? 500 : 409 },
      );
    }
    memberId = promotedMember.id;
  }

  const { error: assignmentError } = await admin
    .from("responsable_levels")
    .insert({ profile_id: userId, level_id: input.level_id });
  if (assignmentError) {
    const cleanupError = await removeInvitedAccount(admin, userId, memberId);
    return Response.json(
      { error: cleanupError ?? `Le Responsable existe, mais son niveau n’a pas pu être attribué : ${assignmentError.message}` },
      { status: 500 },
    );
  }

  return Response.json({ member_id: memberId }, { status: input.action === "create" ? 201 : 200 });
}
