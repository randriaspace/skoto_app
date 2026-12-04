"use client";

import {
  CircleDollarSign,
  Pencil,
  Trash2,
  WalletCards,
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
import { createClient } from "@/lib/supabase/client";
import type { Database } from "@/lib/supabase/database.types";

type Role = Database["public"]["Enums"]["app_role"];
type EntryKind = Database["public"]["Enums"]["entry_kind"];
type EntryCategory = Database["public"]["Enums"]["entry_category"];
type FinanceEntry = Pick<
  Database["public"]["Tables"]["finance_entries"]["Row"],
  | "id"
  | "responsable_id"
  | "member_id"
  | "entry_date"
  | "label"
  | "category"
  | "kind"
  | "amount"
  | "created_at"
>;
type FinanceMember = Pick<
  Database["public"]["Tables"]["members"]["Row"],
  "id" | "full_name" | "responsable_id" | "archived_at"
>;
type ResponsableProfile = Pick<
  Database["public"]["Tables"]["profiles"]["Row"],
  "id" | "full_name" | "active"
>;
type FinancePageData = {
  profileId: string;
  fullName: string;
  role: Role;
  entries: FinanceEntry[];
  members: FinanceMember[];
  responsables: ResponsableProfile[];
  totalCredit: number;
  totalDebit: number;
  balance: number;
  totalCount: number;
};
type EntryKindFilter = "all" | EntryKind;
type EntryCategoryFilter = "all" | EntryCategory;

const pageSize = 25;

const categoryLabels: Record<EntryCategory, string> = {
  cotisation: "Cotisation",
  assurance: "Assurance",
  participation: "Participation",
  autre: "Autre",
};

const financeSchema = z.object({
  label: z.string().trim().min(2, "Saisissez un libellé d’au moins deux caractères."),
  kind: z.enum(["credit", "debit"]),
  category: z.enum(["cotisation", "assurance", "participation", "autre"]),
  amount: z.number().positive("Le montant doit être supérieur à zéro."),
  entry_date: z.string().min(1, "La date est obligatoire."),
  responsable_id: z.string().uuid("Sélectionnez un responsable."),
  member_id: z.string(),
});

type FinanceFormValues = z.infer<typeof financeSchema>;

const emptyForm: FinanceFormValues = {
  label: "",
  kind: "credit",
  category: "cotisation",
  amount: 0,
  entry_date: "",
  responsable_id: "",
  member_id: "",
};

function formatAmount(amount: number) {
  return `${new Intl.NumberFormat("fr-FR", {
    maximumFractionDigits: 2,
  }).format(amount)} Ar`;
}

function formatDate(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  return new Intl.DateTimeFormat("fr-FR").format(new Date(year, month - 1, day));
}

function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Une erreur inattendue s’est produite.";
}

