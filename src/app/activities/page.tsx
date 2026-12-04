"use client";

import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  CircleDollarSign,
  CircleX,
  MapPin,
  Pencil,
  Plus,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { AppShell } from "@/components/app-shell";
import { ConfirmAction } from "@/components/confirm-action";
import { DatePicker } from "@/components/date-picker";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { Textarea } from "@/components/ui/textarea";
import { createClient } from "@/lib/supabase/client";
import type { Database } from "@/lib/supabase/database.types";

type Role = Database["public"]["Enums"]["app_role"];
type ActivityScope = Database["public"]["Enums"]["activity_scope"];
type ActivityRow = Database["public"]["Tables"]["activities"]["Row"];
type Level = Pick<Database["public"]["Tables"]["levels"]["Row"], "id" | "name" | "section_id" | "color" | "position"> & {
  section_name: string;
};
type Member = Pick<Database["public"]["Tables"]["members"]["Row"], "id" | "full_name" | "level_id" | "responsable_id">;
type Attendance = {
  attended: boolean;
  marked_at: string | null;
};
type Activity = ActivityRow & {
  levels: Level[];
  levelIds: string[];
  roster: Member[];
  attendance: Record<string, Attendance>;
};
type ActivitiesPageData = {
  profileId: string;
  fullName: string;
  role: Role;
  levels: Level[];
  activities: Activity[];
  totalCount: number;
};
type ActivityListMode = "upcoming" | "past" | "all" | "calendar";

const pageSize = 20;

const scopeLabels: Record<ActivityScope, string> = {
  all: "Tous les niveaux",
  selected: "Niveaux sélectionnés",
  own: "Mes niveaux attribués",
};

const activitySchema = z.object({
  title: z.string().trim().min(2, "Saisissez un titre d’au moins deux caractères."),
  starts_on: z.string().min(1, "La date de début est obligatoire."),
  ends_on: z.string(),
  location: z.string(),
  description: z.string(),
  fee: z.string().refine((value) => value === "" || (Number.isFinite(Number(value)) && Number(value) > 0), {
    message: "Le montant doit être supérieur à zéro.",
  }),
  scope: z.enum(["all", "selected", "own"]),
  level_ids: z.array(z.string().uuid("Niveau invalide.")),
}).superRefine((values, context) => {
  if (values.ends_on && values.ends_on < values.starts_on) {
    context.addIssue({
      code: "custom",
      path: ["ends_on"],
      message: "La date de fin doit être égale ou postérieure à la date de début.",
    });
  }
  if (values.scope !== "all" && values.level_ids.length === 0) {
    context.addIssue({
      code: "custom",
      path: ["level_ids"],
      message: "Sélectionnez au moins un niveau.",
    });
  }
});

type ActivityFormValues = z.infer<typeof activitySchema>;

const emptyForm: ActivityFormValues = {
  title: "",
  starts_on: "",
  ends_on: "",
  location: "",
  description: "",
  fee: "",
  scope: "all",
  level_ids: [],
};

function getLocalDate() {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}

function getCurrentMonth() {
  return `${getLocalDate().slice(0, 7)}-01`;
}

function getCalendarDays(month: string) {
  const [year, monthNumber] = month.split("-").map(Number);
  const firstDay = new Date(year, monthNumber - 1, 1);
  const mondayOffset = (firstDay.getDay() + 6) % 7;
  const gridStart = new Date(year, monthNumber - 1, 1 - mondayOffset);
  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(gridStart);
    date.setDate(gridStart.getDate() + index);
    const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
      .toISOString()
      .slice(0, 10);
    return { date, value: localDate, inMonth: date.getMonth() === monthNumber - 1 };
  });
}

function formatMonth(month: string) {
  const [year, monthNumber] = month.split("-").map(Number);
  return new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric" })
    .format(new Date(year, monthNumber - 1, 1));
}

function formatDate(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  return new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(year, month - 1, day));
}

