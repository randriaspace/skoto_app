import type { Database } from "./database.types";

export const MOCK_SESSION_COOKIE = "skoto-mock-session";
export const DEMO_ADMIN_ID = "00000000-0000-4000-8000-000000000001";
export const DEMO_RESPONSABLE_ID = "00000000-0000-4000-8000-000000000002";

type Tables = Database["public"]["Tables"];

export type MockStore = {
  profiles: Tables["profiles"]["Row"][];
  sections: Tables["sections"]["Row"][];
  levels: Tables["levels"]["Row"][];
  responsable_levels: Tables["responsable_levels"]["Row"][];
  members: Tables["members"]["Row"][];
  finance_entries: Tables["finance_entries"]["Row"][];
  activities: Tables["activities"]["Row"][];
  activity_levels: Tables["activity_levels"]["Row"][];
  activity_participants: Tables["activity_participants"]["Row"][];
  audit_log: Tables["audit_log"]["Row"][];
  emails: Record<string, string>;
};

export type TableName = keyof Tables;

export type MockFilter =
  | { type: "eq"; column: string; value: unknown }
  | { type: "is"; column: string; value: unknown }
  | { type: "not"; column: string; operator: string; value: unknown }
  | { type: "in"; column: string; values: unknown[] }
  | { type: "gte"; column: string; value: unknown }
  | { type: "lte"; column: string; value: unknown }
  | { type: "lt"; column: string; value: unknown }
  | { type: "ilike"; column: string; pattern: string }
  | { type: "or"; expression: string };

export type MockOrder = { column: string; ascending: boolean };

export type MockQueryPayload = {
  table: TableName;
  operation: "select" | "insert" | "update" | "upsert" | "delete";
  columns?: string;
  count?: "exact" | null;
  values?: Record<string, unknown> | Record<string, unknown>[];
  onConflict?: string;
  filters: MockFilter[];
  orders: MockOrder[];
  range?: [number, number];
  limit?: number;
  single?: "single" | "maybeSingle" | null;
  returning?: boolean;
};

function offsetDate(days: number) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}

