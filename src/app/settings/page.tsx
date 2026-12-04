"use client";

import {
  CircleCheck,
  ClipboardList,
  Pencil,
  ShieldCheck,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { AppShell } from "@/components/app-shell";
import { ConfirmAction } from "@/components/confirm-action";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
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
import { createClient } from "@/lib/supabase/client";
import type { Database } from "@/lib/supabase/database.types";

type Role = Database["public"]["Enums"]["app_role"];
type Profile = Pick<
  Database["public"]["Tables"]["profiles"]["Row"],
  "id" | "full_name" | "role" | "active" | "created_at"
>;
type AuditEntry = Pick<
  Database["public"]["Tables"]["audit_log"]["Row"],
  "id" | "actor_id" | "table_name" | "record_id" | "operation" | "changed_fields" | "created_at"
>;
type SettingsData = {
  profileId: string;
  fullName: string;
  role: Role;
  profiles: Profile[];
  linkedResponsableProfileIds: string[];
  auditEntries: AuditEntry[];
  totalAuditCount: number;
};
type AuditOperation = "all" | Database["public"]["Tables"]["audit_log"]["Row"]["operation"];

const pageSize = 25;

const auditTables = [
  "profiles",
  "sections",
  "levels",
  "responsable_levels",
  "members",
  "finance_entries",
  "activities",
  "activity_levels",
  "activity_participants",
];

const profileSchema = z.object({
  full_name: z.string().trim().min(2, "Saisissez au moins deux caractères."),
  role: z.enum(["admin", "responsable"]),
  active: z.boolean(),
});

type ProfileFormValues = z.infer<typeof profileSchema>;

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat("fr-FR", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Une erreur inattendue s’est produite.";
}

async function loadSettings(filters: {
  page: number;
  tableName: string;
  operation: AuditOperation;
}): Promise<SettingsData | null> {
  const supabase = createClient();
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError) throw authError;
  if (!authData.user) return null;

  const { data: currentProfile, error: profileError } = await supabase
    .from("profiles")
    .select("full_name, role, active")
    .eq("id", authData.user.id)
    .maybeSingle();
  if (profileError) throw profileError;
  if (!currentProfile) throw new Error("Votre profil n’a pas été créé.");
  if (!currentProfile.active) {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    return null;
  }

  let profilesQuery = supabase
    .from("profiles")
    .select("id, full_name, role, active, created_at")
    .order("full_name");
  if (currentProfile.role !== "admin") profilesQuery = profilesQuery.eq("id", authData.user.id);

  const [profilesResult, linkedProfilesResult, auditResult] = await Promise.all([
    profilesQuery,
    currentProfile.role === "admin"
      ? supabase.from("members").select("profile_id").not("profile_id", "is", null)
      : Promise.resolve({ data: [], error: null }),
    currentProfile.role === "admin"
      ? (() => {
          let query = supabase
            .from("audit_log")
            .select("id, actor_id, table_name, record_id, operation, changed_fields, created_at", {
              count: "exact",
            })
            .order("created_at", { ascending: false })
            .range(filters.page * pageSize, (filters.page + 1) * pageSize - 1);
          if (filters.tableName !== "all") query = query.eq("table_name", filters.tableName);
          if (filters.operation !== "all") query = query.eq("operation", filters.operation);
          return query;
        })()
      : Promise.resolve({ data: [], error: null, count: 0 }),
  ]);
  if (profilesResult.error) throw profilesResult.error;
  if (linkedProfilesResult.error) throw linkedProfilesResult.error;
  if (auditResult.error) throw auditResult.error;
  if (!profilesResult.data || !linkedProfilesResult.data || !auditResult.data) {
    throw new Error("Supabase a renvoyé des données de paramètres incomplètes.");
  }

  return {
    profileId: authData.user.id,
    fullName: currentProfile.full_name,
    role: currentProfile.role,
    profiles: profilesResult.data,
    linkedResponsableProfileIds: linkedProfilesResult.data.flatMap((member) =>
      member.profile_id ? [member.profile_id] : [],
    ),
    auditEntries: auditResult.data,
    totalAuditCount: auditResult.count ?? auditResult.data.length,
  };
}

