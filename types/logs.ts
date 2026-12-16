export const ORBIT_LOG_ACTIONS = [
  "sign_in",
  "sign_out",
  "password_change",
  "create",
  "update",
  "delete",
  "import",
  "approve",
  "reject",
  "submit",
  "sync",
  "spare",
  "fit_to_plan",
  "strategy",
  "view_as",
  "check",
] as const;

export type OrbitLogAction = (typeof ORBIT_LOG_ACTIONS)[number];

export const ORBIT_LOG_RESOURCES = [
  "auth",
  "employee",
  "account",
  "submission",
  "qc",
  "setup",
  "sheets",
  "strategy",
  "coverage",
  "data_health",
] as const;

export type OrbitLogResource = (typeof ORBIT_LOG_RESOURCES)[number];

export type OrbitLogActor = {
  id: number;
  name: string;
  email: string;
  role: string;
};

export type OrbitLogWriteInput = {
  action: OrbitLogAction;
  resource: OrbitLogResource;
  summary: string;
  details?: Record<string, unknown> | null;
  actor?: OrbitLogActor | null;
};

export type OrbitActionLogRow = {
  id: number;
  createdAt: string;
  actorId: number | null;
  actorName: string;
  actorEmail: string;
  actorRole: string;
  action: OrbitLogAction;
  resource: OrbitLogResource;
  summary: string;
  details: Record<string, unknown> | null;
};

/** One line in an entry's details, already in plain words. */
export type OrbitLogFact = { label: string; value: string; tone?: "good" | "bad" };

/** An Activity entry ready to show: names instead of ids, labels instead of codes. */
export type OrbitLogEntry = Omit<OrbitActionLogRow, "details"> & {
  /** Which account or person the entry is about. */
  subject: { title: string; meta: string } | null;
  facts: OrbitLogFact[];
  /** What an edit changed (field, before, after). */
  changes: { field: string; from: string; to: string }[];
  failed: boolean;
};

export type OrbitLogListFilters = {
  q?: string;
  action?: OrbitLogAction | "all";
  resource?: OrbitLogResource | "all";
};

export type OrbitLogCursor = { createdAt: string; id: number };

export type AdminLogsPage = {
  rows: OrbitLogEntry[];
  /** Where the next batch starts; null when there is nothing older. */
  nextCursor: OrbitLogCursor | null;
};

export type AdminLogsTableProps = AdminLogsPage & {
  filters: OrbitLogListFilters;
};

export type AdminLogsFiltersProps = {
  q: string;
  action: OrbitLogAction | "all";
  resource: OrbitLogResource | "all";
};