async function loadFinancePage(filters: {
  page: number;
  kind: EntryKindFilter;
  category: EntryCategoryFilter;
  responsableId: string;
  search: string;
  dateFrom: string;
  dateTo: string;
}): Promise<FinancePageData | null> {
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

  let entriesQuery = supabase
    .from("finance_entries")
    .select("id, responsable_id, member_id, entry_date, label, category, kind, amount, created_at", {
      count: "exact",
    })
    .order("entry_date", { ascending: false })
    .order("created_at", { ascending: false })
    .range(filters.page * pageSize, (filters.page + 1) * pageSize - 1);

  if (filters.kind !== "all") entriesQuery = entriesQuery.eq("kind", filters.kind);
  if (filters.category !== "all") entriesQuery = entriesQuery.eq("category", filters.category);
  if (filters.responsableId !== "all") {
    entriesQuery = entriesQuery.eq("responsable_id", filters.responsableId);
  }
  if (filters.search.trim()) {
    entriesQuery = entriesQuery.ilike("label", `%${filters.search.trim()}%`);
  }
  if (filters.dateFrom) entriesQuery = entriesQuery.gte("entry_date", filters.dateFrom);
  if (filters.dateTo) entriesQuery = entriesQuery.lte("entry_date", filters.dateTo);

  const [entriesResult, membersResult, summaryResult] = await Promise.all([
    entriesQuery,
    supabase
      .from("members")
      .select("id, full_name, responsable_id, archived_at")
      .eq("member_kind", "member")
      .order("full_name"),
    supabase.rpc("get_finance_summary", {}),
  ]);
  if (entriesResult.error) throw entriesResult.error;
  if (membersResult.error) throw membersResult.error;
  if (summaryResult.error) throw summaryResult.error;
  if (!entriesResult.data || !membersResult.data || !summaryResult.data) {
    throw new Error("Supabase returned incomplete finance data.");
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

  const summary = summaryResult.data[0];
  return {
    profileId: authData.user.id,
    fullName: profile.full_name,
    role: profile.role,
    entries: entriesResult.data,
    members: membersResult.data,
    responsables,
    totalCredit: Number(summary?.total_credit ?? 0),
    totalDebit: Number(summary?.total_debit ?? 0),
    balance: Number(summary?.balance ?? 0),
    totalCount: entriesResult.count ?? entriesResult.data.length,
  };
}

export default function FinancesPage() {
  const router = useRouter();
  const supabase = createClient();
  const [data, setData] = useState<FinancePageData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");
  const [page, setPage] = useState(0);
  const [kindFilter, setKindFilter] = useState<EntryKindFilter>("all");
  const [categoryFilter, setCategoryFilter] = useState<EntryCategoryFilter>("all");
  const [responsableFilter, setResponsableFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [editing, setEditing] = useState<FinanceEntry | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const form = useForm<FinanceFormValues>({
    resolver: zodResolver(financeSchema),
    defaultValues: emptyForm,
  });
  const selectedResponsable = useWatch({
    control: form.control,
    name: "responsable_id",
  });
  const selectedMemberId = useWatch({
    control: form.control,
    name: "member_id",
  });

  useEffect(() => {
    let active = true;
    loadFinancePage({
      page,
      kind: kindFilter,
      category: categoryFilter,
      responsableId: responsableFilter,
      search,
      dateFrom,
      dateTo,
    })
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
  }, [
    page,
    kindFilter,
    categoryFilter,
    responsableFilter,
    search,
    dateFrom,
    dateTo,
    reloadKey,
    router,
  ]);

  const memberById = useMemo(
    () => new Map((data?.members ?? []).map((member) => [member.id, member])),
    [data?.members],
  );
  const responsableById = useMemo(
    () => new Map((data?.responsables ?? []).map((responsable) => [responsable.id, responsable])),
    [data?.responsables],
  );
  const pageCount = Math.max(1, Math.ceil((data?.totalCount ?? 0) / pageSize));
  const selectableMembers = (data?.members ?? []).filter((member) =>
    member.responsable_id === selectedResponsable
    && (!member.archived_at || member.id === selectedMemberId),
  );

  const openCreateForm = () => {
    if (!data) return;
    const firstResponsable = data.role === "responsable"
      ? data.profileId
      : data.responsables.find((responsable) => responsable.active)?.id ?? "";
    setEditing(null);
    setNotice("");
    setActionError("");
    form.reset({
      ...emptyForm,
      responsable_id: firstResponsable,
      entry_date: new Date(Date.now() - new Date().getTimezoneOffset() * 60_000)
        .toISOString()
        .slice(0, 10),
    });
    setModalOpen(true);
  };

  const openEditForm = (entry: FinanceEntry) => {
    setEditing(entry);
    setNotice("");
    setActionError("");
    form.reset({
      label: entry.label,
      kind: entry.kind,
      category: entry.category,
      amount: Number(entry.amount),
      entry_date: entry.entry_date,
      responsable_id: entry.responsable_id,
      member_id: entry.member_id ?? "",
    });
    setModalOpen(true);
  };

  const saveEntry = async (values: FinanceFormValues) => {
    if (!data) return;
    setSaving(true);
    setActionError("");
    const payload = {
      label: values.label,
      kind: values.kind,
      category: values.category,
      amount: values.amount,
      entry_date: values.entry_date,
      responsable_id: data.role === "responsable" ? data.profileId : values.responsable_id,
      member_id: values.member_id || null,
    };

    try {
      const result = editing
        ? await supabase
          .from("finance_entries")
          .update(payload)
          .eq("id", editing.id)
          .select("id")
          .maybeSingle()
        : await supabase.from("finance_entries").insert(payload).select("id").single();
      if (result.error) throw result.error;
      if (!result.data) throw new Error("L’écriture n’existe plus ou n’est plus accessible.");
      setModalOpen(false);
      setNotice(editing ? "L’écriture a été mise à jour." : "L’écriture a été ajoutée.");
      setPage(0);
      setLoading(true);
      setReloadKey((key) => key + 1);
    } catch (error) {
      setActionError(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const deleteEntry = async (entry: FinanceEntry) => {
    setActionError("");
    const { data: deleted, error } = await supabase
      .from("finance_entries")
      .delete()
      .eq("id", entry.id)
      .select("id")
      .maybeSingle();
    if (error) {
      setActionError(getErrorMessage(error));
      return;
    }
    if (!deleted) {
      setActionError("L’écriture n’existe plus ou n’est plus accessible.");
      return;
    }
    setNotice("L’écriture a été supprimée.");
    setLoading(true);
    const lastPage = Math.max(
      0,
      Math.ceil(Math.max(0, (data?.totalCount ?? 1) - 1) / pageSize) - 1,
    );
    setPage((current) => Math.min(
      current,
      lastPage,
    ));
    setReloadKey((key) => key + 1);
  };

  const changeFilter = <T,>(setFilter: (value: T) => void, value: T) => {
    setPage(0);
    setFilter(value);
  };

  const roleLabel = data?.role === "admin" ? "Président · Admin" : "Responsable";

  return (
    <AppShell fullName={data?.fullName ?? "Chargement…"} role={roleLabel}>
      <div className="space-y-6">
          <div className="page-heading">
            <div>
              <p className="eyebrow">Gestion financière</p>
              <h1>Finances</h1>
              <p className="subtitle">Suivez les cotisations, recettes et dépenses du groupe.</p>
            </div>
            <Button onClick={openCreateForm} disabled={!data || (data.role === "admin" && data.responsables.filter((responsable) => responsable.active).length === 0)}>
              <CircleDollarSign size={18} /> Nouvelle écriture
            </Button>
          </div>

          {notice && <Alert role="status"><AlertDescription>{notice}</AlertDescription></Alert>}
          {actionError && <Alert variant="destructive"><AlertDescription>{actionError}</AlertDescription></Alert>}

          {loading && <Card><CardContent className="py-6 text-sm text-muted-foreground" role="status">Chargement des finances…</CardContent></Card>}
          {!loading && loadError && (
            <Alert variant="destructive">
              <AlertTitle>Impossible de charger les finances</AlertTitle>
              <AlertDescription className="flex flex-col items-start gap-3">
                <span>{loadError}</span>
                <Button variant="outline" onClick={() => { setLoading(true); setReloadKey((key) => key + 1); }}>Réessayer</Button>
              </AlertDescription>
            </Alert>
          )}
          {!loading && !loadError && data && (
            <>
              {data.role === "admin" && data.responsables.filter((responsable) => responsable.active).length === 0 && (
                <Alert><AlertDescription>Ajoutez un compte responsable actif avant de saisir une écriture financière.</AlertDescription></Alert>
              )}

              <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-label="Synthèse financière">
                <Card><CardContent className="space-y-2 p-5"><p className="text-sm text-muted-foreground">Total des crédits</p><p className="text-xl font-semibold">{formatAmount(data.totalCredit)}</p><p className="text-xs text-muted-foreground">Selon votre accès</p></CardContent></Card>
                <Card><CardContent className="space-y-2 p-5"><p className="text-sm text-muted-foreground">Total des débits</p><p className="text-xl font-semibold">{formatAmount(data.totalDebit)}</p><p className="text-xs text-muted-foreground">Selon votre accès</p></CardContent></Card>
                <Card><CardContent className="space-y-2 p-5"><p className="text-sm text-muted-foreground">{data.role === "admin" ? "Solde global" : "Mon solde"}</p><p className="text-xl font-semibold">{formatAmount(data.balance)}</p><p className="text-xs text-muted-foreground">Crédits moins débits</p></CardContent></Card>
              </section>

              <section className="finance-filters" aria-label="Filtres des écritures">
                <label className="filter-field">
                  <span>Rechercher</span>
                  <Input
                    value={search}
                    onChange={(event) => changeFilter(setSearch, event.target.value)}
                    placeholder="Libellé"
                    aria-label="Rechercher une écriture"
                  />
                </label>
                <label className="filter-field">
                  <span>Type</span>
                  <NativeSelect value={kindFilter} onChange={(event) => changeFilter(setKindFilter, event.target.value as EntryKindFilter)}>
                    <NativeSelectOption value="all">Tous les types</NativeSelectOption>
                    <NativeSelectOption value="credit">Crédits</NativeSelectOption>
                    <NativeSelectOption value="debit">Débits</NativeSelectOption>
                  </NativeSelect>
                </label>
                <label className="filter-field">
                  <span>Catégorie</span>
                  <NativeSelect value={categoryFilter} onChange={(event) => changeFilter(setCategoryFilter, event.target.value as EntryCategoryFilter)}>
                    <NativeSelectOption value="all">Toutes</NativeSelectOption>
                    {Object.entries(categoryLabels).map(([category, label]) => <NativeSelectOption value={category} key={category}>{label}</NativeSelectOption>)}
                  </NativeSelect>
                </label>
                {data.role === "admin" && (
                  <label className="filter-field">
                    <span>Responsable</span>
                    <NativeSelect value={responsableFilter} onChange={(event) => changeFilter(setResponsableFilter, event.target.value)}>
                      <NativeSelectOption value="all">Tous</NativeSelectOption>
                      {data.responsables.map((responsable) => <NativeSelectOption value={responsable.id} key={responsable.id}>{responsable.full_name}</NativeSelectOption>)}
                    </NativeSelect>
                  </label>
                )}
                <label className="filter-field">
                  <span>Du</span>
                  <DatePicker
                    value={dateFrom}
                    onChange={(value) => changeFilter(setDateFrom, value)}
                    placeholder="Date de début"
                    clearable
                  />
                </label>
                <label className="filter-field">
                  <span>Au</span>
                  <DatePicker
                    value={dateTo}
                    onChange={(value) => changeFilter(setDateTo, value)}
                    placeholder="Date de fin"
                    clearable
                  />
                </label>
              </section>

              <Card className="finance-table-panel">
                <CardContent className="p-0">
                {data.entries.length === 0 ? (
                  <div className="empty-members">
                    <WalletCards size={28} />
                    <strong>Aucune écriture trouvée</strong>
                    <span>Modifiez les filtres ou ajoutez une écriture.</span>
                  </div>
                ) : (
                  <div className="members-table-scroll">
                    <Table className="members-table finance-table">
                      <TableHeader>
                        <TableRow>
                          <TableHead>Date</TableHead>
                          <TableHead>Libellé</TableHead>
                          <TableHead>Catégorie</TableHead>
                          <TableHead>Membre</TableHead>
                          {data.role === "admin" && <TableHead>Responsable</TableHead>}
                          <TableHead>Type</TableHead>
                          <TableHead>Montant</TableHead>
                          <TableHead><span className="visually-hidden">Actions</span></TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {data.entries.map((entry) => {
                          const member = entry.member_id ? memberById.get(entry.member_id) : null;
                          const responsable = responsableById.get(entry.responsable_id);
                          return (
                            <TableRow key={entry.id}>
                              <TableCell>{formatDate(entry.entry_date)}</TableCell>
                              <TableCell><strong>{entry.label}</strong></TableCell>
                              <TableCell>{categoryLabels[entry.category]}</TableCell>
                              <TableCell>{member?.full_name ?? "—"}</TableCell>
                              {data.role === "admin" && <TableCell>{responsable?.full_name ?? "Compte indisponible"}</TableCell>}
                              <TableCell>
                                <Badge variant={entry.kind === "credit" ? "secondary" : "outline"}>
                                  {entry.kind === "credit" ? "Crédit" : "Débit"}
                                </Badge>
                              </TableCell>
                              <TableCell className={`finance-amount ${entry.kind}`}>{entry.kind === "debit" ? "−" : "+"}{formatAmount(Number(entry.amount))}</TableCell>
                              <TableCell>
                                <div className="member-actions">
                                  <Button variant="ghost" size="icon" onClick={() => openEditForm(entry)} aria-label={`Modifier ${entry.label}`} title="Modifier"><Pencil size={17} /></Button>
                                  <ConfirmAction
                                    trigger={<Trash2 />}
                                    ariaLabel={`Supprimer ${entry.label}`}
                                    title="Supprimer cette écriture ?"
                                    description={`L’écriture « ${entry.label} » sera supprimée définitivement.`}
                                    confirmLabel="Supprimer"
                                    onConfirm={() => deleteEntry(entry)}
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
                <div className="finance-pagination">
                  <span>{data.totalCount} écriture{data.totalCount === 1 ? "" : "s"} · page {page + 1} sur {pageCount}</span>
                  <div>
                    <Button variant="outline" onClick={() => setPage((current) => Math.max(0, current - 1))} disabled={page === 0}>Précédent</Button>
                    <Button variant="outline" onClick={() => setPage((current) => Math.min(pageCount - 1, current + 1))} disabled={page >= pageCount - 1}>Suivant</Button>
                  </div>
                </div>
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
                <p className="eyebrow">{editing ? "Modifier l’écriture" : "Nouvelle écriture"}</p>
                <DialogTitle className="text-xl">{editing ? "Modifier une écriture" : "Ajouter une écriture"}</DialogTitle>
              </div>
              <DialogClose render={<Button variant="ghost" size="icon" aria-label="Fermer" />}>
                <X aria-hidden="true" />
              </DialogClose>
            </DialogHeader>

            <form className="member-form" onSubmit={form.handleSubmit(saveEntry)}>
              <div className="member-form-grid">
                <label className="form-field form-field-wide">
                  <span>Libellé *</span>
                  <Input {...form.register("label")} autoFocus />
                  {form.formState.errors.label && <small>{form.formState.errors.label.message}</small>}
                </label>
                <label className="form-field">
                  <span>Type *</span>
                  <NativeSelect {...form.register("kind")}>
                    <NativeSelectOption value="credit">Crédit · Entrée d’argent</NativeSelectOption>
                    <NativeSelectOption value="debit">Débit · Dépense</NativeSelectOption>
                  </NativeSelect>
                </label>
                <label className="form-field">
                  <span>Catégorie *</span>
                  <NativeSelect {...form.register("category")}>
                    {Object.entries(categoryLabels).map(([category, label]) => <NativeSelectOption value={category} key={category}>{label}</NativeSelectOption>)}
                  </NativeSelect>
                </label>
                <label className="form-field">
                  <span>Montant (Ar) *</span>
                  <Input type="number" min="0.01" step="0.01" {...form.register("amount", { valueAsNumber: true })} />
                  {form.formState.errors.amount && <small>{form.formState.errors.amount.message}</small>}
                </label>
                <label className="form-field">
                  <span>Date *</span>
                  <Controller
                    control={form.control}
                    name="entry_date"
                    render={({ field }) => (
                      <DatePicker
                        value={field.value}
                        onChange={field.onChange}
                        placeholder="Date de l’écriture"
                        aria-invalid={Boolean(form.formState.errors.entry_date)}
                      />
                    )}
                  />
                  {form.formState.errors.entry_date && <small>{form.formState.errors.entry_date.message}</small>}
                </label>
                {data.role === "admin" && (
                  <label className="form-field">
                    <span>Responsable *</span>
                    <NativeSelect {...form.register("responsable_id", { onChange: () => form.setValue("member_id", "") })}>
                      <NativeSelectOption value="">Choisir un responsable</NativeSelectOption>
                      {data.responsables.map((responsable) => (
                        <NativeSelectOption value={responsable.id} key={responsable.id} disabled={!responsable.active && responsable.id !== editing?.responsable_id}>
                          {responsable.full_name}{responsable.active ? "" : " · Désactivé"}
                        </NativeSelectOption>
                      ))}
                    </NativeSelect>
                    {form.formState.errors.responsable_id && <small>{form.formState.errors.responsable_id.message}</small>}
                  </label>
                )}
                <label className="form-field">
                  <span>Membre concerné</span>
                  <NativeSelect {...form.register("member_id")}>
                    <NativeSelectOption value="">Aucun membre lié</NativeSelectOption>
                    {selectableMembers.map((member) => (
                      <NativeSelectOption value={member.id} key={member.id}>
                        {member.full_name}{member.archived_at ? " · Archivé" : ""}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                </label>
              </div>
              {actionError && <Alert variant="destructive"><AlertDescription>{actionError}</AlertDescription></Alert>}
              <div className="dialog-actions">
                <Button variant="outline" type="button" onClick={() => setModalOpen(false)}>Annuler</Button>
                <Button type="submit" disabled={saving || (data.role === "admin" && data.responsables.filter((responsable) => responsable.active).length === 0)}>
                  {saving ? "Enregistrement…" : editing ? "Enregistrer" : "Ajouter l’écriture"}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      )}
    </AppShell>
  );
}
