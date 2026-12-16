import type { AccountHealthRow } from "@/types/account-health";
import type { ReactNode } from "react";
import type {
  AccountHolderOption,
  AdminCountryCoverage,
  BulkImportHolderOption,
  UpdateEmployeeTargetsPayload,
} from "@/types/admin";
import type { AdminPermissionCrud } from "@/types/permissions";
import type { WeeklyCheck } from "@/types/weekly-checks";
import type { EmploymentStatus, Platform, AccountScope } from "@/types/db";

export type ManagerOption = {
  id: number;
  full_name: string;
  countries: string[];
  region: string | null;
  home_country: string | null;
};

export type ManagerAccountListItem = {
  id: number;
  platform: Platform;
  account_name: string;
  account_handle: string | null;
  username: string | null;
  account_url: string | null;
  account_email: string | null;
  account_password: string | null;
  email_password: string | null;
  mobile_number: string | null;
  category: string | null;
  account_scope: AccountScope;
  status: "active" | "archived" | "suspended";
  is_spare: boolean;
  /** Today's check (Cairo day); null = not checked yet. */
  weekly_check: WeeklyCheck | null;
  bio: string | null;
  /** Google Sheet Language1 / Language2 (empty = the country's language / none). */
  language1: string | null;
  language2: string | null;
  /** The Google Sheet "Region" this account is sent with. */
  sheet_region: string;
};

export type ManagerHolderRow = {
  id: number;
  full_name: string;
  email: string;
  country: string;
  language: string | null;
  region: string | null;
  employment_status: EmploymentStatus;
  targets: UpdateEmployeeTargetsPayload;
  targetAccountsSum: number;
  accountTotal: number;
  accounts: ManagerAccountListItem[];
};

/** What this Country Manager may do on each of their pages (Access matrix). */
export type ManagerPermissions = {
  team: AdminPermissionCrud;
  coverage: AdminPermissionCrud;
  spare: AdminPermissionCrud;
  /** May press Sync sheets. */
  syncSheets: boolean;
};

export type ManagerEmployeeProfilePayload = {
  full_name: string;
  email: string;
  language: string;
  targets: UpdateEmployeeTargetsPayload;
};

export type ManagerEmployeeEditButtonProps = {
  row: ManagerHolderRow;
};

export type ManagerAddAccountButtonProps = {
  holderId: number;
  fullName: string;
  holderOptions: AccountHolderOption[];
  /** Shared employee's row: the new account counts for this place. */
  place?: { region: string; country: string } | null;
};

export type ManagerCountryGroup = {
  country: string;
  holders: ManagerHolderRow[];
};

export type ManagerHomeTableProps = {
  groups: ManagerCountryGroup[];
};

export type ManagerHomeProps = {
  groups: ManagerCountryGroup[];
  permissions: ManagerPermissions;
  coverage: AdminCountryCoverage;
  /** This CM's accounts flagged by the data check (Needs fixing tab). */
  health: AccountHealthRow[];
};

export type ManagerHomeTab = "team" | "coverage" | "fix";

export type ManagerHomeTabsProps = {
  teamPanel: ReactNode;
  /** Null when the CM has no Planned coverage access: the tab is hidden. */
  coveragePanel: ReactNode | null;
  /** Needs fixing (data check); null when the CM can't see their team. */
  fixPanel: ReactNode | null;
  /** Accounts still to fix, shown on the tab. */
  fixCount: number;
  actions?: ReactNode;
};

export type ManagerCoveragePanelProps = {
  coverage: AdminCountryCoverage;
};

export type ManagerTeamRowProps = {
  row: ManagerHolderRow;
  holderOptions: AccountHolderOption[];
  importHolders: BulkImportHolderOption[];
  allowedCountries: string[];
};

export type ManagerAccountsPanelProps = {
  holderId: number;
  fullName: string;
  country: string;
  language: string | null;
  accounts: ManagerAccountListItem[];
  assignedCount: number;
  holderOptions: AccountHolderOption[];
  importHolders: BulkImportHolderOption[];
  allowedCountries: string[];
  /** The row's project (a shared employee has one row per place). */
  region?: string | null;
};

export type ManagerAccountsTableProps = {
  holderId: number;
  fullName: string;
  country: string;
  language: string | null;
  accounts: ManagerAccountListItem[];
  holderOptions: AccountHolderOption[];
  /** The row's project: Main accounts can also be YouTube, Threads, … */
  region?: string | null;
};

export type ManagerAccountRowProps = {
  holderId: number;
  fullName: string;
  country: string;
  language: string | null;
  account: ManagerAccountListItem;
  holderOptions: AccountHolderOption[];
  region?: string | null;
};

export type ManagerAccountDeleteButtonProps = {
  accountId: number;
  accountName: string;
  holderName: string;
  country: string;
};

export type ManagerTeamTotals = {
  added: number;
  assigned: number;
};

export type ManagerCountryTotal = {
  country: string;
  added: number;
  assigned: number;
};

export type ManagerTeamHeaderProps = {
  /** Today's account check-up progress (checks are daily). */
  weekly: { checked: number; total: number };
  holderCount: number;
  overall: ManagerTeamTotals;
  countries: ManagerCountryTotal[];
  importHolders: BulkImportHolderOption[];
  allowedCountries: string[];
};

export type ManagerBulkImportButtonProps = {
  holders: BulkImportHolderOption[];
  allowedCountries: string[];
  initialHolderId?: number;
  variant?: "icon" | "button";
};

export type ManagerEmployeeStatusSelectProps = {
  employeeId: number;
  fullName: string;
  status: EmploymentStatus;
  /** No "Your team · Update" permission. */
  disabled?: boolean;
};
