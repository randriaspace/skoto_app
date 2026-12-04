"use client";

import {
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { ConfirmAction } from "@/components/confirm-action";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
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
import { createClient } from "@/lib/supabase/client";
import type { Database } from "@/lib/supabase/database.types";

type Role = Database["public"]["Enums"]["app_role"];
type Section = Pick<Database["public"]["Tables"]["sections"]["Row"], "id" | "name">;
type Level = Pick<
  Database["public"]["Tables"]["levels"]["Row"],
  "id" | "section_id" | "name" | "color" | "position"
>;
type Responsable = Pick<
  Database["public"]["Tables"]["profiles"]["Row"],
  "id" | "full_name" | "active"
>;
type OrganizationData = {
  profileId: string;
  fullName: string;
  role: Role;
  sections: Section[];
  levels: Level[];
  responsables: Responsable[];
  assignments: Database["public"]["Tables"]["responsable_levels"]["Row"][];
};
type LevelForm = {
  section_id: string;
  name: string;
  color: string;
  position: string;
};

const initialLevelForm: LevelForm = {
  section_id: "",
  name: "",
  color: "#4e7553",
  position: "0",
};

function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Une erreur inattendue s’est produite.";
}

async function loadOrganization(): Promise<OrganizationData | null> {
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

  const [sectionsResult, levelsResult, assignmentsResult] = await Promise.all([
    supabase.from("sections").select("id, name").order("name"),
    supabase.from("levels").select("id, section_id, name, color, position").order("position"),
    profile.role === "admin"
      ? supabase.from("responsable_levels").select("profile_id, level_id, assigned_at")
      : supabase
          .from("responsable_levels")
          .select("profile_id, level_id, assigned_at")
          .eq("profile_id", authData.user.id),
  ]);
  if (sectionsResult.error) throw sectionsResult.error;
  if (levelsResult.error) throw levelsResult.error;
  if (assignmentsResult.error) throw assignmentsResult.error;
  if (!sectionsResult.data || !levelsResult.data || !assignmentsResult.data) {
    throw new Error("Supabase a renvoyé des données incomplètes.");
  }

  let responsables: Responsable[] = [];
  if (profile.role === "admin") {
    const { data, error } = await supabase
      .from("profiles")
      .select("id, full_name, active")
      .eq("role", "responsable")
      .eq("active", true)
      .order("full_name");
    if (error) throw error;
    if (!data) throw new Error("Supabase a renvoyé une liste de responsables incomplète.");
    responsables = data;
  }

  const assignedLevelIds = new Set(assignmentsResult.data.map((assignment) => assignment.level_id));
  const levels = profile.role === "admin"
    ? levelsResult.data
    : levelsResult.data.filter((level) => assignedLevelIds.has(level.id));
  const visibleSectionIds = new Set(levels.map((level) => level.section_id));

  return {
    profileId: authData.user.id,
    fullName: profile.full_name,
    role: profile.role,
    sections: profile.role === "admin"
      ? sectionsResult.data
      : sectionsResult.data.filter((section) => visibleSectionIds.has(section.id)),
    levels,
    responsables,
    assignments: assignmentsResult.data,
  };
}