function createInitialStore(): MockStore {
  const now = new Date().toISOString();
  const secBoys = "00000000-0000-4000-8000-000000000011";
  const secGirls = "00000000-0000-4000-8000-000000000012";

  const lvlBoysLouv = "00000000-0000-4000-8000-000000000021";
  const lvlBoysEcl = "00000000-0000-4000-8000-000000000022";
  const lvlBoysRout = "00000000-0000-4000-8000-000000000023";
  const lvlGirlsLouv = "00000000-0000-4000-8000-000000000024";
  const lvlGirlsEcl = "00000000-0000-4000-8000-000000000025";
  const lvlGirlsRout = "00000000-0000-4000-8000-000000000026";

  const act1 = "00000000-0000-4000-8000-000000000201";
  const act2 = "00000000-0000-4000-8000-000000000202";
  const act3 = "00000000-0000-4000-8000-000000000203";
  const act4 = "00000000-0000-4000-8000-000000000204";

  return {
    emails: {
      [DEMO_ADMIN_ID]: "admin@skoto.local",
      [DEMO_RESPONSABLE_ID]: "responsable@skoto.local",
    },
    profiles: [
      {
        id: DEMO_ADMIN_ID,
        full_name: "Rakoto Jean",
        role: "admin",
        active: true,
        created_at: now,
      },
      {
        id: DEMO_RESPONSABLE_ID,
        full_name: "Rabe Mamy",
        role: "responsable",
        active: true,
        created_at: now,
      },
    ],
    sections: [
      { id: secBoys, name: "Garçons", created_at: now },
      { id: secGirls, name: "Filles", created_at: now },
    ],
    levels: [
      { id: lvlBoysLouv, section_id: secBoys, name: "Louveteaux", color: "#5b8c5a", position: 1, created_at: now },
      { id: lvlBoysEcl, section_id: secBoys, name: "Éclaireurs", color: "#3976a8", position: 2, created_at: now },
      { id: lvlBoysRout, section_id: secBoys, name: "Routiers", color: "#b37b32", position: 3, created_at: now },
      { id: lvlGirlsLouv, section_id: secGirls, name: "Louveteaux", color: "#5b8c5a", position: 1, created_at: now },
      { id: lvlGirlsEcl, section_id: secGirls, name: "Éclaireurs", color: "#3976a8", position: 2, created_at: now },
      { id: lvlGirlsRout, section_id: secGirls, name: "Routiers", color: "#b37b32", position: 3, created_at: now },
    ],
    responsable_levels: [
      lvlBoysLouv,
      lvlBoysEcl,
      lvlBoysRout,
      lvlGirlsLouv,
      lvlGirlsEcl,
      lvlGirlsRout,
    ].map((level_id) => ({
      profile_id: DEMO_RESPONSABLE_ID,
      level_id,
      assigned_at: now,
    })),
    members: [
      {
        id: "00000000-0000-4000-8000-000000000100",
        full_name: "Rabe Mamy",
        birth_date: "1996-05-12",
        sex: "Garçon",
        guardian_name: null,
        guardian_phone: null,
        notes: "Responsable de groupe (donnée de démonstration).",
        level_id: lvlBoysLouv,
        member_kind: "responsable",
        email: "responsable@skoto.local",
        profile_id: DEMO_RESPONSABLE_ID,
        responsable_id: DEMO_RESPONSABLE_ID,
        entry_date: offsetDate(-1200),
        photo_url: null,
        archived_at: null,
        created_at: now,
        updated_at: now,
      },
      {
        id: "00000000-0000-4000-8000-000000000101",
        full_name: "Membre démo 01",
        birth_date: "2015-03-20",
        sex: "Garçon",
        guardian_name: "Parent fictif 01",
        guardian_phone: "034 11 222 01",
        notes: "Donnée fictive pour le développement local.",
        level_id: lvlBoysLouv,
        member_kind: "member",
        email: null,
        profile_id: null,
        responsable_id: DEMO_RESPONSABLE_ID,
        entry_date: offsetDate(-320),
        photo_url: null,
        archived_at: null,
        created_at: now,
        updated_at: now,
      },
      {
        id: "00000000-0000-4000-8000-000000000102",
        full_name: "Membre démo 02",
        birth_date: "2012-06-11",
        sex: "Garçon",
        guardian_name: "Parent fictif 02",
        guardian_phone: "034 11 222 02",
        notes: "Donnée fictive pour le développement local.",
        level_id: lvlBoysEcl,
        member_kind: "member",
        email: null,
        profile_id: null,
        responsable_id: DEMO_RESPONSABLE_ID,
        entry_date: offsetDate(-610),
        photo_url: null,
        archived_at: null,
        created_at: now,
        updated_at: now,
      },
      {
        id: "00000000-0000-4000-8000-000000000103",
        full_name: "Membre démo 03",
        birth_date: "2008-09-04",
        sex: "Garçon",
        guardian_name: "Parent fictif 03",
        guardian_phone: "034 11 222 03",
        notes: "Donnée fictive pour le développement local.",
        level_id: lvlBoysRout,
        member_kind: "member",
        email: null,
        profile_id: null,
        responsable_id: DEMO_RESPONSABLE_ID,
        entry_date: offsetDate(-940),
        photo_url: null,
        archived_at: null,
        created_at: now,
        updated_at: now,
      },
      {
        id: "00000000-0000-4000-8000-000000000104",
        full_name: "Membre démo 04",
        birth_date: "2015-01-15",
        sex: "Fille",
        guardian_name: "Parent fictif 04",
        guardian_phone: "034 11 222 04",
        notes: "Donnée fictive pour le développement local.",
        level_id: lvlGirlsLouv,
        member_kind: "member",
        email: null,
        profile_id: null,
        responsable_id: DEMO_RESPONSABLE_ID,
        entry_date: offsetDate(-280),
        photo_url: null,
        archived_at: null,
        created_at: now,
        updated_at: now,
      },
      {
        id: "00000000-0000-4000-8000-000000000105",
        full_name: "Membre démo 05",
        birth_date: "2012-11-08",
        sex: "Fille",
        guardian_name: "Parent fictif 05",
        guardian_phone: "034 11 222 05",
        notes: "Donnée fictive pour le développement local.",
        level_id: lvlGirlsEcl,
        member_kind: "member",
        email: null,
        profile_id: null,
        responsable_id: DEMO_RESPONSABLE_ID,
        entry_date: offsetDate(-570),
        photo_url: null,
        archived_at: null,
        created_at: now,
        updated_at: now,
      },
      {
        id: "00000000-0000-4000-8000-000000000106",
        full_name: "Membre démo 06",
        birth_date: "2008-04-26",
        sex: "Fille",
        guardian_name: "Parent fictif 06",
        guardian_phone: "034 11 222 06",
        notes: "Donnée fictive pour le développement local.",
        level_id: lvlGirlsRout,
        member_kind: "member",
        email: null,
        profile_id: null,
        responsable_id: DEMO_RESPONSABLE_ID,
        entry_date: offsetDate(-880),
        photo_url: null,
        archived_at: null,
        created_at: now,
        updated_at: now,
      },
    ],
    activities: [
      {
        id: act1,
        title: "Sortie nature (démo)",
        starts_on: offsetDate(7),
        ends_on: offsetDate(7),
        location: "Parc local",
        description: "Activité fictive pour tester le calendrier et les présences.",
        fee: 5000,
        scope: "all",
        created_by: DEMO_ADMIN_ID,
        created_by_role: "admin",
        created_at: now,
        updated_at: now,
      },
      {
        id: act2,
        title: "Camp des Éclaireurs (démo)",
        starts_on: offsetDate(21),
        ends_on: offsetDate(23),
        location: "Terrain de camp",
        description: "Activité fictive ciblée sur les niveaux Éclaireurs.",
        fee: 15000,
        scope: "selected",
        created_by: DEMO_ADMIN_ID,
        created_by_role: "admin",
        created_at: now,
        updated_at: now,
      },
      {
        id: act3,
        title: "Journée de cohésion passée (démo)",
        starts_on: offsetDate(-14),
        ends_on: offsetDate(-14),
        location: "Local du groupe",
        description: "Activité fictive passée pour tester les filtres par période.",
        fee: null,
        scope: "all",
        created_by: DEMO_ADMIN_ID,
        created_by_role: "admin",
        created_at: now,
        updated_at: now,
      },
      {
        id: act4,
        title: "Préparation des Louveteaux (démo)",
        starts_on: offsetDate(3),
        ends_on: offsetDate(3),
        location: "Local du groupe",
        description: "Activité fictive créée par un responsable pour vérifier les accès par niveau.",
        fee: null,
        scope: "own",
        created_by: DEMO_RESPONSABLE_ID,
        created_by_role: "responsable",
        created_at: now,
        updated_at: now,
      },
    ],
    activity_levels: [
      { activity_id: act2, level_id: lvlBoysEcl },
      { activity_id: act2, level_id: lvlGirlsEcl },
      { activity_id: act4, level_id: lvlBoysLouv },
    ],
    activity_participants: [
      { activity_id: act1, member_id: "00000000-0000-4000-8000-000000000101", attended: true, marked_by: DEMO_ADMIN_ID, marked_at: now },
      { activity_id: act1, member_id: "00000000-0000-4000-8000-000000000102", attended: true, marked_by: DEMO_ADMIN_ID, marked_at: now },
      { activity_id: act1, member_id: "00000000-0000-4000-8000-000000000103", attended: false, marked_by: DEMO_ADMIN_ID, marked_at: now },
      { activity_id: act1, member_id: "00000000-0000-4000-8000-000000000104", attended: true, marked_by: DEMO_ADMIN_ID, marked_at: now },
      { activity_id: act1, member_id: "00000000-0000-4000-8000-000000000105", attended: false, marked_by: DEMO_ADMIN_ID, marked_at: now },
      { activity_id: act1, member_id: "00000000-0000-4000-8000-000000000106", attended: true, marked_by: DEMO_ADMIN_ID, marked_at: now },
      { activity_id: act2, member_id: "00000000-0000-4000-8000-000000000102", attended: true, marked_by: DEMO_ADMIN_ID, marked_at: now },
      { activity_id: act2, member_id: "00000000-0000-4000-8000-000000000105", attended: false, marked_by: DEMO_ADMIN_ID, marked_at: now },
      { activity_id: act3, member_id: "00000000-0000-4000-8000-000000000101", attended: true, marked_by: DEMO_ADMIN_ID, marked_at: now },
      { activity_id: act3, member_id: "00000000-0000-4000-8000-000000000104", attended: true, marked_by: DEMO_ADMIN_ID, marked_at: now },
      { activity_id: act4, member_id: "00000000-0000-4000-8000-000000000101", attended: true, marked_by: DEMO_RESPONSABLE_ID, marked_at: now },
    ],
    finance_entries: [
      {
        id: "00000000-0000-4000-8000-000000000301",
        responsable_id: DEMO_RESPONSABLE_ID,
        member_id: null,
        entry_date: offsetDate(-14),
        label: "Cotisation de démonstration",
        category: "cotisation",
        kind: "credit",
        amount: 20000,
        created_by: DEMO_RESPONSABLE_ID,
        created_at: now,
        updated_at: now,
      },
      {
        id: "00000000-0000-4000-8000-000000000302",
        responsable_id: DEMO_RESPONSABLE_ID,
        member_id: null,
        entry_date: offsetDate(-10),
        label: "Achat de matériel (démo)",
        category: "autre",
        kind: "debit",
        amount: 7500,
        created_by: DEMO_RESPONSABLE_ID,
        created_at: now,
        updated_at: now,
      },
      {
        id: "00000000-0000-4000-8000-000000000303",
        responsable_id: DEMO_RESPONSABLE_ID,
        member_id: null,
        entry_date: offsetDate(-5),
        label: "Participation à la sortie (démo)",
        category: "participation",
        kind: "credit",
        amount: 12000,
        created_by: DEMO_RESPONSABLE_ID,
        created_at: now,
        updated_at: now,
      },
      {
        id: "00000000-0000-4000-8000-000000000304",
        responsable_id: DEMO_RESPONSABLE_ID,
        member_id: null,
        entry_date: offsetDate(-2),
        label: "Transport du groupe (démo)",
        category: "participation",
        kind: "debit",
        amount: 4000,
        created_by: DEMO_RESPONSABLE_ID,
        created_at: now,
        updated_at: now,
      },
    ],
    audit_log: [
      {
        id: "00000000-0000-4000-8000-000000000401",
        actor_id: DEMO_ADMIN_ID,
        table_name: "activities",
        record_id: act1,
        operation: "INSERT",
        changed_fields: ["title", "starts_on", "scope"],
        created_at: now,
      },
      {
        id: "00000000-0000-4000-8000-000000000402",
        actor_id: DEMO_RESPONSABLE_ID,
        table_name: "finance_entries",
        record_id: "00000000-0000-4000-8000-000000000301",
        operation: "INSERT",
        changed_fields: ["label", "amount", "kind"],
        created_at: now,
      },
    ],
  };
}