function formatDateRange(start: string, end: string | null) {
  if (!end || end === start) return formatDate(start);
  return `${formatDate(start)} – ${formatDate(end)}`;
}

function formatAmount(amount: number) {
  return `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(amount)} Ar`;
}

function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Une erreur inattendue s’est produite.";
}

async function loadActivitiesPage(filters: {
  page: number;
  mode: ActivityListMode;
  search: string;
  calendarMonth: string;
}): Promise<ActivitiesPageData | null> {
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

  let activitiesQuery = supabase
    .from("activities")
    .select("id, title, starts_on, ends_on, location, description, fee, scope, created_by, created_by_role, created_at, updated_at", {
      count: "exact",
    })
    .order("starts_on", { ascending: filters.mode === "upcoming" || filters.mode === "calendar" });
  const today = getLocalDate();
  const activityPageSize = filters.mode === "calendar" ? 100 : pageSize;
  if (filters.mode === "upcoming") activitiesQuery = activitiesQuery.gte("starts_on", today);
  if (filters.mode === "past") activitiesQuery = activitiesQuery.lt("starts_on", today);
  if (filters.mode === "calendar") {
    const activeMonth = filters.calendarMonth || getCurrentMonth();
    const [year, month] = activeMonth.split("-").map(Number);
    const monthStart = activeMonth;
    const monthEnd = new Date(year, month, 0);
    const monthEndString = new Date(monthEnd.getTime() - monthEnd.getTimezoneOffset() * 60_000)
      .toISOString()
      .slice(0, 10);
    activitiesQuery = activitiesQuery
      .lte("starts_on", monthEndString)
      .or(`ends_on.gte.${monthStart},and(ends_on.is.null,starts_on.gte.${monthStart})`);
  }
  activitiesQuery = activitiesQuery.range(
    filters.page * activityPageSize,
    (filters.page + 1) * activityPageSize - 1,
  );
  if (filters.search.trim()) {
    activitiesQuery = activitiesQuery.ilike("title", `%${filters.search.trim()}%`);
  }

  const [activitiesResult, levelsResult, sectionsResult, membersResult] = await Promise.all([
    activitiesQuery,
    supabase.from("levels").select("id, name, section_id, color, position").order("position"),
    supabase.from("sections").select("id, name"),
    supabase
      .from("members")
      .select("id, full_name, level_id, responsable_id")
      .eq("member_kind", "member")
      .is("archived_at", null)
      .order("full_name"),
  ]);
  if (activitiesResult.error) throw activitiesResult.error;
  if (levelsResult.error) throw levelsResult.error;
  if (sectionsResult.error) throw sectionsResult.error;
  if (membersResult.error) throw membersResult.error;
  if (!activitiesResult.data || !levelsResult.data || !sectionsResult.data || !membersResult.data) {
    throw new Error("Supabase a renvoyé des données d’activités incomplètes.");
  }

  const levels = levelsResult.data
    .filter((level) => assignedLevelIds === null || assignedLevelIds.has(level.id))
    .map((level) => ({
      ...level,
      section_name: sectionsResult.data.find((section) => section.id === level.section_id)?.name ?? "",
    }));
  const activityIds = activitiesResult.data.map((activity) => activity.id);

  let targetRows: Database["public"]["Tables"]["activity_levels"]["Row"][] = [];
  let attendanceRows: Pick<
    Database["public"]["Tables"]["activity_participants"]["Row"],
    "activity_id" | "member_id" | "attended" | "marked_at"
  >[] = [];
  if (activityIds.length) {
    const [targetsResult, attendanceResult] = await Promise.all([
      supabase.from("activity_levels").select("activity_id, level_id").in("activity_id", activityIds),
      supabase
        .from("activity_participants")
        .select("activity_id, member_id, attended, marked_at")
        .in("activity_id", activityIds),
    ]);
    if (targetsResult.error) throw targetsResult.error;
    if (attendanceResult.error) throw attendanceResult.error;
    if (!targetsResult.data || !attendanceResult.data) {
      throw new Error("Supabase a renvoyé des données de présence incomplètes.");
    }
    targetRows = targetsResult.data;
    attendanceRows = attendanceResult.data;
  }

  const levelsById = new Map(levels.map((level) => [level.id, level]));
  const activities = activitiesResult.data.map((activity) => {
    const levelIds = targetRows
      .filter((target) => target.activity_id === activity.id)
      .map((target) => target.level_id);
    const targetLevelIds = new Set(levelIds);
    const roster = membersResult.data.filter((member) => {
      if (assignedLevelIds && !assignedLevelIds.has(member.level_id)) return false;
      return activity.scope === "all" || targetLevelIds.has(member.level_id);
    });
    const attendance: Record<string, Attendance> = {};
    for (const row of attendanceRows) {
      if (row.activity_id === activity.id) {
        attendance[row.member_id] = { attended: row.attended, marked_at: row.marked_at };
      }
    }
    return {
      ...activity,
      levelIds,
      levels: levelIds
        .map((id) => levelsById.get(id))
        .filter((level): level is Level => level !== undefined),
      roster,
      attendance,
    };
  });

  return {
    profileId: authData.user.id,
    fullName: profile.full_name,
    role: profile.role,
    levels,
    activities,
    totalCount: activitiesResult.count ?? activitiesResult.data.length,
  };
}

