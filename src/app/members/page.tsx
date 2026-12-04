"use client";

import {
  Archive,
  ArrowUpCircle,
  Pencil,
  RotateCcw,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { AppShell } from "@/components/app-shell";
import { ConfirmAction } from "@/components/confirm-action";
import { DatePicker } from "@/components/date-picker";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { createClient } from "@/lib/supabase/client";
import type { Database } from "@/lib/supabase/database.types";

type Role = Database["public"]["Enums"]["app_role"];
type MemberRow = Database["public"]["Tables"]["members"]["Row"];
type MemberListItem = Pick<
  MemberRow,
  | "id"
  | "full_name"
  | "birth_date"
  | "sex"
  | "guardian_name"
  | "guardian_phone"
  | "notes"
  | "level_id"
  | "member_kind"
  | "email"
  | "profile_id"
  | "responsable_id"
  | "entry_date"
  | "archived_at"
>;
type Level = Pick<
  Database["public"]["Tables"]["levels"]["Row"],
  "id" | "name" | "color" | "section_id" | "position"
> & { section_name: string };
type ResponsableProfile = Pick<
  Database["public"]["Tables"]["profiles"]["Row"],
  "id" | "full_name" | "active"
>;
type MembersPageData = {
  profileId: string;
  fullName: string;
  role: Role;
  members: MemberListItem[];
  levels: Level[];
  responsables: ResponsableProfile[];
};

const memberSchema = z.object({
  full_name: z.string().trim().min(2, "Saisissez au moins deux caractères."),
  birth_date: z.string(),
  sex: z.enum(["", "Garçon", "Fille"]),
  guardian_name: z.string(),
  guardian_phone: z.string(),
  notes: z.string(),
  level_id: z.string().uuid("Sélectionnez un niveau."),
  email: z.union([
    z.literal(""),
    z.string().trim().email("Saisissez une adresse e-mail valide."),
  ]),
  entry_date: z.string().min(1, "La date d’entrée est obligatoire."),
});

type MemberFormValues = z.infer<typeof memberSchema>;
type MemberStatus = "active" | "archived" | "all";
type MemberKindFilter = "all" | "member" | "responsable";
type FormMode = "member" | "responsable" | "edit" | "promote";

const emptyForm: MemberFormValues = {
  full_name: "",
  birth_date: "",
  sex: "",
  guardian_name: "",
  guardian_phone: "",
  notes: "",
  level_id: "",
  email: "",
  entry_date: new Date().toISOString().slice(0, 10),
};

async function loadMembersPage(): Promise<MembersPageData | null> {
  const supabase = createClient();
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError) throw authError;
  if (!authData.user) return null;

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("full_name, role, active")
    .eq("id", authData.user.id)
    .maybeSingle();
  if (profileError) throw profileError;
  if (!profile) throw new Error("Votre profil n’a pas été créé.");
  if (!profile.active) {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    return null;
  }

  let assignedLevelIds: Set<string> | null = null;
  if (profile.role === "responsable") {
    const { data, error } = await supabase
      .from("responsable_levels")
      .select("level_id")
      .eq("profile_id", authData.user.id);
    if (error) throw error;
    assignedLevelIds = new Set(data.map((assignment) => assignment.level_id));
  }

  const [membersResult, levelsResult, sectionsResult] = await Promise.all([
    supabase
      .from("members")
      .select("id, full_name, birth_date, sex, guardian_name, guardian_phone, notes, level_id, member_kind, email, profile_id, responsable_id, entry_date, archived_at")
      .order("full_name"),
    supabase
      .from("levels")
      .select("id, name, color, section_id, position")
      .order("position"),
    supabase.from("sections").select("id, name"),
  ]);
  if (membersResult.error) throw membersResult.error;
  if (levelsResult.error) throw levelsResult.error;
  if (sectionsResult.error) throw sectionsResult.error;
  if (!membersResult.data || !levelsResult.data || !sectionsResult.data) {
    throw new Error("Supabase returned incomplete member data.");
  }

  let responsables: ResponsableProfile[] = [];
  if (profile.role === "admin") {
    const { data, error } = await supabase
      .from("profiles")
      .select("id, full_name, active")
      .eq("role", "responsable")
      .order("full_name");
    if (error) throw error;
    if (!data) throw new Error("Supabase returned incomplete profile data.");
    responsables = data;
  }

  const sectionNames = new Map(
    sectionsResult.data.map((section) => [section.id, section.name]),
  );
  const levels = levelsResult.data
    .filter((level) => assignedLevelIds === null || assignedLevelIds.has(level.id))
    .map((level) => ({
      ...level,
      section_name: sectionNames.get(level.section_id) ?? "",
    }));

  return {
    profileId: authData.user.id,
    fullName: profile.full_name,
    role: profile.role,
    members: membersResult.data,
    levels,
    responsables,
  };
}

