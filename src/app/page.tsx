"use client";

import { CalendarDays, CircleDollarSign, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { createClient } from "@/lib/supabase/client";
import type { Database } from "@/lib/supabase/database.types";

type DashboardData = {
  fullName: string;
  role: Database["public"]["Enums"]["app_role"];
  activeMembers: number;
  levels: {
    id: string;
    name: string;
    section: string;
    color: string;
    count: number;
  }[];
  upcomingActivities: {
    id: string;
    title: string;
    startsOn: string;
    location: string | null;
  }[];
  activityCount: number;
  finance: {
    totalCredit: number;
    totalDebit: number;
    balance: number;
  };
};

function formatAmount(amount: number) {
  return `${new Intl.NumberFormat("fr-FR", {
    maximumFractionDigits: 2,
  }).format(amount)} Ar`;
}

function formatActivityDate(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  const localDate = new Date(year, month - 1, day);

  return {
    day: new Intl.DateTimeFormat("fr-FR", { day: "2-digit" }).format(localDate),
    month: new Intl.DateTimeFormat("fr-FR", { month: "short" })
      .format(localDate)
      .replace(".", "")
      .toLocaleUpperCase(),
  };
}

async function loadDashboard(): Promise<DashboardData | null> {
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
  if (!profile) {
    throw new Error("Votre profil n’a pas été créé. Vérifiez la migration initiale.");
  }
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

  const today = new Date().toISOString().slice(0, 10);
  const [membersResult, levelsResult, sectionsResult, activitiesResult, financeResult] =
    await Promise.all([
      supabase.from("members").select("level_id").eq("member_kind", "member").is("archived_at", null),
      supabase
        .from("levels")
        .select("id, name, color, section_id, position")
        .order("position"),
      supabase.from("sections").select("id, name"),
      supabase
        .from("activities")
        .select("id, title, starts_on, location", { count: "exact" })
        .gte("starts_on", today)
        .order("starts_on")
        .limit(5),
      supabase.rpc("get_finance_summary", {}),
    ]);

  const queryError = [
    membersResult.error,
    levelsResult.error,
    sectionsResult.error,
    activitiesResult.error,
    financeResult.error,
  ].find((error) => error !== null);
  if (queryError) throw queryError;

  const members = membersResult.data;
  const levels = levelsResult.data;
  const sections = sectionsResult.data;
  const activities = activitiesResult.data;
  const financeSummaries = financeResult.data;
  if (!members || !levels || !sections || !activities || !financeSummaries) {
    throw new Error("Supabase returned an incomplete dashboard response.");
  }

  const memberCounts = new Map<string, number>();
  for (const member of members) {
    memberCounts.set(member.level_id, (memberCounts.get(member.level_id) ?? 0) + 1);
  }

  const sectionNames = new Map(sections.map((section) => [section.id, section.name]));
  const visibleLevels = levels.filter(
    (level) => assignedLevelIds === null || assignedLevelIds.has(level.id),
  );
  const summary = financeSummaries[0];

  return {
    fullName: profile.full_name,
    role: profile.role,
    activeMembers: members.length,
    levels: visibleLevels.map((level) => ({
      id: level.id,
      name: level.name,
      section: sectionNames.get(level.section_id) ?? "",
      color: level.color,
      count: memberCounts.get(level.id) ?? 0,
    })),
    upcomingActivities: activities.map((activity) => ({
      id: activity.id,
      title: activity.title,
      startsOn: activity.starts_on,
      location: activity.location,
    })),
    activityCount: activitiesResult.count ?? activities.length,
    finance: {
      totalCredit: Number(summary?.total_credit ?? 0),
      totalDebit: Number(summary?.total_debit ?? 0),
      balance: Number(summary?.balance ?? 0),
    },
  };
}

export default function Home() {
  const router = useRouter();
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;

    loadDashboard()
      .then((data) => {
        if (!active) return;
        if (!data) {
          router.replace("/login");
          return;
        }
        setDashboard(data);
        setLoadError("");
      })
      .catch((error: unknown) => {
        if (!active) return;
        setLoadError(
          error instanceof Error ? error.message : "Impossible de charger le tableau de bord.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [reloadKey, router]);

  const maxLevelCount = Math.max(1, ...((dashboard?.levels ?? []).map((level) => level.count)));
  const roleLabel = dashboard?.role === "admin" ? "Président · Admin" : "Responsable";

  return (
    <AppShell fullName={dashboard?.fullName ?? "Chargement…"} role={roleLabel}>
      <div className="space-y-6">
        {loading && (
          <Card>
            <CardContent className="py-8 text-sm text-muted-foreground" role="status">
              Chargement de vos données…
            </CardContent>
          </Card>
        )}
        {!loading && loadError && (
          <Alert variant="destructive" role="alert">
            <AlertTitle>Impossible de charger le tableau de bord</AlertTitle>
            <AlertDescription className="flex flex-col items-start gap-3">
              <span>{loadError}</span>
              <Button
                variant="outline"
                onClick={() => {
                  setLoading(true)
                  setReloadKey((key) => key + 1)
                }}
              >
                Réessayer
              </Button>
            </AlertDescription>
          </Alert>
        )}
        {!loading && !loadError && dashboard && (
          <>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-sm font-medium text-primary">Vue d’ensemble</p>
                <h1 className="mt-1 text-3xl font-semibold tracking-tight">
                  Bonjour, {dashboard.fullName.split(/\s+/)[0]}
                </h1>
                <p className="mt-2 text-sm text-muted-foreground">
                  Voici l’activité de votre groupe aujourd’hui.
                </p>
              </div>
              <Button render={<Link href="/members?new=1" />}>
                <Users aria-hidden="true" />
                Nouveau membre
              </Button>
            </div>

            <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-label="Indicateurs principaux">
              <Card>
                <CardContent className="flex items-center gap-4 p-5">
                  <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                    <Users aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-sm text-muted-foreground">Membres actifs</p>
                    <p className="mt-1 text-2xl font-semibold">{dashboard.activeMembers}</p>
                    <p className="mt-1 text-xs text-muted-foreground">Selon votre accès</p>
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="flex items-center gap-4 p-5">
                  <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-secondary text-secondary-foreground">
                    <CircleDollarSign aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm text-muted-foreground">
                      {dashboard.role === "admin" ? "Solde global" : "Mon solde"}
                    </p>
                    <p className="mt-1 truncate text-xl font-semibold">{formatAmount(dashboard.finance.balance)}</p>
                    <p className="mt-1 text-xs text-muted-foreground">Crédits moins débits</p>
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="flex items-center gap-4 p-5">
                  <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground">
                    <CalendarDays aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-sm text-muted-foreground">Activités à venir</p>
                    <p className="mt-1 text-2xl font-semibold">{dashboard.activityCount}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {dashboard.upcomingActivities[0]
                        ? `Prochaine : ${formatActivityDate(dashboard.upcomingActivities[0].startsOn).day} ${formatActivityDate(dashboard.upcomingActivities[0].startsOn).month}`
                        : "Aucune activité planifiée"}
                    </p>
                  </div>
                </CardContent>
              </Card>
            </section>

            <section className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
              <Card>
                <CardHeader>
                  <CardTitle>Membres par niveau</CardTitle>
                  <CardDescription>Effectifs actifs</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {dashboard.levels.length === 0 && (
                    <p className="text-sm text-muted-foreground">Aucun niveau ne vous est attribué.</p>
                  )}
                  {dashboard.levels.map((level) => (
                    <div className="grid grid-cols-[12px_minmax(90px,130px)_1fr_32px] items-center gap-3" key={level.id}>
                      <span className="size-2.5 rounded-full" style={{ background: level.color }} />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{level.name}</p>
                        <p className="truncate text-xs text-muted-foreground">{level.section}</p>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-muted" aria-label={`${level.count} membres`}>
                        <span
                          className="block h-full rounded-full"
                          style={{
                            width: `${Math.max(4, (level.count / maxLevelCount) * 100)}%`,
                            background: level.color,
                          }}
                        />
                      </div>
                      <span className="text-right text-sm font-medium">{level.count}</span>
                    </div>
                  ))}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Prochaines activités</CardTitle>
                  <CardDescription>À venir</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {dashboard.upcomingActivities.length === 0 && (
                    <p className="text-sm text-muted-foreground">Aucune activité planifiée pour le moment.</p>
                  )}
                  {dashboard.upcomingActivities.map((activity) => {
                    const date = formatActivityDate(activity.startsOn)
                    return (
                      <div className="flex items-center gap-3" key={activity.id}>
                        <span className="grid size-12 shrink-0 place-items-center rounded-lg bg-muted text-sm font-semibold">
                          <span className="text-center leading-tight">{date.day}<br />{date.month}</span>
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">{activity.title}</p>
                          <p className="truncate text-xs text-muted-foreground">
                            {activity.location || "Lieu à confirmer"}
                          </p>
                        </div>
                      </div>
                    )
                  })}
                  <Button variant="outline" className="w-full" render={<Link href="/activities" />}>
                    Voir le calendrier
                  </Button>
                </CardContent>
              </Card>
            </section>

            <Card>
              <CardHeader className="flex flex-row items-start justify-between gap-4">
                <div>
                  <CardTitle>Synthèse financière</CardTitle>
                  <CardDescription>Selon les écritures visibles pour votre compte</CardDescription>
                </div>
                <Button variant="link" className="shrink-0" render={<Link href="/finances" />}>
                  Voir le registre
                </Button>
              </CardHeader>
              <CardContent className="grid gap-4 sm:grid-cols-3">
                <div><p className="text-sm text-muted-foreground">Total des crédits</p><p className="mt-2 font-semibold">{formatAmount(dashboard.finance.totalCredit)}</p></div>
                <div><p className="text-sm text-muted-foreground">Total des débits</p><p className="mt-2 font-semibold">{formatAmount(dashboard.finance.totalDebit)}</p></div>
                <div><p className="text-sm text-muted-foreground">Solde</p><p className="mt-2 font-semibold">{formatAmount(dashboard.finance.balance)}</p></div>
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </AppShell>
  );
}