export default function ActivitiesPage() {
  const router = useRouter();
  const supabase = createClient();
  const [data, setData] = useState<ActivitiesPageData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");
  const [mode, setMode] = useState<ActivityListMode>("upcoming");
  const [calendarMonth, setCalendarMonth] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [reloadKey, setReloadKey] = useState(0);
  const [selectedActivityId, setSelectedActivityId] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Activity | null>(null);
  const [saving, setSaving] = useState(false);
  const [busyAttendance, setBusyAttendance] = useState("");

  const form = useForm<ActivityFormValues>({
    resolver: zodResolver(activitySchema),
    defaultValues: emptyForm,
  });
  const selectedScope = useWatch({ control: form.control, name: "scope" });

  useEffect(() => {
    let active = true;
    loadActivitiesPage({ page, mode, search, calendarMonth })
      .then((result) => {
        if (!active) return;
        if (!result) {
          router.replace("/login");
          return;
        }
        setData(result);
        setLoadError("");
        setSelectedActivityId((current) =>
          result.activities.some((activity) => activity.id === current)
            ? current
            : result.activities[0]?.id ?? "",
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
  }, [page, mode, search, calendarMonth, reloadKey, router]);

  const selectedActivity = useMemo(
    () => data?.activities.find((activity) => activity.id === selectedActivityId) ?? null,
    [data?.activities, selectedActivityId],
  );
  const activityPageSize = mode === "calendar" ? 100 : pageSize;
  const pageCount = Math.max(1, Math.ceil((data?.totalCount ?? 0) / activityPageSize));
  const roleLabel = data?.role === "admin" ? "Président · Admin" : "Responsable";

  const reloadActivities = () => {
    setLoading(true);
    setReloadKey((key) => key + 1);
  };

  const changeMode = (nextMode: ActivityListMode) => {
    setPage(0);
    if (nextMode === "calendar" && !calendarMonth) {
      setCalendarMonth(getCurrentMonth());
    }
    setMode(nextMode);
    setLoading(true);
  };

  const changeCalendarMonth = (direction: -1 | 1) => {
    const [year, month] = calendarMonth.split("-").map(Number);
    const nextMonth = new Date(year, month - 1 + direction, 1);
    const localDate = new Date(nextMonth.getTime() - nextMonth.getTimezoneOffset() * 60_000)
      .toISOString()
      .slice(0, 10);
    setPage(0);
    setCalendarMonth(`${localDate.slice(0, 7)}-01`);
    setLoading(true);
  };

  const changeSearch = (value: string) => {
    setPage(0);
    setSearch(value);
    setLoading(true);
  };

  const openCreateForm = () => {
    if (!data) return;
    setEditing(null);
    setActionError("");
    setNotice("");
    form.reset({
      ...emptyForm,
      starts_on: getLocalDate(),
      scope: data.role === "admin" ? "all" : "own",
      level_ids: [],
    });
    setModalOpen(true);
  };

  const openEditForm = (activity: Activity) => {
    setEditing(activity);
    setActionError("");
    setNotice("");
    form.reset({
      title: activity.title,
      starts_on: activity.starts_on,
      ends_on: activity.ends_on ?? "",
      location: activity.location ?? "",
      description: activity.description ?? "",
      fee: activity.fee === null ? "" : String(activity.fee),
      scope: activity.scope,
      level_ids: activity.levelIds,
    });
    setModalOpen(true);
  };

  const saveActivity = async (values: ActivityFormValues) => {
    if (!data) return;
    setSaving(true);
    setActionError("");
    const payload = {
      p_title: values.title.trim(),
      p_starts_on: values.starts_on,
      p_ends_on: values.ends_on || null,
      p_location: values.location.trim() || null,
      p_description: values.description.trim() || null,
      p_fee: values.fee ? Number(values.fee) : null,
      p_scope: data.role === "admin" ? values.scope : "own" as const,
      p_level_ids: data.role === "admin" && values.scope === "all" ? [] : values.level_ids,
    };

    try {
      if (editing) {
        const { error } = await supabase
          .from("activities")
          .update({
            title: payload.p_title,
            starts_on: payload.p_starts_on,
            ends_on: payload.p_ends_on,
            location: payload.p_location,
            description: payload.p_description,
            fee: payload.p_fee,
          })
          .eq("id", editing.id);
        if (error) throw error;
        setNotice("L’activité a été mise à jour.");
      } else {
        const { data: createdId, error } = await supabase.rpc("create_activity_with_levels", payload);
        if (error) throw error;
        if (!createdId) throw new Error("Supabase n’a pas renvoyé l’identifiant de l’activité créée.");
        setSelectedActivityId(createdId);
        setNotice("L’activité a été créée.");
      }
      setModalOpen(false);
      reloadActivities();
    } catch (error) {
      setActionError(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const deleteActivity = async (activity: Activity) => {
    setActionError("");
    try {
      const { error } = await supabase.from("activities").delete().eq("id", activity.id);
      if (error) throw error;
      setNotice("L’activité a été supprimée.");
      reloadActivities();
    } catch (error) {
      setActionError(getErrorMessage(error));
    }
  };

  const markAttendance = async (activity: Activity, member: Member, attended: boolean) => {
    const busyKey = `${activity.id}:${member.id}`;
    setBusyAttendance(busyKey);
    setActionError("");
    try {
      const { error } = await supabase
        .from("activity_participants")
        .upsert(
          { activity_id: activity.id, member_id: member.id, attended },
          { onConflict: "activity_id,member_id" },
        );
      if (error) throw error;
      setData((current) => current && ({
        ...current,
        activities: current.activities.map((item) => item.id === activity.id
          ? {
              ...item,
              attendance: {
                ...item.attendance,
                [member.id]: { attended, marked_at: new Date().toISOString() },
              },
            }
          : item),
      }));
      setNotice(`Présence mise à jour pour ${member.full_name}.`);
    } catch (error) {
      setActionError(getErrorMessage(error));
    } finally {
      setBusyAttendance("");
    }
  };

  const canEditActivity = (activity: Activity) =>
    data?.role === "admin" || (
      activity.created_by === data?.profileId
      && activity.created_by_role === "responsable"
    );

  return (
    <AppShell fullName={data?.fullName ?? "Chargement…"} role={roleLabel}>
      <div className="space-y-6">
          <div className="page-heading">
            <div>
              <p className="eyebrow">Vie du groupe</p>
              <h1>Activités</h1>
              <p className="subtitle">Planifiez les sorties et suivez les présences de vos membres.</p>
            </div>
            <Button onClick={openCreateForm} disabled={!data || (data.role === "responsable" && data.levels.length === 0)}>
              <Plus size={18} /> Nouvelle activité
            </Button>
          </div>

          {notice && <Alert role="status"><AlertDescription>{notice}</AlertDescription></Alert>}
          {actionError && <Alert variant="destructive"><AlertDescription>{actionError}</AlertDescription></Alert>}
          {loading && <Card><CardContent className="py-6 text-sm text-muted-foreground" role="status">Chargement des activités…</CardContent></Card>}
          {!loading && loadError && (
            <Alert variant="destructive">
              <AlertTitle>Impossible de charger les activités</AlertTitle>
              <AlertDescription className="flex flex-col items-start gap-3">
                <span>{loadError}</span>
                <Button variant="outline" onClick={reloadActivities}>Réessayer</Button>
              </AlertDescription>
            </Alert>
          )}
          {!loading && !loadError && data && (
            <>
              {data.role === "responsable" && data.levels.length === 0 && (
                <Alert><AlertDescription>Aucun niveau ne vous est attribué. Vous pouvez consulter les activités ouvertes au groupe, mais contactez un administrateur pour créer une activité par niveau.</AlertDescription></Alert>
              )}
              <section className="activity-toolbar" aria-label="Filtres des activités">
                <label className="filter-field">
                  <span>Rechercher</span>
                  <Input
                    value={search}
                    onChange={(event) => changeSearch(event.target.value)}
                    placeholder="Nom d’activité"
                    aria-label="Rechercher une activité"
                  />
                </label>
                <div className="activity-view-tabs" role="group" aria-label="Période">
                  {([
                    ["upcoming", "À venir"],
                    ["past", "Passées"],
                    ["all", "Toutes"],
                    ["calendar", "Calendrier"],
                  ] as const).map(([value, label]) => (
                    <Button variant={mode === value ? "secondary" : "outline"} key={value} onClick={() => changeMode(value)} aria-pressed={mode === value}>
                      {label}
                    </Button>
                  ))}
                </div>
                <p className="members-count">{data.totalCount} activité{data.totalCount === 1 ? "" : "s"} · page {page + 1} sur {pageCount}</p>
              </section>

              <section className={`activities-layout ${mode === "calendar" ? "calendar-layout" : ""}`}>
                <Card className="activity-list-panel">
                  {mode === "calendar" ? (
                    <>
                      <div className="calendar-heading">
                        <Button variant="ghost" size="icon" onClick={() => changeCalendarMonth(-1)} aria-label="Mois précédent"><ChevronLeft size={20} /></Button>
                        <h2>{formatMonth(calendarMonth)}</h2>
                        <Button variant="ghost" size="icon" onClick={() => changeCalendarMonth(1)} aria-label="Mois suivant"><ChevronRight size={20} /></Button>
                      </div>
                      {data.activities.length === 0 ? (
                        <div className="empty-members calendar-empty">
                          <CalendarDays size={26} />
                          <strong>Aucune activité ce mois-ci</strong>
                          <span>Choisissez un autre mois ou créez une activité.</span>
                        </div>
                      ) : (
                        <div className="calendar-scroll">
                          <div className="calendar-weekdays" aria-hidden="true">
                            {["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"].map((day) => <span key={day}>{day}</span>)}
                          </div>
                          <div className="calendar-grid">
                            {getCalendarDays(calendarMonth).map((day) => {
                              const dayActivities = data.activities.filter((activity) =>
                                activity.starts_on <= day.value
                                && (activity.ends_on ?? activity.starts_on) >= day.value,
                              );
                              return (
                                <div className={`calendar-day ${day.inMonth ? "" : "outside-month"}`} key={day.value}>
                                  <span className="calendar-day-number">{day.date.getDate()}</span>
                                  <div className="calendar-day-events">
                                    {dayActivities.slice(0, 3).map((activity) => (
                                      <Button
                                        variant="ghost"
                                        className={`calendar-event ${selectedActivityId === activity.id ? "selected" : ""}`}
                                        key={activity.id}
                                        onClick={() => setSelectedActivityId(activity.id)}
                                        title={`${activity.title} · ${activity.location ?? "Lieu à confirmer"}`}
                                      >
                                        <i />
                                        <span>{activity.title}</span>
                                      </Button>
                                    ))}
                                    {dayActivities.length > 3 && <small>+{dayActivities.length - 3} autres</small>}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </>
                  ) : data.activities.length === 0 ? (
                    <div className="empty-members">
                      <CalendarDays size={28} />
                      <strong>Aucune activité trouvée</strong>
                      <span>Modifiez la période ou créez une activité.</span>
                    </div>
                  ) : (
                    <div className="activity-list">
                      {data.activities.map((activity) => {
                        const presentCount = activity.roster.filter(
                          (member) => activity.attendance[member.id]?.attended,
                        ).length;
                        const markedCount = activity.roster.filter(
                          (member) => activity.attendance[member.id] !== undefined,
                        ).length;
                        return (
                          <Button
                            variant={selectedActivityId === activity.id ? "secondary" : "ghost"}
                            className={`activity-list-item ${selectedActivityId === activity.id ? "active" : ""}`}
                            key={activity.id}
                            onClick={() => setSelectedActivityId(activity.id)}
                            aria-pressed={selectedActivityId === activity.id}
                          >
                            <span className="date-badge"><strong>{new Intl.DateTimeFormat("fr-FR", { day: "2-digit" }).format(new Date(`${activity.starts_on}T00:00:00`))}</strong><span>{new Intl.DateTimeFormat("fr-FR", { month: "short" }).format(new Date(`${activity.starts_on}T00:00:00`)).replace(".", "").toLocaleUpperCase()}</span></span>
                            <span className="activity-list-copy">
                              <strong>{activity.title}</strong>
                              <span>{formatDateRange(activity.starts_on, activity.ends_on)}</span>
                              <small>{activity.roster.length} membre{activity.roster.length === 1 ? "" : "s"} · {presentCount}/{markedCount} présent{presentCount === 1 ? "" : "s"}</small>
                            </span>
                          </Button>
                        );
                      })}
                    </div>
                  )}
                  <div className="finance-pagination">
                    <span>{data.totalCount} activité{data.totalCount === 1 ? "" : "s"}</span>
                    <div>
                      <Button variant="outline" onClick={() => { setPage((current) => Math.max(0, current - 1)); setLoading(true); }} disabled={page === 0}>Précédent</Button>
                      <Button variant="outline" onClick={() => { setPage((current) => Math.min(pageCount - 1, current + 1)); setLoading(true); }} disabled={page >= pageCount - 1}>Suivant</Button>
                    </div>
                  </div>
                </Card>

                {selectedActivity ? (
                  <Card className="activity-detail-panel">
                    <div className="activity-detail-heading">
                      <div>
                        <p className="eyebrow">{scopeLabels[selectedActivity.scope]}</p>
                        <h2>{selectedActivity.title}</h2>
                        <p className="activity-detail-date"><CalendarDays size={16} /> {formatDateRange(selectedActivity.starts_on, selectedActivity.ends_on)}</p>
                        {selectedActivity.location && <p className="activity-detail-date"><MapPin size={16} /> {selectedActivity.location}</p>}
                      </div>
                      {(canEditActivity(selectedActivity)) && (
                        <div className="member-actions">
                          <Button variant="ghost" size="icon" onClick={() => openEditForm(selectedActivity)} aria-label={`Modifier ${selectedActivity.title}`} title="Modifier"><Pencil size={17} /></Button>
                          <ConfirmAction
                            trigger={<Trash2 />}
                            ariaLabel={`Supprimer ${selectedActivity.title}`}
                            title="Supprimer cette activité ?"
                            description={`L’activité « ${selectedActivity.title} » et ses données de présence seront supprimées.`}
                            confirmLabel="Supprimer"
                            onConfirm={() => deleteActivity(selectedActivity)}
                          />
                        </div>
                      )}
                    </div>
                    {selectedActivity.description && <p className="activity-description">{selectedActivity.description}</p>}
                    <div className="activity-meta">
                      {selectedActivity.fee !== null && <span><CircleDollarSign size={15} /> {formatAmount(Number(selectedActivity.fee))}</span>}
                      <span><Users size={15} /> {selectedActivity.roster.length} participant{selectedActivity.roster.length === 1 ? "" : "s"}</span>
                      {selectedActivity.scope !== "all" && (
                        <span className="activity-target-levels">
                          {selectedActivity.levels.map((level) => `${level.section_name} · ${level.name}`).join(", ")}
                        </span>
                      )}
                    </div>
                    <div className="panel-heading attendance-heading">
                      <div><h3>Présences</h3><p>Marquez les membres présents ou absents.</p></div>
                    </div>
                    {selectedActivity.roster.length === 0 ? (
                      <p className="empty-state">Aucun membre admissible à cette activité selon vos accès.</p>
                    ) : (
                      <div className="attendance-list">
                        {selectedActivity.roster.map((member) => {
                          const attendance = selectedActivity.attendance[member.id];
                          const status = !attendance ? "À marquer" : attendance.attended ? "Présent" : "Absent";
                          const busy = busyAttendance === `${selectedActivity.id}:${member.id}`;
                          return (
                            <div className="attendance-row" key={member.id}>
                              <div className="attendance-member">
                                <strong>{member.full_name}</strong>
                                <span className={`attendance-status ${attendance ? attendance.attended ? "present" : "absent" : ""}`}>{status}</span>
                              </div>
                              <div className="attendance-actions" role="group" aria-label={`Présence de ${member.full_name}`}>
                                <Button
                                  variant="outline"
                                  className={`attendance-mark ${attendance?.attended ? "present" : ""}`}
                                  onClick={() => void markAttendance(selectedActivity, member, true)}
                                  disabled={busy || attendance?.attended === true}
                                  aria-label={`Marquer ${member.full_name} présent`}
                                  title="Présent"
                                >
                                  <CircleCheck size={19} />
                                </Button>
                                <Button
                                  variant="outline"
                                  className={`attendance-mark ${attendance && !attendance.attended ? "absent" : ""}`}
                                  onClick={() => void markAttendance(selectedActivity, member, false)}
                                  disabled={busy || (attendance !== undefined && !attendance.attended)}
                                  aria-label={`Marquer ${member.full_name} absent`}
                                  title="Absent"
                                >
                                  <CircleX size={19} />
                                </Button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </Card>
                ) : (
                  <Card className="activity-detail-empty">
                    <CardContent className="py-6 text-sm text-muted-foreground">
                      Sélectionnez une activité pour consulter les détails et les présences.
                    </CardContent>
                  </Card>
                )}
              </section>
            </>
          )}
      </div>

      {modalOpen && data && (
        <Dialog open={modalOpen} onOpenChange={setModalOpen}>
          <DialogContent showCloseButton={false} className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
            <DialogHeader className="flex-row items-start justify-between">
              <div>
                <p className="eyebrow">{editing ? "Modifier" : "Nouvelle"}</p>
                <DialogTitle className="text-xl">{editing ? "Modifier l’activité" : "Créer une activité"}</DialogTitle>
              </div>
              <DialogClose render={<Button variant="ghost" size="icon" aria-label="Fermer" />}>
                <X aria-hidden="true" />
              </DialogClose>
            </DialogHeader>
            <form className="member-form" onSubmit={form.handleSubmit(saveActivity)}>
              <div className="member-form-grid">
                <label className="form-field form-field-wide">
                  <span>Titre *</span>
                  <Input {...form.register("title")} autoFocus maxLength={120} />
                  {form.formState.errors.title && <small>{form.formState.errors.title.message}</small>}
                </label>
                <label className="form-field">
                  <span>Date de début *</span>
                  <Controller
                    control={form.control}
                    name="starts_on"
                    render={({ field }) => (
                      <DatePicker
                        value={field.value}
                        onChange={field.onChange}
                        placeholder="Date de début"
                        aria-invalid={Boolean(form.formState.errors.starts_on)}
                      />
                    )}
                  />
                  {form.formState.errors.starts_on && <small>{form.formState.errors.starts_on.message}</small>}
                </label>
                <label className="form-field">
                  <span>Date de fin</span>
                  <Controller
                    control={form.control}
                    name="ends_on"
                    render={({ field }) => (
                      <DatePicker
                        value={field.value}
                        onChange={field.onChange}
                        placeholder="Date de fin"
                        clearable
                        aria-invalid={Boolean(form.formState.errors.ends_on)}
                      />
                    )}
                  />
                  {form.formState.errors.ends_on && <small>{form.formState.errors.ends_on.message}</small>}
                </label>
                <label className="form-field">
                  <span>Lieu</span>
                  <Input {...form.register("location")} maxLength={160} />
                </label>
                <label className="form-field">
                  <span>Participation (Ar)</span>
                  <Input type="number" min="0.01" step="0.01" {...form.register("fee")} />
                  {form.formState.errors.fee && <small>{form.formState.errors.fee.message}</small>}
                </label>
                <label className="form-field form-field-wide">
                  <span>Description</span>
                  <Textarea rows={3} {...form.register("description")} maxLength={2000} />
                </label>
                {data.role === "admin" ? (
                  <label className="form-field form-field-wide">
                    <span>Public *</span>
                    <NativeSelect
                      {...form.register("scope", {
                        onChange: (event) => {
                          if (event.target.value === "all") form.setValue("level_ids", []);
                        },
                      })}
                      disabled={Boolean(editing)}
                    >
                      <NativeSelectOption value="all">Tous les niveaux</NativeSelectOption>
                      <NativeSelectOption value="selected">Niveaux sélectionnés</NativeSelectOption>
                    </NativeSelect>
                    {editing && <small>Le public ne peut pas être modifié après la création.</small>}
                  </label>
                ) : (
                  <div className="form-field form-field-wide">
                    <span>Public</span>
                    <p className="activity-scope-note">Mes niveaux attribués</p>
                  </div>
                )}
                {selectedScope !== "all" && (
                  <fieldset className="activity-level-picker form-field-wide">
                    <legend>Niveaux concernés *</legend>
                    {data.levels.length === 0 ? (
                      <p className="empty-state">Aucun niveau attribué à votre compte.</p>
                    ) : (
                      <div className="assignment-options">
                        {data.levels.map((level) => (
                          <label className="assignment-option" key={level.id}>
                            <Controller
                              control={form.control}
                              name="level_ids"
                              render={({ field }) => (
                                <Checkbox
                                  checked={field.value.includes(level.id)}
                                  onCheckedChange={(checked) => {
                                    field.onChange(
                                      checked === true
                                        ? [...field.value, level.id]
                                        : field.value.filter((id) => id !== level.id),
                                    )
                                  }}
                                  disabled={Boolean(editing)}
                                />
                              )}
                            />
                            <span className="level-dot" style={{ background: level.color }} />
                            <span>{level.section_name} · {level.name}</span>
                          </label>
                        ))}
                      </div>
                    )}
                    {form.formState.errors.level_ids && <small>{form.formState.errors.level_ids.message}</small>}
                    {editing && <small>Les niveaux concernés sont conservés comme lors de la création.</small>}
                  </fieldset>
                )}
              </div>
              {actionError && <Alert variant="destructive"><AlertDescription>{actionError}</AlertDescription></Alert>}
              <div className="dialog-actions">
                <Button variant="outline" type="button" onClick={() => setModalOpen(false)}>Annuler</Button>
                <Button type="submit" disabled={saving || (data.role === "responsable" && data.levels.length === 0)}>
                  {saving ? "Enregistrement…" : editing ? "Enregistrer" : "Créer l’activité"}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      )}
    </AppShell>
  );
}