function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Une erreur inattendue s’est produite.";
}

export default function MembersPage() {
  const router = useRouter();
  const supabase = createClient();
  const [data, setData] = useState<MembersPageData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<MemberStatus>("active");
  const [kindFilter, setKindFilter] = useState<MemberKindFilter>("all");
  const [levelFilter, setLevelFilter] = useState("all");
  const [editing, setEditing] = useState<MemberListItem | null>(null);
  const [formMode, setFormMode] = useState<FormMode>("member");
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const form = useForm<MemberFormValues>({
    resolver: zodResolver(memberSchema),
    defaultValues: emptyForm,
  });
  const { reset: resetForm } = form;

  useEffect(() => {
    let active = true;
    loadMembersPage()
      .then((result) => {
        if (!active) return;
        if (!result) {
          router.replace("/login");
          return;
        }
        setData(result);
        setLoadError("");
        if (new URLSearchParams(window.location.search).get("new") === "1") {
          resetForm({
            ...emptyForm,
            level_id: result.levels[0]?.id ?? "",
          });
          setFormMode(result.role === "admin" ? "responsable" : "member");
          setModalOpen(true);
          const url = new URL(window.location.href);
          url.searchParams.delete("new");
          window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
        }
      })
      .catch((error: unknown) => {
        if (active) setLoadError(getErrorMessage(error));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [reloadKey, resetForm, router]);

  const levelById = useMemo(
    () => new Map((data?.levels ?? []).map((level) => [level.id, level])),
    [data?.levels],
  );
  const responsableById = useMemo(
    () => new Map((data?.responsables ?? []).map((profile) => [profile.id, profile])),
    [data?.responsables],
  );
  const filteredMembers = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase("fr-FR");
    return (data?.members ?? []).filter((member) => {
      if (status === "active" && member.archived_at) return false;
      if (status === "archived" && !member.archived_at) return false;
      if (data?.role === "admin" && kindFilter !== "all" && member.member_kind !== kindFilter) return false;
      if (levelFilter !== "all" && member.level_id !== levelFilter) return false;
      if (!normalizedSearch) return true;

      const haystack = [
        member.full_name,
        member.guardian_name ?? "",
        member.guardian_phone ?? "",
        member.email ?? "",
      ].join(" ").toLocaleLowerCase("fr-FR");
      return haystack.includes(normalizedSearch);
    });
  }, [data?.members, data?.role, kindFilter, levelFilter, search, status]);

  const openCreateForm = () => {
    if (!data) return;
    setEditing(null);
    setFormMode(data.role === "admin" ? "responsable" : "member");
    setActionError("");
    setNotice("");
    form.reset({
      ...emptyForm,
      level_id: data.levels[0]?.id ?? "",
    });
    setModalOpen(true);
  };

  const openEditForm = (member: MemberListItem) => {
    setEditing(member);
    setFormMode("edit");
    setActionError("");
    setNotice("");
    form.reset({
      full_name: member.full_name,
      birth_date: member.birth_date ?? "",
      sex: member.sex === "Garçon" || member.sex === "Fille" ? member.sex : "",
      guardian_name: member.guardian_name ?? "",
      guardian_phone: member.guardian_phone ?? "",
      notes: member.notes ?? "",
      level_id: member.level_id,
      email: member.email ?? "",
      entry_date: member.entry_date,
    });
    setModalOpen(true);
  };

  const openPromotionForm = (member: MemberListItem) => {
    setEditing(member);
    setFormMode("promote");
    setActionError("");
    setNotice("");
    form.reset({
      full_name: member.full_name,
      birth_date: member.birth_date ?? "",
      sex: member.sex === "Garçon" || member.sex === "Fille" ? member.sex : "",
      guardian_name: member.guardian_name ?? "",
      guardian_phone: member.guardian_phone ?? "",
      notes: member.notes ?? "",
      level_id: member.level_id,
      email: member.email ?? "",
      entry_date: member.entry_date,
    });
    setModalOpen(true);
  };

  const saveMember = async (values: MemberFormValues) => {
    if (!data) return;
    setSaving(true);
    setActionError("");

    const details = {
      full_name: values.full_name,
      birth_date: values.birth_date || null,
      sex: values.sex || null,
      guardian_name: values.guardian_name.trim() || null,
      guardian_phone: values.guardian_phone.trim() || null,
      notes: values.notes.trim() || null,
      level_id: values.level_id,
      entry_date: values.entry_date,
    };

    try {
      if (formMode === "responsable" || formMode === "promote") {
        const email = values.email.trim();
        if (!email) throw new Error("Saisissez une adresse e-mail pour envoyer l’invitation.");
        const response = await fetch("/api/admin/responsables", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: formMode === "promote" ? "promote" : "create",
            ...(formMode === "promote" && editing ? { member_id: editing.id } : {}),
            ...details,
            email,
          }),
        });
        const result = await response.json() as { error?: string };
        if (!response.ok) throw new Error(result.error ?? "L’opération a échoué.");
      } else {
        const payload = {
          ...details,
          email: values.email.trim() || null,
          ...(formMode === "member"
            ? {
                member_kind: "member" as const,
                profile_id: null,
                responsable_id: data.profileId,
              }
            : {}),
        };
        const result = editing
          ? await supabase.from("members").update(payload).eq("id", editing.id)
          : await supabase.from("members").insert(payload);
        if (result.error) throw result.error;
      }

      setModalOpen(false);
      setNotice(formMode === "promote"
        ? "Le membre a été promu Responsable et une invitation lui a été envoyée."
        : formMode === "responsable"
          ? "Le Responsable a été ajouté et son invitation a été envoyée."
          : editing
            ? "La fiche du membre a été mise à jour."
            : "Le membre a été ajouté.");
      setLoading(true);
      setReloadKey((key) => key + 1);
    } catch (error) {
      setActionError(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const setArchived = async (member: MemberListItem) => {
    setActionError("");
    const { error } = await supabase
      .from("members")
      .update({ archived_at: member.archived_at ? null : new Date().toISOString() })
      .eq("id", member.id);
    if (error) {
      setActionError(getErrorMessage(error));
      return;
    }
    setNotice(member.archived_at ? "Le membre a été restauré." : "Le membre a été archivé.");
    setLoading(true);
    setReloadKey((key) => key + 1);
  };

  const roleLabel = data?.role === "admin" ? "Président · Admin" : "Responsable";

  return (
    <AppShell fullName={data?.fullName ?? "Chargement…"} role={roleLabel}>
      <div className="space-y-6">
          <div className="page-heading">
            <div>
              <p className="eyebrow">Gestion des membres</p>
              <h1>Membres</h1>
              <p className="subtitle">Les Responsables encadrent le groupe ; les membres sont inscrits dans leurs niveaux.</p>
            </div>
            <Button onClick={openCreateForm} disabled={!data || data.levels.length === 0}>
              <UserPlus size={18} /> {data?.role === "admin" ? "Ajouter un Responsable" : "Ajouter un membre"}
            </Button>
          </div>

          {notice && <Alert role="status"><AlertDescription>{notice}</AlertDescription></Alert>}
          {actionError && <Alert variant="destructive"><AlertDescription>{actionError}</AlertDescription></Alert>}

          {loading && <Card><CardContent className="py-6 text-sm text-muted-foreground" role="status">Chargement des membres…</CardContent></Card>}
          {!loading && loadError && (
            <Alert variant="destructive">
              <AlertTitle>Impossible de charger les membres</AlertTitle>
              <AlertDescription className="flex flex-col items-start gap-3">
                <span>{loadError}</span>
                <Button variant="outline" onClick={() => { setLoading(true); setReloadKey((key) => key + 1); }}>Réessayer</Button>
              </AlertDescription>
            </Alert>
          )}
          {!loading && !loadError && data && (
            <>
              {data.levels.length === 0 && data.role === "responsable" && (
                <Alert><AlertDescription>Aucun niveau ne vous est attribué. Contactez l’administrateur pour accéder aux membres.</AlertDescription></Alert>
              )}
              {data.role === "admin" && data.responsables.length === 0 && (
                <Alert><AlertDescription>Commencez par ajouter un Responsable. Il recevra une invitation et pourra ensuite inscrire les membres de son niveau.</AlertDescription></Alert>
              )}

              <section className="members-toolbar" aria-label="Filtres des membres">
                <label className="filter-field">
                  <span>Rechercher</span>
                  <Input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Nom, e-mail ou téléphone"
                    aria-label="Rechercher un membre"
                  />
                </label>
                {data.role === "admin" && (
                  <label className="filter-field">
                    <span>Type</span>
                    <NativeSelect value={kindFilter} onChange={(event) => setKindFilter(event.target.value as MemberKindFilter)}>
                      <NativeSelectOption value="all">Tous les types</NativeSelectOption>
                      <NativeSelectOption value="member">Membres simples</NativeSelectOption>
                      <NativeSelectOption value="responsable">Responsables</NativeSelectOption>
                    </NativeSelect>
                  </label>
                )}
                <label className="filter-field">
                  <span>Statut</span>
                  <NativeSelect value={status} onChange={(event) => setStatus(event.target.value as MemberStatus)}>
                    <NativeSelectOption value="active">Actifs</NativeSelectOption>
                    <NativeSelectOption value="archived">Archivés</NativeSelectOption>
                    <NativeSelectOption value="all">Tous</NativeSelectOption>
                  </NativeSelect>
                </label>
                <label className="filter-field">
                  <span>Niveau</span>
                  <NativeSelect value={levelFilter} onChange={(event) => setLevelFilter(event.target.value)}>
                    <NativeSelectOption value="all">Tous les niveaux</NativeSelectOption>
                    {data.levels.map((level) => <NativeSelectOption value={level.id} key={level.id}>{level.name}</NativeSelectOption>)}
                  </NativeSelect>
                </label>
                <p className="members-count">{filteredMembers.length} membre{filteredMembers.length === 1 ? "" : "s"}</p>
              </section>

              <Card className="members-table-panel">
                <CardContent className="p-0">
                {filteredMembers.length === 0 ? (
                  <div className="empty-members">
                    <Users size={28} />
                    <strong>Aucun membre trouvé</strong>
                    <span>Modifiez les filtres ou ajoutez un {data.role === "admin" ? "Responsable" : "membre"}.</span>
                  </div>
                ) : (
                  <div className="members-table-scroll">
                    <Table className="members-table">
                      <TableHeader>
                        <TableRow>
                          <TableHead>Nom</TableHead>
                          <TableHead>Type</TableHead>
                          <TableHead>Niveau</TableHead>
                          {data.role === "admin" && <TableHead>Responsable / compte</TableHead>}
                          <TableHead>Entrée</TableHead>
                          <TableHead>Statut</TableHead>
                          <TableHead><span className="visually-hidden">Actions</span></TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {filteredMembers.map((member) => {
                          const level = levelById.get(member.level_id);
                          const responsable = member.responsable_id
                            ? responsableById.get(member.responsable_id)
                            : undefined;
                          return (
                            <TableRow key={member.id}>
                              <TableCell>
                                <strong>{member.full_name}</strong>
                                <span className="member-secondary">{member.guardian_name || member.email || " "}</span>
                              </TableCell>
                              <TableCell>
                                <Badge variant={member.member_kind === "responsable" ? "outline" : "secondary"}>
                                  {member.member_kind === "responsable" ? "Responsable" : "Membre"}
                                </Badge>
                              </TableCell>
                              <TableCell>
                                {level ? (
                                  <Badge variant="outline">
                                    <span className="size-2 rounded-full" style={{ background: level.color }} />
                                    {level.name}
                                  </Badge>
                                ) : <span className="member-secondary">Niveau indisponible</span>}
                              </TableCell>
                              {data.role === "admin" && (
                                <TableCell>
                                  {member.member_kind === "responsable"
                                    ? member.profile_id ? "Compte lié" : "Accès à configurer"
                                    : responsable?.full_name ?? "Responsable indisponible"}
                                </TableCell>
                              )}
                              <TableCell>{new Intl.DateTimeFormat("fr-FR").format(new Date(`${member.entry_date}T00:00:00`))}</TableCell>
                              <TableCell>
                                <Badge variant={member.archived_at ? "outline" : "secondary"}>
                                  {member.archived_at ? "Archivé" : "Actif"}
                                </Badge>
                              </TableCell>
                              <TableCell>
                                <div className="member-actions">
                                  <Button variant="ghost" size="icon" onClick={() => openEditForm(member)} aria-label={`Modifier ${member.full_name}`} title="Modifier"><Pencil size={17} /></Button>
                                  {data.role === "admin" && member.member_kind === "member" && (
                                    <Button variant="ghost" size="icon" onClick={() => openPromotionForm(member)} aria-label={`Promouvoir ${member.full_name} en Responsable`} title="Promouvoir en Responsable"><ArrowUpCircle size={17} /></Button>
                                  )}
                                  <ConfirmAction
                                    trigger={member.archived_at ? <RotateCcw /> : <Archive />}
                                    ariaLabel={member.archived_at ? `Restaurer ${member.full_name}` : `Archiver ${member.full_name}`}
                                    title={member.archived_at ? "Restaurer ce membre ?" : "Archiver ce membre ?"}
                                    description={`${member.full_name} ${member.archived_at ? "sera de nouveau actif dans le groupe." : "sera archivé et retiré des listes actives."}`}
                                    confirmLabel={member.archived_at ? "Restaurer" : "Archiver"}
                                    destructive={!member.archived_at}
                                    onConfirm={() => setArchived(member)}
                                  />
                                </div>
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                )}
                </CardContent>
              </Card>
            </>
          )}
      </div>

      {modalOpen && data && (
        <Dialog open={modalOpen} onOpenChange={setModalOpen}>
          <DialogContent showCloseButton={false} className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
            <DialogHeader className="flex-row items-start justify-between">
              <div>
                <p className="eyebrow">{formMode === "promote" ? "Évolution de rôle" : editing ? "Modifier la fiche" : "Nouvelle fiche"}</p>
                <DialogTitle className="text-xl">
                  {formMode === "promote"
                    ? "Promouvoir en Responsable"
                    : formMode === "responsable"
                      ? "Ajouter un Responsable"
                      : editing
                        ? "Modifier une fiche"
                        : "Ajouter un membre"}
                </DialogTitle>
              </div>
              <DialogClose render={<Button variant="ghost" size="icon" aria-label="Fermer" />}>
                <X aria-hidden="true" />
              </DialogClose>
            </DialogHeader>

            <form className="member-form" onSubmit={form.handleSubmit(saveMember)}>
              <div className="member-form-grid">
                <label className="form-field form-field-wide">
                  <span>Nom complet *</span>
                  <Input {...form.register("full_name")} autoComplete="name" />
                  {form.formState.errors.full_name && <small>{form.formState.errors.full_name.message}</small>}
                </label>
                <label className="form-field">
                  <span>Date de naissance</span>
                  <Controller
                    control={form.control}
                    name="birth_date"
                    render={({ field }) => (
                      <DatePicker
                        value={field.value}
                        onChange={field.onChange}
                        placeholder="Date de naissance"
                        aria-invalid={Boolean(form.formState.errors.birth_date)}
                      />
                    )}
                  />
                </label>
                <label className="form-field">
                  <span>Sexe</span>
                  <NativeSelect {...form.register("sex")}>
                    <NativeSelectOption value="">Non précisé</NativeSelectOption>
                    <NativeSelectOption value="Garçon">Garçon</NativeSelectOption>
                    <NativeSelectOption value="Fille">Fille</NativeSelectOption>
                  </NativeSelect>
                </label>
                <label className="form-field">
                  <span>Niveau *</span>
                  <NativeSelect {...form.register("level_id")}>
                    <NativeSelectOption value="">Choisir un niveau</NativeSelectOption>
                    {data.levels.map((level) => <NativeSelectOption value={level.id} key={level.id}>{level.section_name} · {level.name}</NativeSelectOption>)}
                  </NativeSelect>
                  {form.formState.errors.level_id && <small>{form.formState.errors.level_id.message}</small>}
                </label>
                {(formMode !== "edit" || editing?.member_kind !== "responsable") && (
                  <label className="form-field">
                    <span>{formMode === "responsable" || formMode === "promote" ? "E-mail d’invitation *" : "E-mail (facultatif)"}</span>
                    <Input
                      type="email"
                      autoComplete="email"
                      {...form.register("email")}
                      required={formMode === "responsable" || formMode === "promote"}
                    />
                    {form.formState.errors.email && <small>{form.formState.errors.email.message}</small>}
                  </label>
                )}
                <label className="form-field">
                  <span>Nom du tuteur</span>
                  <Input {...form.register("guardian_name")} autoComplete="name" />
                </label>
                <label className="form-field">
                  <span>Téléphone du tuteur</span>
                  <Input type="tel" {...form.register("guardian_phone")} autoComplete="tel" />
                </label>
                <label className="form-field">
                  <span>Date d’entrée *</span>
                  <Controller
                    control={form.control}
                    name="entry_date"
                    render={({ field }) => (
                      <DatePicker
                        value={field.value}
                        onChange={field.onChange}
                        placeholder="Date d’entrée"
                        aria-invalid={Boolean(form.formState.errors.entry_date)}
                      />
                    )}
                  />
                  {form.formState.errors.entry_date && <small>{form.formState.errors.entry_date.message}</small>}
                </label>
                <label className="form-field form-field-wide">
                  <span>Notes</span>
                  <Textarea rows={3} {...form.register("notes")} />
                </label>
              </div>
              {(formMode === "responsable" || formMode === "promote") && (
                <Alert><AlertDescription>
                  {formMode === "promote"
                    ? "La fiche sera liée au compte Responsable créé avec cette adresse. Le membre conservera son historique."
                    : "Une invitation de connexion sera envoyée à cette adresse. L’accès sera lié à cette fiche."}
                </AlertDescription></Alert>
              )}
              {actionError && <Alert variant="destructive"><AlertDescription>{actionError}</AlertDescription></Alert>}
              <div className="dialog-actions">
                <Button variant="outline" type="button" onClick={() => setModalOpen(false)}>Annuler</Button>
                <Button type="submit" disabled={saving || data.levels.length === 0}>
                  {saving
                    ? "Enregistrement…"
                    : formMode === "promote"
                      ? "Promouvoir et inviter"
                      : formMode === "responsable"
                        ? "Créer et inviter"
                        : editing
                          ? "Enregistrer"
                          : "Ajouter le membre"}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      )}
    </AppShell>
  );
}