const globalForMock = globalThis as typeof globalThis & {
  __skotoMockStore?: MockStore;
};

export function getMockStore(): MockStore {
  if (!globalForMock.__skotoMockStore) {
    globalForMock.__skotoMockStore = createInitialStore();
  }
  return globalForMock.__skotoMockStore;
}

export function resolveMockUserId(cookieValue: string | undefined): string | null {
  if (cookieValue === "signed_out") return null;
  const store = getMockStore();
  if (cookieValue && store.profiles.some((p) => p.id === cookieValue)) {
    return cookieValue;
  }
  return DEMO_ADMIN_ID;
}

export function getMockAuthUser(userId: string | null) {
  if (!userId) return null;
  const store = getMockStore();
  const profile = store.profiles.find((p) => p.id === userId);
  if (!profile) return null;
  return {
    id: profile.id,
    email: store.emails[profile.id] ?? `${profile.role}@skoto.local`,
    user_metadata: { full_name: profile.full_name },
  };
}

function splitTopLevel(expr: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = "";
  for (const ch of expr) {
    if (ch === "(") depth++;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    if (ch === "," && depth === 0) {
      if (current.trim()) parts.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

function evaluateOrClause(row: Record<string, unknown>, clause: string): boolean {
  const trimmed = clause.trim();
  if (trimmed.startsWith("and(") && trimmed.endsWith(")")) {
    const inner = trimmed.slice(4, -1);
    return splitTopLevel(inner).every((sub) => evaluateOrClause(row, sub));
  }
  if (trimmed.startsWith("or(") && trimmed.endsWith(")")) {
    const inner = trimmed.slice(3, -1);
    return splitTopLevel(inner).some((sub) => evaluateOrClause(row, sub));
  }
  const firstDot = trimmed.indexOf(".");
  if (firstDot === -1) return true;
  const col = trimmed.slice(0, firstDot);
  const rest = trimmed.slice(firstDot + 1);
  const secondDot = rest.indexOf(".");
  if (secondDot === -1) return true;
  const op = rest.slice(0, secondDot);
  const rawVal = rest.slice(secondDot + 1);
  const cell = row[col];

  if (op === "is") {
    if (rawVal === "null") return cell === null || cell === undefined;
    if (rawVal === "true") return cell === true;
    if (rawVal === "false") return cell === false;
  }
  if (cell === null || cell === undefined) return false;
  const cellStr = String(cell);
  switch (op) {
    case "eq":
      return cellStr === rawVal;
    case "gte":
      return cellStr >= rawVal;
    case "lte":
      return cellStr <= rawVal;
    case "gt":
      return cellStr > rawVal;
    case "lt":
      return cellStr < rawVal;
    default:
      return true;
  }
}

function matchesFilter(row: Record<string, unknown>, filter: MockFilter): boolean {
  switch (filter.type) {
    case "eq":
      return row[filter.column] === filter.value;
    case "is":
      return filter.value === null
        ? row[filter.column] === null || row[filter.column] === undefined
        : row[filter.column] === filter.value;
    case "not":
      if (filter.operator === "is" && filter.value === null) {
        return row[filter.column] !== null && row[filter.column] !== undefined;
      }
      return row[filter.column] !== filter.value;
    case "in":
      return filter.values.includes(row[filter.column]);
    case "gte":
      return row[filter.column] !== null &&
        row[filter.column] !== undefined &&
        String(row[filter.column]) >= String(filter.value);
    case "lte":
      return row[filter.column] !== null &&
        row[filter.column] !== undefined &&
        String(row[filter.column]) <= String(filter.value);
    case "lt":
      return row[filter.column] !== null &&
        row[filter.column] !== undefined &&
        String(row[filter.column]) < String(filter.value);
    case "ilike": {
      const val = row[filter.column];
      if (val === null || val === undefined) return false;
      const needle = filter.pattern.replace(/^%+|%+$/g, "").toLocaleLowerCase("fr-FR");
      return String(val).toLocaleLowerCase("fr-FR").includes(needle);
    }
    case "or":
      return splitTopLevel(filter.expression).some((clause) => evaluateOrClause(row, clause));
  }
}

function getVisibleRows(
  store: MockStore,
  table: TableName,
  actorId: string | null,
): Record<string, unknown>[] {
  const actor = actorId ? store.profiles.find((p) => p.id === actorId) : null;
  const rows = store[table] as unknown as Record<string, unknown>[];
  if (!actor || !actor.active) return [];
  if (actor.role === "admin") return rows;

  if (table === "members") {
    return rows.filter((r) => r.member_kind === "member" && r.responsable_id === actor.id);
  }
  if (table === "finance_entries") {
    return rows.filter((r) => r.responsable_id === actor.id);
  }
  if (table === "activities") {
    const assigned = new Set(
      store.responsable_levels
        .filter((rl) => rl.profile_id === actor.id)
        .map((rl) => rl.level_id),
    );
    return rows.filter((r) => {
      if (r.scope === "all" || r.created_by === actor.id) return true;
      return store.activity_levels.some(
        (al) => al.activity_id === r.id && assigned.has(al.level_id),
      );
    });
  }
  return rows;
}

function addAuditLog(
  store: MockStore,
  actorId: string | null,
  table: TableName,
  recordId: string,
  operation: "INSERT" | "UPDATE" | "DELETE",
  changedFields: string[],
) {
  if (table === "audit_log") return;
  store.audit_log.unshift({
    id: crypto.randomUUID(),
    actor_id: actorId,
    table_name: table,
    record_id: recordId,
    operation,
    changed_fields: changedFields,
    created_at: new Date().toISOString(),
  });
}

function recordIdFor(table: TableName, row: Record<string, unknown>): string {
  if (typeof row.id === "string") return row.id;
  if (table === "responsable_levels") return `${row.profile_id}:${row.level_id}`;
  if (table === "activity_levels") return `${row.activity_id}:${row.level_id}`;
  if (table === "activity_participants") return `${row.activity_id}:${row.member_id}`;
  return "";
}

export function executeMockQuery(payload: MockQueryPayload, actorId: string | null) {
  const store = getMockStore();
  const actor = actorId ? store.profiles.find((p) => p.id === actorId) : null;
  if (!actorId || !actor) {
    return { data: null, error: { message: "Non authentifié." }, count: null };
  }

  const now = new Date().toISOString();
  const tableRows = store[payload.table] as unknown as Record<string, unknown>[];

  if (payload.operation === "select") {
    const visible = getVisibleRows(store, payload.table, actorId);
    const filtered = visible.filter((row) =>
      payload.filters.every((filter) => matchesFilter(row, filter)),
    );
    const sorted = [...filtered];
    if (payload.orders.length > 0) {
      sorted.sort((a, b) => {
        for (const order of payload.orders) {
          const av = a[order.column];
          const bv = b[order.column];
          if (av === bv) continue;
          if (av === null || av === undefined) return 1;
          if (bv === null || bv === undefined) return -1;
          const cmp = av < bv ? -1 : 1;
          return order.ascending ? cmp : -cmp;
        }
        return 0;
      });
    }

    const totalCount = sorted.length;
    let sliced = sorted;
    if (payload.range) {
      sliced = sliced.slice(payload.range[0], payload.range[1] + 1);
    }
    if (payload.limit !== undefined) {
      sliced = sliced.slice(0, payload.limit);
    }

    if (payload.single === "single") {
      if (sliced.length !== 1) {
        return { data: null, error: { message: "Enregistrement introuvable." }, count: null };
      }
      return { data: sliced[0], error: null, count: payload.count === "exact" ? totalCount : null };
    }
    if (payload.single === "maybeSingle") {
      return { data: sliced[0] ?? null, error: null, count: payload.count === "exact" ? totalCount : null };
    }
    return { data: sliced, error: null, count: payload.count === "exact" ? totalCount : null };
  }

  if (payload.operation === "insert") {
    const items = Array.isArray(payload.values) ? payload.values : [payload.values ?? {}];
    const inserted: Record<string, unknown>[] = [];
    for (const item of items) {
      const row: Record<string, unknown> = { ...item };
      if (!row.id && payload.table !== "responsable_levels" && payload.table !== "activity_levels" && payload.table !== "activity_participants") {
        row.id = crypto.randomUUID();
      }
      if ("created_at" in (tableRows[0] ?? {}) && !row.created_at) row.created_at = now;
      if ("updated_at" in (tableRows[0] ?? {}) && !row.updated_at) row.updated_at = now;
      if (payload.table === "finance_entries" && !row.created_by) row.created_by = actorId;
      if (payload.table === "responsable_levels" && !row.assigned_at) row.assigned_at = now;
      if (payload.table === "sections") {
        const duplicate = store.sections.some(
          (s) => s.name.toLocaleLowerCase("fr-FR") === String(row.name ?? "").toLocaleLowerCase("fr-FR"),
        );
        if (duplicate) {
          return { data: null, error: { message: "Une section avec ce nom existe déjà." }, count: null };
        }
        row.created_at = now;
      }
      if (payload.table === "levels") {
        row.created_at = now;
      }
      if (payload.table === "members") {
        row.created_at = now;
        row.updated_at = now;
        row.photo_url = row.photo_url ?? null;
        row.archived_at = row.archived_at ?? null;
      }
      tableRows.push(row);
      inserted.push(row);
      addAuditLog(store, actorId, payload.table, recordIdFor(payload.table, row), "INSERT", Object.keys(item));
    }
    if (payload.single === "single") {
      return { data: inserted[0] ?? null, error: null, count: null };
    }
    if (payload.single === "maybeSingle") {
      return { data: inserted[0] ?? null, error: null, count: null };
    }
    return { data: payload.returning ? inserted : null, error: null, count: null };
  }

  if (payload.operation === "upsert") {
    const items = Array.isArray(payload.values) ? payload.values : [payload.values ?? {}];
    const conflictCols = (payload.onConflict ?? "id").split(",").map((c) => c.trim());
    const resultRows: Record<string, unknown>[] = [];
    for (const item of items) {
      const existing = tableRows.find((row) =>
        conflictCols.every((col) => row[col] === item[col]),
      );
      if (existing) {
        Object.assign(existing, item);
        if (payload.table === "activity_participants") {
          existing.marked_by = actorId;
          existing.marked_at = now;
        }
        resultRows.push(existing);
        addAuditLog(store, actorId, payload.table, recordIdFor(payload.table, existing), "UPDATE", Object.keys(item));
      } else {
        const row: Record<string, unknown> = { ...item };
        if (payload.table === "responsable_levels" && !row.assigned_at) row.assigned_at = now;
        if (payload.table === "activity_participants") {
          row.marked_by = actorId;
          row.marked_at = now;
        }
        tableRows.push(row);
        resultRows.push(row);
        addAuditLog(store, actorId, payload.table, recordIdFor(payload.table, row), "INSERT", Object.keys(item));
      }
    }
    return { data: payload.returning ? resultRows : null, error: null, count: null };
  }

  if (payload.operation === "update") {
    const patch = (Array.isArray(payload.values) ? payload.values[0] : payload.values) ?? {};
    const updated: Record<string, unknown>[] = [];
    for (const row of tableRows) {
      if (payload.filters.every((filter) => matchesFilter(row, filter))) {
        if (
          payload.table === "profiles" &&
          patch.role &&
          patch.role !== "responsable" &&
          store.members.some((m) => m.profile_id === row.id && m.member_kind === "responsable")
        ) {
          return {
            data: null,
            error: { message: "Unlink the Responsable roster entry before changing this profile role." },
            count: null,
          };
        }
        Object.assign(row, patch);
        if ("updated_at" in row) row.updated_at = now;
        updated.push(row);
        addAuditLog(store, actorId, payload.table, recordIdFor(payload.table, row), "UPDATE", Object.keys(patch));
      }
    }
    if (payload.single === "single") {
      if (updated.length !== 1) return { data: null, error: { message: "Enregistrement introuvable." }, count: null };
      return { data: updated[0], error: null, count: null };
    }
    if (payload.single === "maybeSingle") {
      return { data: updated[0] ?? null, error: null, count: null };
    }
    return { data: payload.returning ? updated : null, error: null, count: null };
  }

  if (payload.operation === "delete") {
    const deleted: Record<string, unknown>[] = [];
    for (let i = tableRows.length - 1; i >= 0; i--) {
      const row = tableRows[i];
      if (payload.filters.every((filter) => matchesFilter(row, filter))) {
        if (payload.table === "levels") {
          const inUseByMember = store.members.some((m) => m.level_id === row.id);
          const inUseByActivity = store.activity_levels.some((al) => al.level_id === row.id);
          if (inUseByMember || inUseByActivity) {
            return {
              data: null,
              error: { message: "Ce niveau est encore utilisé par des membres ou des activités." },
              count: null,
            };
          }
        }
        if (payload.table === "activities") {
          store.activity_levels = store.activity_levels.filter((al) => al.activity_id !== row.id);
          store.activity_participants = store.activity_participants.filter((ap) => ap.activity_id !== row.id);
        }
        tableRows.splice(i, 1);
        deleted.push(row);
        addAuditLog(store, actorId, payload.table, recordIdFor(payload.table, row), "DELETE", []);
      }
    }
    if (payload.single === "single") {
      if (deleted.length !== 1) return { data: null, error: { message: "Enregistrement introuvable." }, count: null };
      return { data: deleted[0], error: null, count: null };
    }
    if (payload.single === "maybeSingle") {
      return { data: deleted[0] ?? null, error: null, count: null };
    }
    return { data: payload.returning ? deleted : null, error: null, count: null };
  }

  return { data: null, error: { message: "Opération non prise en charge." }, count: null };
}

export function executeMockRpc(
  fn: string,
  args: Record<string, unknown>,
  actorId: string | null,
) {
  const store = getMockStore();
  const actor = actorId ? store.profiles.find((p) => p.id === actorId) : null;
  if (!actorId || !actor) {
    return { data: null, error: { message: "Non authentifié." } };
  }

  if (fn === "get_finance_summary") {
    const entries = actor.role === "admin"
      ? store.finance_entries
      : store.finance_entries.filter((e) => e.responsable_id === actor.id);
    const total_credit = entries
      .filter((e) => e.kind === "credit")
      .reduce((sum, e) => sum + Number(e.amount), 0);
    const total_debit = entries
      .filter((e) => e.kind === "debit")
      .reduce((sum, e) => sum + Number(e.amount), 0);
    return {
      data: [{ total_credit, total_debit, balance: total_credit - total_debit }],
      error: null,
    };
  }

  if (fn === "create_activity_with_levels") {
    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    const scope = (args.p_scope as "all" | "selected" | "own") ?? "all";
    const levelIds = Array.isArray(args.p_level_ids) ? (args.p_level_ids as string[]) : [];
    store.activities.push({
      id,
      title: String(args.p_title ?? ""),
      starts_on: String(args.p_starts_on ?? ""),
      ends_on: (args.p_ends_on as string | null) ?? null,
      location: (args.p_location as string | null) ?? null,
      description: (args.p_description as string | null) ?? null,
      fee: args.p_fee !== null && args.p_fee !== undefined ? Number(args.p_fee) : null,
      scope,
      created_by: actor.id,
      created_by_role: actor.role,
      created_at: now,
      updated_at: now,
    });
    for (const level_id of levelIds) {
      store.activity_levels.push({ activity_id: id, level_id });
    }
    addAuditLog(store, actor.id, "activities", id, "INSERT", ["title", "starts_on", "scope"]);
    return { data: id, error: null };
  }

  return { data: null, error: { message: `RPC inconnue : ${fn}` } };
}