export default function SettingsPage() {
  const router = useRouter();
  const supabase = createClient();
  const [data, setData] = useState<SettingsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");
  const [editing, setEditing] = useState<Profile | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [page, setPage] = useState(0);
  const [tableFilter, setTableFilter] = useState("all");
  const [operationFilter, setOperationFilter] = useState<AuditOperation>("all");
  const [reloadKey, setReloadKey] = useState(0);

  const form = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: { full_name: "", role: "responsable", active: true },
  });

  useEffect(() => {
    let active = true;
    loadSettings({ page, tableName: tableFilter, operation: operationFilter })
      .then((result) => {
        if (!active) return;
        if (!result) {
          router.replace("/login");
          return;
        }
        setData(result);
        setLoadError("");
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
  }, [page, tableFilter, operationFilter, reloadKey, router]);

  const reloadSettings = () => {
    setLoading(true);
    setReloadKey((key) => key + 1);
  };

  const openProfileForm = (profile: Profile) => {
    setEditing(profile);
    setActionError("");
    setNotice("");
    form.reset({
      full_name: profile.full_name,
      role: profile.role,
      active: profile.active,
    });
    setModalOpen(true);
  };

  const saveProfile = async (values: ProfileFormValues) => {
    if (!data || !editing || data.role !== "admin") return;
    const isSelf = editing.id === data.profileId;
    if (
      data.linkedResponsableProfileIds.includes(editing.id)
      && values.role !== "responsable"
    ) {
      setActionError("Dissociez d’abord cette fiche Responsable avant de modifier le rôle du compte.");
      return;
    }
    const payload: Database["public"]["Tables"]["profiles"]["Update"] = {
      full_name: values.full_name.trim(),
    };
    if (!isSelf) {
      payload.role = values.role;
      payload.active = values.active;
    }

    setSaving(true);
    setActionError("");
    try {
      const { error } = await supabase.from("profiles").update(payload).eq("id", editing.id);
      if (error) throw error;
      setModalOpen(false);
      setNotice("Le profil a été mis à jour.");
      reloadSettings();
    } catch (error) {
      setActionError(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const changeProfileActive = async (profile: Profile) => {
    if (!data || data.role !== "admin" || profile.id === data.profileId) return;
    setActionError("");
    try {
      const { error } = await supabase
        .from("profiles")
        .update({ active: !profile.active })
        .eq("id", profile.id);
      if (error) throw error;
      setNotice(profile.active ? "Le compte a été désactivé." : "Le compte a été réactivé.");
      reloadSettings();
    } catch (error) {
      setActionError(getErrorMessage(error));
    }
  };

  const pageCount = Math.max(1, Math.ceil((data?.totalAuditCount ?? 0) / pageSize));
  const roleLabel = data?.role === "admin" ? "Président · Admin" : "Responsable";
  const profileNameById = new Map((data?.profiles ?? []).map((profile) => [profile.id, profile.full_name]));

  return (
    <AppShell fullName={data?.fullName ?? "Chargement…"} role={roleLabel}>
      <div className="space-y-6">
          <div className="page-heading">
            <div>
              <p className="eyebrow">Administration</p>
              <h1>Paramètres</h1>
              <p className="subtitle">Gérez les comptes et consultez l’historique des modifications.</p>
            </div>
          </div>
          {notice && <Alert role="status"><AlertDescription>{notice}</AlertDescription></Alert>}
          {actionError && <Alert variant="destructive"><AlertDescription>{actionError}</AlertDescription></Alert>}
          {loading && <Card><CardContent className="py-6 text-sm text-muted-foreground" role="status">Chargement des paramètres…</CardContent></Card>}
          {!loading && loadError && (
            <Alert variant="destructive">
              <AlertTitle>Impossible de charger les paramètres</AlertTitle>
              <AlertDescription className="flex flex-col items-start gap-3">
                <span>{loadError}</span>
                <Button variant="outline" onClick={reloadSettings}>Réessayer</Button>
              </AlertDescription>
            </Alert>
          )}
          {!loading && !loadError && data && (
            <>
              {data.role === "admin" ? (
                <>
                  <Card className="settings-section">
                    <div className="panel-heading">
                      <div><h2>Comptes utilisateurs</h2><p>Les nouveaux utilisateurs sont créés dans Supabase Studio.</p></div>
                    </div>
                    {data.profiles.length === 0 ? (
                      <p className="empty-state">Aucun compte disponible.</p>
                    ) : (
                      <div className="members-table-scroll">
                        <Table className="members-table settings-table">
                          <TableHeader>
                            <TableRow><TableHead>Nom</TableHead><TableHead>Rôle</TableHead><TableHead>Statut</TableHead><TableHead>Créé le</TableHead><TableHead><span className="visually-hidden">Actions</span></TableHead></TableRow>
                          </TableHeader>
                          <TableBody>
                            {data.profiles.map((profile) => {
                              const isSelf = profile.id === data.profileId;
                              return (
                                <TableRow key={profile.id}>
                                  <TableCell>
                                    <strong>{profile.full_name}{isSelf ? " · Vous" : ""}</strong>
                                    <span className="member-secondary" title={profile.id}>{profile.id.slice(0, 8)}…</span>
                                  </TableCell>
                                  <TableCell>{profile.role === "admin" ? "Administrateur" : "Responsable"}</TableCell>
                                  <TableCell>
                                    <Badge variant={profile.active ? "secondary" : "outline"}>
                                      {profile.active ? "Actif" : "Désactivé"}
                                    </Badge>
                                  </TableCell>
                                  <TableCell>{formatDateTime(profile.created_at)}</TableCell>
                                  <TableCell>
                                    <div className="member-actions">
                                      <Button variant="ghost" size="icon" onClick={() => openProfileForm(profile)} aria-label={`Modifier le profil ${profile.full_name}`} title="Modifier le profil"><Pencil size={17} /></Button>
                                      <ConfirmAction
                                        trigger={profile.active ? <X /> : <CircleCheck />}
                                        ariaLabel={profile.active ? `Désactiver ${profile.full_name}` : `Réactiver ${profile.full_name}`}
                                        title={profile.active ? "Désactiver ce compte ?" : "Réactiver ce compte ?"}
                                        description={`${profile.full_name} ${profile.active ? "ne pourra plus se connecter à Skoto." : "pourra de nouveau se connecter à Skoto."}`}
                                        confirmLabel={profile.active ? "Désactiver" : "Réactiver"}
                                        destructive={profile.active}
                                        disabled={isSelf}
                                        onConfirm={() => changeProfileActive(profile)}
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
                    <p className="settings-note">La création d’un compte et la gestion de son adresse e-mail se font dans Supabase Studio. Pour éviter de perdre l’accès, votre propre rôle et votre statut ne peuvent pas être modifiés ici.</p>
                  </Card>

                  <Card className="settings-section">
                    <div className="panel-heading">
                      <div><h2>Historique des modifications</h2><p>Actions enregistrées automatiquement sur les données du groupe.</p></div>
                      <ClipboardList size={20} />
                    </div>
                    <div className="audit-filters">
                      <label className="filter-field">
                        <span>Table</span>
                        <NativeSelect value={tableFilter} onChange={(event) => {
                          setPage(0);
                          setTableFilter(event.target.value);
                          setLoading(true);
                        }}>
                          <NativeSelectOption value="all">Toutes les tables</NativeSelectOption>
                          {auditTables.map((table) => <NativeSelectOption value={table} key={table}>{table}</NativeSelectOption>)}
                        </NativeSelect>
                      </label>
                      <label className="filter-field">
                        <span>Opération</span>
                        <NativeSelect value={operationFilter} onChange={(event) => {
                          setPage(0);
                          setOperationFilter(event.target.value as AuditOperation);
                          setLoading(true);
                        }}>
                          <NativeSelectOption value="all">Toutes</NativeSelectOption>
                          <NativeSelectOption value="INSERT">Création</NativeSelectOption>
                          <NativeSelectOption value="UPDATE">Modification</NativeSelectOption>
                          <NativeSelectOption value="DELETE">Suppression</NativeSelectOption>
                        </NativeSelect>
                      </label>
                      <p className="members-count">{data.totalAuditCount} entrée{data.totalAuditCount === 1 ? "" : "s"}</p>
                    </div>
                    {data.auditEntries.length === 0 ? (
                      <div className="empty-members audit-empty">
                        <ClipboardList size={26} />
                        <strong>Aucune modification trouvée</strong>
                        <span>L’historique apparaîtra ici après les premières opérations.</span>
                      </div>
                    ) : (
                      <div className="members-table-scroll">
                        <Table className="members-table audit-table">
                          <TableHeader>
                            <TableRow><TableHead>Date</TableHead><TableHead>Compte</TableHead><TableHead>Table</TableHead><TableHead>Opération</TableHead><TableHead>Champs modifiés</TableHead><TableHead>Enregistrement</TableHead></TableRow>
                          </TableHeader>
                          <TableBody>
                            {data.auditEntries.map((entry) => (
                              <TableRow key={entry.id}>
                                <TableCell>{formatDateTime(entry.created_at)}</TableCell>
                                <TableCell>{entry.actor_id ? profileNameById.get(entry.actor_id) ?? "Compte indisponible" : "Système"}</TableCell>
                                <TableCell><code>{entry.table_name}</code></TableCell>
                                <TableCell>
                                  <Badge variant={entry.operation === "DELETE" ? "destructive" : "secondary"}>
                                    {entry.operation === "INSERT" ? "Création" : entry.operation === "UPDATE" ? "Modification" : "Suppression"}
                                  </Badge>
                                </TableCell>
                                <TableCell><span className="audit-fields">{entry.changed_fields.length ? entry.changed_fields.join(", ") : "—"}</span></TableCell>
                                <TableCell><code title={entry.record_id}>{entry.record_id.length > 18 ? `${entry.record_id.slice(0, 18)}…` : entry.record_id}</code></TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    )}
                    <div className="finance-pagination">
                      <span>Page {page + 1} sur {pageCount}</span>
                      <div>
                        <Button variant="outline" onClick={() => { setPage((current) => Math.max(0, current - 1)); setLoading(true); }} disabled={page === 0}>Précédent</Button>
                        <Button variant="outline" onClick={() => { setPage((current) => Math.min(pageCount - 1, current + 1)); setLoading(true); }} disabled={page >= pageCount - 1}>Suivant</Button>
                      </div>
                    </div>
                  </Card>
                </>
              ) : (
                <Card className="settings-responsable">
                  <div className="metric-icon green"><ShieldCheck size={22} /></div>
                  <h2>Votre compte Responsable</h2>
                  <p><strong>{data.fullName}</strong></p>
                  <p>Les paramètres des comptes et l’historique sont réservés aux administrateurs. Contactez un administrateur pour modifier votre nom ou votre accès.</p>
                </Card>
              )}
            </>
          )}
      </div>

      {modalOpen && editing && data && (
        <Dialog open={modalOpen} onOpenChange={setModalOpen}>
          <DialogContent showCloseButton={false} className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
            <DialogHeader className="flex-row items-start justify-between">
              <div>
                <p className="eyebrow">Compte utilisateur</p>
                <DialogTitle className="text-xl">Modifier le profil</DialogTitle>
              </div>
              <DialogClose render={<Button variant="ghost" size="icon" aria-label="Fermer" />}>
                <X aria-hidden="true" />
              </DialogClose>
            </DialogHeader>
            <form onSubmit={form.handleSubmit(saveProfile)}>
              <div className="member-form-grid">
                <label className="form-field form-field-wide">
                  <span>Nom affiché *</span>
                  <Input {...form.register("full_name")} autoFocus maxLength={120} />
                  {form.formState.errors.full_name && <small>{form.formState.errors.full_name.message}</small>}
                </label>
                <label className="form-field">
                  <span>Rôle *</span>
                  <NativeSelect
                    {...form.register("role")}
                    disabled={editing.id === data.profileId || data.linkedResponsableProfileIds.includes(editing.id)}
                  >
                    <NativeSelectOption value="responsable">Responsable</NativeSelectOption>
                    <NativeSelectOption value="admin">Administrateur</NativeSelectOption>
                  </NativeSelect>
                </label>
                <label className="form-field settings-active-field">
                  <span>Accès</span>
                  <span className="settings-checkbox">
                    <Controller
                      control={form.control}
                      name="active"
                      render={({ field }) => (
                        <Checkbox
                          checked={field.value}
                          onCheckedChange={field.onChange}
                          disabled={editing.id === data.profileId}
                        />
                      )}
                    />
                    Compte actif
                  </span>
                </label>
              </div>
              {editing.id === data.profileId && <p className="settings-note">Vous pouvez modifier votre nom, mais pas votre propre rôle ni votre accès.</p>}
              {data.linkedResponsableProfileIds.includes(editing.id) && <p className="settings-note">Ce compte est lié à une fiche Responsable; son rôle reste Responsable tant que le lien est actif.</p>}
              {actionError && <Alert variant="destructive"><AlertDescription>{actionError}</AlertDescription></Alert>}
              <div className="dialog-actions">
                <Button variant="outline" type="button" onClick={() => setModalOpen(false)}>Annuler</Button>
                <Button type="submit" disabled={saving}>{saving ? "Enregistrement…" : "Enregistrer"}</Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      )}
    </AppShell>
  );
}