export default function OrganizationPage() {
  const router = useRouter();
  const supabase = createClient();
  const [data, setData] = useState<OrganizationData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [sectionDialogOpen, setSectionDialogOpen] = useState(false);
  const [editingSection, setEditingSection] = useState<Section | null>(null);
  const [sectionName, setSectionName] = useState("");
  const [levelDialogOpen, setLevelDialogOpen] = useState(false);
  const [editingLevel, setEditingLevel] = useState<Level | null>(null);
  const [levelForm, setLevelForm] = useState<LevelForm>(initialLevelForm);
  const [selectedResponsableId, setSelectedResponsableId] = useState("");
  const [busyAssignment, setBusyAssignment] = useState("");
  const [saving, setSaving] = useState(false);

  const reloadOrganizationData = () => {
    setLoading(true);
    setReloadKey((key) => key + 1);
  };

  useEffect(() => {
    let active = true;
    loadOrganization()
      .then((result) => {
        if (!active) return;
        if (!result) {
          router.replace("/login");
          return;
        }
        setData(result);
        setLoadError("");
        setSelectedResponsableId((current) =>
          result.responsables.some((responsable) => responsable.id === current)
            ? current
            : result.responsables[0]?.id ?? "",
        );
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
  }, [reloadKey, router]);

  const openSectionForm = (section?: Section) => {
    setEditingSection(section ?? null);
    setSectionName(section?.name ?? "");
    setActionError("");
    setSectionDialogOpen(true);
  };

  const saveSection = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!data || data.role !== "admin") return;
    const name = sectionName.trim();
    if (name.length < 2) {
      setActionError("Le nom de la section doit contenir au moins deux caractères.");
      return;
    }

    setSaving(true);
    setActionError("");
    try {
      const result = editingSection
        ? await supabase.from("sections").update({ name }).eq("id", editingSection.id)
        : await supabase.from("sections").insert({ name });
      if (result.error) throw result.error;
      setSectionDialogOpen(false);
      setNotice(editingSection ? "La section a été mise à jour." : "La section a été créée.");
      reloadOrganizationData();
    } catch (error) {
      setActionError(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const deleteSection = async (section: Section) => {
    if (!data || data.role !== "admin") return;
    const hasLevels = data.levels.some((level) => level.section_id === section.id);
    if (hasLevels) {
      setActionError("Supprimez ou déplacez d’abord les niveaux de cette section.");
      return;
    }
    setActionError("");
    const { error } = await supabase.from("sections").delete().eq("id", section.id);
    if (error) {
      setActionError(getErrorMessage(error));
      return;
    }
    setNotice("La section a été supprimée.");
    reloadOrganizationData();
  };

  const openLevelForm = (level?: Level, sectionId?: string) => {
    setEditingLevel(level ?? null);
    setLevelForm(level
      ? {
          section_id: level.section_id,
          name: level.name,
          color: level.color,
          position: String(level.position),
        }
      : {
          ...initialLevelForm,
          section_id: sectionId ?? data?.sections[0]?.id ?? "",
        });
    setActionError("");
    setLevelDialogOpen(true);
  };

  const saveLevel = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!data || data.role !== "admin") return;
    const position = Number(levelForm.position);
    if (
      !levelForm.section_id
      || levelForm.name.trim().length < 2
      || !Number.isInteger(position)
      || position < 0
      || !/^#[0-9a-fA-F]{6}$/.test(levelForm.color)
    ) {
      setActionError("Vérifiez le nom, la section, la couleur et l’ordre du niveau.");
      return;
    }

    setSaving(true);
    setActionError("");
    const payload = {
      section_id: levelForm.section_id,
      name: levelForm.name.trim(),
      color: levelForm.color,
      position,
    };
    try {
      const result = editingLevel
        ? await supabase.from("levels").update(payload).eq("id", editingLevel.id)
        : await supabase.from("levels").insert(payload);
      if (result.error) throw result.error;
      setLevelDialogOpen(false);
      setNotice(editingLevel ? "Le niveau a été mis à jour." : "Le niveau a été créé.");
      reloadOrganizationData();
    } catch (error) {
      setActionError(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const deleteLevel = async (level: Level) => {
    if (!data || data.role !== "admin") return;
    setActionError("");
    const { error } = await supabase.from("levels").delete().eq("id", level.id);
    if (error) {
      setActionError(`Impossible de supprimer ce niveau. Réaffectez d’abord les membres ou activités qui l’utilisent. (${getErrorMessage(error)})`);
      return;
    }
    setNotice("Le niveau a été supprimé.");
    reloadOrganizationData();
  };

  const setLevelAssignment = async (levelId: string, assigned: boolean) => {
    if (!data || data.role !== "admin" || !selectedResponsableId) return;
    const key = `${selectedResponsableId}:${levelId}`;
    setBusyAssignment(key);
    setActionError("");
    try {
      const result = assigned
        ? await supabase
            .from("responsable_levels")
            .delete()
            .eq("profile_id", selectedResponsableId)
            .eq("level_id", levelId)
        : await supabase
            .from("responsable_levels")
            .upsert(
              { profile_id: selectedResponsableId, level_id: levelId },
              { onConflict: "profile_id,level_id" },
            );
      if (result.error) throw result.error;
      setNotice(assigned ? "Le niveau a été retiré du responsable." : "Le niveau a été attribué au responsable.");
      reloadOrganizationData();
    } catch (error) {
      setActionError(getErrorMessage(error));
    } finally {
      setBusyAssignment("");
    }
  };

  const roleLabel = data?.role === "admin" ? "Président · Admin" : "Responsable";
  const canManage = data?.role === "admin";
  const selectedResponsable = data?.responsables.find(
    (responsable) => responsable.id === selectedResponsableId,
  );

  return (
    <AppShell fullName={data?.fullName ?? "Chargement…"} role={roleLabel}>
      <div className="space-y-6">
          <div className="page-heading">
            <div>
              <p className="eyebrow">Organisation du groupe</p>
              <h1>Sections & niveaux</h1>
              <p className="subtitle">Organisez les sections, leurs niveaux et les responsables associés.</p>
            </div>
            {canManage && (
              <div className="organization-heading-actions">
                <Button variant="outline" onClick={() => openSectionForm()}><Plus size={16} /> Section</Button>
                <Button onClick={() => openLevelForm()} disabled={!data?.sections.length}><Plus size={18} /> Niveau</Button>
              </div>
            )}
          </div>

          {notice && <Alert role="status"><AlertDescription>{notice}</AlertDescription></Alert>}
          {actionError && <Alert variant="destructive"><AlertDescription>{actionError}</AlertDescription></Alert>}
          {loading && <Card><CardContent className="py-6 text-sm text-muted-foreground" role="status">Chargement de l’organisation…</CardContent></Card>}
          {!loading && loadError && (
            <Alert variant="destructive">
              <AlertTitle>Impossible de charger l’organisation</AlertTitle>
              <AlertDescription className="flex flex-col items-start gap-3">
                <span>{loadError}</span>
                <Button variant="outline" onClick={reloadOrganizationData}>Réessayer</Button>
              </AlertDescription>
            </Alert>
          )}
          {!loading && !loadError && data && (
            <>
              {!data.sections.length && (
                <Alert><AlertDescription>
                  {canManage ? "Créez une section pour commencer, puis ajoutez-y des niveaux." : "Aucune section ne contient un niveau qui vous est attribué."}
                </AlertDescription></Alert>
              )}

              <section className="organization-grid" aria-label="Sections et niveaux">
                {data.sections.map((section) => {
                  const sectionLevels = data.levels
                    .filter((level) => level.section_id === section.id)
                    .sort((left, right) => left.position - right.position || left.name.localeCompare(right.name));
                  return (
                    <Card className="organization-card" key={section.id}>
                      <div className="organization-card-heading">
                        <div>
                          <h2>{section.name}</h2>
                          <p>{sectionLevels.length} niveau{sectionLevels.length === 1 ? "" : "x"}</p>
                        </div>
                        {canManage && (
                          <div className="member-actions">
                            <Button variant="ghost" size="icon" onClick={() => openSectionForm(section)} aria-label={`Modifier ${section.name}`} title="Modifier la section"><Pencil size={17} /></Button>
                            <ConfirmAction
                              trigger={<Trash2 />}
                              ariaLabel={`Supprimer ${section.name}`}
                              title="Supprimer cette section ?"
                              description={`La section « ${section.name} » sera supprimée.`}
                              confirmLabel="Supprimer"
                              disabled={sectionLevels.length > 0}
                              onConfirm={() => deleteSection(section)}
                            />
                          </div>
                        )}
                      </div>
                      {sectionLevels.length ? (
                        <ul className="organization-level-list">
                          {sectionLevels.map((level) => (
                            <li className="organization-level" key={level.id}>
                              <span className="level-dot" style={{ background: level.color }} />
                              <span className="organization-level-name">{level.name}</span>
                              {canManage && (
                                <div className="member-actions">
                                  <Button variant="ghost" size="icon" onClick={() => openLevelForm(level)} aria-label={`Modifier ${level.name}`} title="Modifier le niveau"><Pencil size={16} /></Button>
                                  <ConfirmAction
                                    trigger={<Trash2 />}
                                    ariaLabel={`Supprimer ${level.name}`}
                                    title="Supprimer ce niveau ?"
                                    description={`Le niveau « ${level.name} » ne peut pas être supprimé s’il est déjà utilisé.`}
                                    confirmLabel="Supprimer"
                                    onConfirm={() => deleteLevel(level)}
                                  />
                                </div>
                              )}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="empty-state">Aucun niveau dans cette section.</p>
                      )}
                      {canManage && (
                        <Button variant="ghost" className="organization-add-level" onClick={() => openLevelForm(undefined, section.id)}>
                          <Plus size={15} /> Ajouter un niveau
                        </Button>
                      )}
                    </Card>
                  );
                })}
              </section>

              {canManage ? (
                <Card className="assignment-panel">
                  <div className="panel-heading">
                    <div><h2>Attribution des niveaux</h2><p>Choisissez les niveaux auxquels chaque responsable peut accéder.</p></div>
                  </div>
                  {!data.responsables.length ? (
                    <p className="empty-state">Aucun compte Responsable actif. Créez d’abord un utilisateur dans Supabase Studio.</p>
                  ) : (
                    <>
                      <label className="filter-field assignment-responsable">
                        <span>Responsable</span>
                        <NativeSelect value={selectedResponsableId} onChange={(event) => setSelectedResponsableId(event.target.value)}>
                          {data.responsables.map((responsable) => (
                            <NativeSelectOption key={responsable.id} value={responsable.id}>{responsable.full_name}</NativeSelectOption>
                          ))}
                        </NativeSelect>
                      </label>
                      {selectedResponsable && data.sections.map((section) => {
                        const sectionLevels = data.levels.filter((level) => level.section_id === section.id);
                        if (!sectionLevels.length) return null;
                        return (
                          <fieldset className="assignment-section" key={section.id}>
                            <legend>{section.name}</legend>
                            <div className="assignment-options">
                              {sectionLevels.map((level) => {
                                const checked = data.assignments.some(
                                  (assignment) => assignment.profile_id === selectedResponsable.id && assignment.level_id === level.id,
                                );
                                const busy = busyAssignment === `${selectedResponsable.id}:${level.id}`;
                                return (
                                  <label className="assignment-option" key={level.id}>
                                    <Checkbox
                                      checked={checked}
                                      disabled={busy}
                                      onCheckedChange={() => void setLevelAssignment(level.id, checked)}
                                    />
                                    <span className="level-dot" style={{ background: level.color }} />
                                    <span>{level.name}</span>
                                    {busy && <small>Enregistrement…</small>}
                                  </label>
                                );
                              })}
                            </div>
                          </fieldset>
                        );
                      })}
                      {!data.levels.length && <p className="empty-state">Créez des niveaux avant de les attribuer.</p>}
                    </>
                  )}
                </Card>
              ) : (
                <Alert><AlertDescription>Pour modifier les sections, niveaux ou attributions, contactez un administrateur.</AlertDescription></Alert>
              )}
            </>
          )}
      </div>

      {sectionDialogOpen && (
        <Dialog open={sectionDialogOpen} onOpenChange={setSectionDialogOpen}>
          <DialogContent showCloseButton={false} className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
            <DialogHeader className="flex-row items-start justify-between">
              <div>
                <p className="eyebrow">{editingSection ? "Modifier" : "Nouvelle"}</p>
                <DialogTitle className="text-xl">{editingSection ? "Modifier la section" : "Créer une section"}</DialogTitle>
              </div>
              <DialogClose render={<Button variant="ghost" size="icon" aria-label="Fermer" />}>
                <X aria-hidden="true" />
              </DialogClose>
            </DialogHeader>
            <form onSubmit={(event) => void saveSection(event)}>
              <label className="form-field">
                <span>Nom de la section *</span>
                <Input value={sectionName} onChange={(event) => setSectionName(event.target.value)} autoFocus maxLength={80} required />
              </label>
              {actionError && <Alert variant="destructive"><AlertDescription>{actionError}</AlertDescription></Alert>}
              <div className="dialog-actions">
                <Button variant="outline" type="button" onClick={() => setSectionDialogOpen(false)}>Annuler</Button>
                <Button type="submit" disabled={saving}>{saving ? "Enregistrement…" : "Enregistrer"}</Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      )}

      {levelDialogOpen && data && (
        <Dialog open={levelDialogOpen} onOpenChange={setLevelDialogOpen}>
          <DialogContent showCloseButton={false} className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
            <DialogHeader className="flex-row items-start justify-between">
              <div>
                <p className="eyebrow">{editingLevel ? "Modifier" : "Nouveau"}</p>
                <DialogTitle className="text-xl">{editingLevel ? "Modifier le niveau" : "Créer un niveau"}</DialogTitle>
              </div>
              <DialogClose render={<Button variant="ghost" size="icon" aria-label="Fermer" />}>
                <X aria-hidden="true" />
              </DialogClose>
            </DialogHeader>
            <form onSubmit={(event) => void saveLevel(event)}>
              <div className="member-form-grid">
                <label className="form-field form-field-wide">
                  <span>Section *</span>
                  <NativeSelect value={levelForm.section_id} onChange={(event) => setLevelForm({ ...levelForm, section_id: event.target.value })} required>
                    <NativeSelectOption value="">Choisir une section</NativeSelectOption>
                    {data.sections.map((section) => <NativeSelectOption key={section.id} value={section.id}>{section.name}</NativeSelectOption>)}
                  </NativeSelect>
                </label>
                <label className="form-field form-field-wide">
                  <span>Nom du niveau *</span>
                  <Input value={levelForm.name} onChange={(event) => setLevelForm({ ...levelForm, name: event.target.value })} maxLength={80} required />
                </label>
                <label className="form-field">
                  <span>Couleur</span>
                  <Input className="organization-color-input" type="color" value={levelForm.color} onChange={(event) => setLevelForm({ ...levelForm, color: event.target.value })} />
                </label>
                <label className="form-field">
                  <span>Ordre d’affichage</span>
                  <Input type="number" min="0" step="1" value={levelForm.position} onChange={(event) => setLevelForm({ ...levelForm, position: event.target.value })} />
                </label>
              </div>
              {actionError && <Alert variant="destructive"><AlertDescription>{actionError}</AlertDescription></Alert>}
              <div className="dialog-actions">
                <Button variant="outline" type="button" onClick={() => setLevelDialogOpen(false)}>Annuler</Button>
                <Button type="submit" disabled={saving}>{saving ? "Enregistrement…" : "Enregistrer"}</Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      )}
    </AppShell>
  );
}
