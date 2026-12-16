import type { Platform } from "@/types/db";

/** One kind of problem the data-health check looks for. */
export type AccountHealthIssueKey =
  | "link_extra"
  | "link_missing"
  | "link_wrong_site"
  | "link_homepage"
  | "link_duplicate"
  | "name_duplicate"
  | "email_missing"
  | "email_invalid"
  | "email_other_person"
  | "mobile_missing"
  | "mobile_invalid"
  | "mobile_other_person"
  | "password_missing"
  | "email_password_missing"
  | "category_missing"
  | "holder_suspended";

export type AccountHealthDismissal = {
  note: string;
  byName: string | null;
  at: string;
};

export type AccountHealthIssue = {
  key: AccountHealthIssueKey;
  label: string;
  /** e.g. the other accounts with the same link. */
  detail: string | null;
  /** Marked "not a problem" by a CM / OP / admin. */
  dismissed: AccountHealthDismissal | null;
};

export type AccountHealthRow = {
  accountId: number;
  platform: Platform;
  accountName: string;
  username: string | null;
  accountUrl: string | null;
  holderId: number;
  holderName: string;
  country: string | null;
  region: string | null;
  managerId: number | null;
  managerName: string | null;
  issues: AccountHealthIssue[];
};

export type AccountHealthIssueCount = {
  key: AccountHealthIssueKey;
  label: string;
  count: number;
};

export type AccountHealthManagerCount = {
  managerId: number | null;
  managerName: string;
  accounts: number;
  problems: number;
};

export type AccountHealthFilters = {
  issue: AccountHealthIssueKey | "";
  country: string;
  q: string;
  /** Show problems marked "not a problem" too. */
  dismissed: boolean;
  managerId: number | null;
};

export type AccountHealthData = {
  totalAccounts: number;
  accountsWithProblems: number;
  openProblems: number;
  dismissedProblems: number;
  byIssue: AccountHealthIssueCount[];
  byManager: AccountHealthManagerCount[];
  rows: AccountHealthRow[];
  matching: number;
  countries: string[];
  manager: { id: number; name: string } | null;
  lastRun: { at: string; cleaned: number } | null;
};

export type AccountHealthRunResult = {
  cleaned: number;
  skipped: number;
  managersNotified: number;
  opsNotified: number;
};
