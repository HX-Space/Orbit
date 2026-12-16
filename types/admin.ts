import type { SetupRegion } from "@/lib/setup-options";
import type { MAIN_PROJECT_LABEL } from "@/lib/project-labels";
import type { Platform, Role, EmploymentStatus, AccountScope } from "@/types/db";
import type { StrategyPlatformKey, StrategyScopeCounts } from "@/types/strategy";
import type { ReactNode } from "react";

export type EmployeeListStatusFilter = "all" | "active" | "on_hold" | "inactive";

export type AdminEmployeeListFilters = {
  q?: string;
  status?: EmployeeListStatusFilter;
  role?: "all" | "employee" | "manager" | "team_lead" | "op" | "hoo" | "admin";
  /** Built-in project key or a Strategy project name (temp_users.region). */
  region?: string;
  country?: string;
  teamLeadId?: number | null;
};

export type EmployeeListStatusCounts = {
  all: number;
  active: number;
  onHold: number;
  inactive: number;
};

export type AdminEmployeeSource = "temp" | "alphaa";

export type MainProjectLabel = typeof MAIN_PROJECT_LABEL;

/** Built-in project label, or the name of a project created in Strategy. */
export type AdminEmployeeProjectLabel = string;

export type AdminEmployeeListRow = {
  id: number;
  /** temp = Orbit roster; alphaa = Main project rows (also temp tables, region Alphaa). */
  source: "temp" | "alphaa";
  /** Shared employees: the place this row is for (one row per place). */
  place_key?: string;
  /** Shared employees: role shown for this place (extra places are Employee). */
  place_role?: "employee";
  full_name: string;
  email: string;
  role: Role;
  is_active: boolean;
  employee_code: string | null;
  employment_status: EmploymentStatus;
  team_lead_id: number | null;
  team_lead_name: string | null;
  manager_id: number | null;
  manager_name: string | null;
  op_id: number | null;
  op_name: string | null;
  region: string | null;
  /** Strategy / roster project label shown in the employees table. */
  project: string | null;
  /** Every project (Operation Managers with several projects). */
  projects?: string[];
  country: string | null;
  language: string | null;
  countries: string[];
  /** Countries grouped by project (Operation Managers with several projects). */
  countryGroups?: EmployeeCountryGroup[];
  current_level: number;
  /** Shared employee: works in more than one project / country. */
  is_shared?: boolean;
  target_accounts_sum: number;
  /** All accounts (incl. spare). Accounts themselves load when the row opens. */
  account_count: number;
  /** Non-spare accounts. */
  plan_account_count: number;
};

export type EmployeeCreateProjectOption = {
  slug: string;
  name: string;
  /** Value saved in temp_users.region for people in this project. */
  region: string;
  countries: string[];
};

/** Assigned Strategy project + countries an Operation Manager may view. */
/** One project + countries for an Operation Manager, as forms send it. */
export type OpProjectAccessInput = {
  project_slug: string;
  countries: string[];
};

/** One project an Operation Manager can access, with its allowed countries. */
export type OpProjectAccess = {
  projectSlug: string;
  /** temp_users.region of people in this project. */
  region: string;
  countries: string[];
};

export type OpAccessScope = {
  /** Every project the OP can access (first = main project). */
  projects: OpProjectAccess[];
  /** Main project (first of `projects`). */
  projectSlug: string;
  region: string;
  /** All allowed countries across projects. */
  countries: string[];
};

export type CreateEmployeePayload = {
  full_name: string;
  email: string;
  password: string;
  phone?: string | null;
  role?: Role;
  team_lead_id?: number | null;
  manager_id?: number | null;
  op_id?: number | null;
  /** Required when role is manager — one or more countries this manager owns. */
  manager_countries?: string[];
  /** Required when role is op — countries within project_slug. */
  op_countries?: string[];
  /** Operation Manager: every project with its countries (first = main). */
  op_projects?: OpProjectAccessInput[];
  hire_date?: string;
  current_level?: number;
  country: string;
  /** Strategy project slug — sets region and scopes the country list. */
  project_slug?: string;
  /** Country Manager's project when a ticked country is in two projects. */
  region?: string;
};

export type CreateEmployeeResult = { id: number } | { error: string };

export type CreateEmployeeFieldKey =
  | "full_name"
  | "email"
  | "password"
  | "country"
  | "project_slug"
  | "supervisor_id"
  | "manager_id"
  | "manager_countries"
  | "op_countries";

export type CreateEmployeeFieldErrors = Partial<
  Record<CreateEmployeeFieldKey, string>
>;

export type ValidateCreateEmployeeInput = {
  full_name: string;
  email: string;
  password: string;
  role: Role;
  country: string;
  project_slug: string;
  projectCountries: string[];
  supervisor_id: string;
  manager_id: number | null;
  team_lead_id: number | null;
  manager_countries: string[];
  op_countries: string[];
};

export type OpAccessFieldsProps = {
  projects: EmployeeCreateProjectOption[];
  /** Projects picked for this OP (first = main), each with its countries. */
  access: OpProjectAccessInput[];
  projectError?: string;
  countriesError?: string;
  onToggleProject: (slug: string) => void;
  onToggleCountry: (slug: string, country: string) => void;
};

export type CreateEmployeeFormProps = {
  teamLeads: AdminTeamLeadOption[];
  managers: AdminManagerOption[];
  ops: AdminSupervisorOption[];
  admins: AdminSupervisorOption[];
  projects: EmployeeCreateProjectOption[];
};

export type AdminFieldErrorProps = {
  id: string;
  message?: string;
};

export type ManagerCountriesFieldProps = {
  selected: string[];
  error?: string;
  /** groupRegion = the project group the box was ticked in. */
  onToggle: (country: string, groupRegion: string) => void;
  projects?: EmployeeCreateProjectOption[];
  /** Manager's project; a country listed in two groups is ticked only in this one. */
  region?: string;
};

export type UpdateEmployeeProfilePayload = {
  full_name: string;
  email: string;
  phone: string | null;
  role: Role;
  is_active: boolean;
  employee_code: string | null;
  employment_status: EmploymentStatus;
  hire_date: string;
  team_lead_id: number | null;
  manager_id: number | null;
  op_id: number | null;
  manager_countries?: string[];
  /** Required when role is op — strategy project the OP owns. */
  project_slug?: string;
  /** Required when role is op — countries within project_slug. */
  op_countries?: string[];
  /** Operation Manager: every project with its countries (first = main). */
  op_projects?: OpProjectAccessInput[];
  country: string;
  /** Project region chosen when the country is in more than one project. */
  region?: string;
};

export type UpdateEmployeeTargetsPayload = {
  target_x_count: number;
  target_facebook_personal_count: number;
  target_facebook_umbrella_count: number;
  target_instagram_count: number;
  target_tiktok_count: number;
};

export type AdminViewKind =
  | "overview"
  | "employees"
  | "employee_new"
  | "employee"
  | "alphaa_employee"
  | "extract"
  | "strategy"
  | "checks"
  | "logs";

export type AdminEmployeePanel = "profile" | "targets" | "activity";

export type AdminView =
  | { kind: "overview"; title: string }
  | { kind: "employees"; title: string }
  | { kind: "employee_new"; title: string }
  | { kind: "extract"; title: string }
  | { kind: "strategy"; title: string }
  | { kind: "logs"; title: string }
  | { kind: "checks"; title: string }
  | {
      kind: "employee";
      title: string;
      employeeId: number;
      employeeName: string;
      roleBadge: string;
      panel: AdminEmployeePanel;
    }
  | {
      kind: "alphaa_employee";
      title: string;
      roleBadge: string;
    };

export type AlphaaEmployeeProfile = {
  id: number;
  fullName: string;
  email: string;
  roleLabel: string;
  mappedRole: Role;
  phone: string | null;
  country: string | null;
  countries: string[];
  language: string | null;
  isActive: boolean;
  department: string | null;
  location: string | null;
  projects: string[];
  accounts: AdminSocialAccountListItem[];
};

export type AlphaaEmployeeProfileProps = {
  profile: AlphaaEmployeeProfile;
};

export type AlphaaEmployeeFormInitial = {
  id: number;
  fullName: string;
  email: string;
  phone: string;
  roleLabel: string;
  country: string;
  department: string;
  location: string;
  projects: string[];
  isActive: boolean;
};

export type UpdateAlphaaEmployeePayload = {
  fullName: string;
  email: string;
  phone: string | null;
  roleLabel: string;
  country: string;
  department?: string | null;
  location?: string | null;
  projects?: string[];
  isActive: boolean;
};

export type AlphaaEmployeeFormProps = {
  initial: AlphaaEmployeeFormInitial;
  embedded?: boolean;
  onSaved?: () => void;
};

export type AdminWorkspaceProps = {
  view: AdminView;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
};

export type AdminOverviewHeadingActionsProps = {
  region: AdminRegion;
  canCreateEmployees?: boolean;
  /** Spare / coverage rebalance from Overview (hidden for now). */
  canBalanceSpare?: boolean;
  /** Sync accounts to Google Sheets from the Overview. */
  canSyncSheets?: boolean;
};

export type AdminPageLoaderProps = {
  label?: string;
};

export type EmployeeFormInitial = {
  id: number;
  full_name: string;
  email: string;
  phone: string | null;
  role: Role;
  is_active: boolean;
  employee_code: string | null;
  employment_status: EmploymentStatus;
  hire_date: string;
  team_lead_id: number | null;
  manager_id: number | null;
  op_id: number | null;
  manager_countries: string[];
  /** Strategy project slug when role is Operation Manager. */
  op_project_slug: string;
  /** Countries this Operation Manager can access within the project. */
  op_countries: string[];
  /** Every project this Operation Manager can access, with its countries. */
  op_projects: OpProjectAccessInput[];
  current_level: number;
  country: string;
  /** Saved project region (temp_users.region). */
  region: string;
  /** "Shared employee": works in more than one project / country. */
  is_shared?: boolean;
  /** Shared employees: the extra projects / countries they work in. */
  extra_places?: SharedPlace[];
  /** Bumps when the user row changes so the parent can reset client form state via `key`. */
  updated_at: string;
};

export type AdminSupervisorOption = {
  id: number;
  full_name: string;
};

export type AdminTeamLeadOption = AdminSupervisorOption & {
  manager_id: number | null;
};

export type AdminManagerOption = {
  id: number;
  full_name: string;
  countries: string[];
  /** temp_users.region of the manager (project). */
  region: string | null;
  /** temp_users.country, used when the manager has no country list. */
  home_country: string | null;
};

export type SupervisorAssignFieldProps = {
  userRole: Role;
  value: number | null;
  onChange: (supervisorId: number | null) => void;
  teamLeads: AdminTeamLeadOption[];
  managers: AdminManagerOption[];
  ops: AdminSupervisorOption[];
  admins: AdminSupervisorOption[];
  /** Team Leader's project and country — scopes the Country Manager list. */
  region?: string;
  country?: string;
  disabled?: boolean;
  error?: string;
  errorId?: string;
  fieldClass: string;
  invalidFieldClass: string;
};

export type EmployeeReportingValue = {
  managerId: number | null;
  teamLeadId: number | null;
};

export type EmployeeReportingFieldsProps = {
  value: EmployeeReportingValue;
  onChange: (next: EmployeeReportingValue) => void;
  teamLeads: AdminTeamLeadOption[];
  managers: AdminManagerOption[];
  country?: string;
  /** Project region of the employee (Africa / Europe / Alphaa / Asia). */
  region?: string;
  disabled?: boolean;
  managerError?: string;
  managerErrorId?: string;
  fieldClass: string;
  invalidFieldClass: string;
};

export type AdminKpiTileProps = {
  title: string;
  value: string;
  icon:
    | "users"
    | "clipboard"
    | "refresh"
    | "globe"
    | "layers"
    | "pause"
    | "spare";
  subtitle?: string;
};

/** ALPHAA-only extended platforms. */
export type AlphaaExtraPlatformKey =
  | "threads"
  | "reddit"
  | "youtube"
  | "blogspot"
  | "telegram"
  | "website"
  | "pinterest"
  | "turkkitap"
  | "kizlarsoruyor"
  | "balatarin";

export type AlphaaExtraPlatformCounts = Partial<
  Record<AlphaaExtraPlatformKey, number>
>;

export type AlphaaExtraPlatformCoverage = Partial<
  Record<AlphaaExtraPlatformKey, AdminCoverageCount>
>;

export type AdminCountrySeatQuota = {
  x: number;
  facebookPersonal: number;
  facebookUmbrella: number;
  instagram: number;
  tiktok: number;
  totalAccounts: number;
  extraPlatforms?: AlphaaExtraPlatformCounts;
};

export type AdminCountryPlan = {
  country: string;
  language: string;
  resources: number;
  xPersonal: number;
  facebookPersonal: number;
  xUmbrella: number;
  facebookUmbrella: number;
  instagram: number;
  tiktok: number;
  totalAccounts: number;
  extraPlatforms?: AlphaaExtraPlatformCounts;
  /** Per-handler template from strategy tables. Same quota for every seat. */
  handlerSeat?: AdminCountrySeatQuota;
  /** Raw per-scope targets (Main tab personal / umbrella split). */
  projectTargets?: StrategyScopeCounts;
  handlerTargets?: StrategyScopeCounts;
};

export type MainScopeKey = "personal" | "umbrella" | "native";

/** Main tab: per platform, per scope actual / target. */
export type MainScopeCoverage = Partial<
  Record<StrategyPlatformKey, Partial<Record<MainScopeKey, AdminCoverageCount>>>
>;

/** One platform group in the Main table and the sub-columns under it. */
export type MainScopeColumn = {
  platform: StrategyPlatformKey;
  /** Empty → a single cell (platform has no accounts or targets). */
  scopes: MainScopeKey[];
};

export type AdminCoverageCount = {
  actual: number;
  target: number;
};

export type AdminCountryCoverageHolder = {
  id: number | null;
  source: "temp" | "alphaa";
  fullName: string;
  email: string | null;
  vacant: boolean;
  x: AdminCoverageCount;
  facebookPersonal: AdminCoverageCount;
  facebookUmbrella: AdminCoverageCount;
  instagram: AdminCoverageCount;
  tiktok: AdminCoverageCount;
  totalAccounts: AdminCoverageCount;
  extraPlatforms?: AlphaaExtraPlatformCoverage;
  /** Main tab only: personal / umbrella split per platform. */
  scopes?: MainScopeCoverage;
};

export type AdminCountryCoverageRow = {
  country: string;
  language: string;
  onPlan: boolean;
  resources: AdminCoverageCount;
  x: AdminCoverageCount;
  facebookPersonal: AdminCoverageCount;
  facebookUmbrella: AdminCoverageCount;
  instagram: AdminCoverageCount;
  tiktok: AdminCoverageCount;
  totalAccounts: AdminCoverageCount;
  extraPlatforms?: AlphaaExtraPlatformCoverage;
  /** Main tab only: personal / umbrella split per platform. */
  scopes?: MainScopeCoverage;
  holders: AdminCountryCoverageHolder[];
};

export type AdminCountryCoverageTotals = Omit<
  AdminCountryCoverageRow,
  "country" | "language" | "onPlan" | "holders"
>;

/** An employee with the On Hold status, and who they work with. */
export type OnHoldEmployee = {
  id: number;
  name: string;
  region: string;
  project: string;
  country: string;
  countryManager: string | null;
  operationManager: string | null;
  platforms: { label: string; count: number }[];
  totalAccounts: number;
};

/** A person holding more accounts on a platform than their planned slot. */
export type ExtraAccountHolder = {
  id: number;
  source: "temp" | "alphaa";
  name: string;
  /** temp_users.region (for scope checks); `project` is its display label. */
  region: string;
  project: string;
  country: string;
  countryManager: string | null;
  platforms: { label: string; actual: number; target: number; extra: number }[];
  extraTotal: number;
};

export type AdminCountryCoverage = {
  rows: AdminCountryCoverageRow[];
  totals: AdminCountryCoverageTotals;
  /** Accounts the Google Sheets sync writes for this tab (same rule as the export). */
  sheetAccountCount?: number;
  onHoldCount: number;
  /** Active Africa/Europe accounts marked spare (excluded from plan actuals). */
  spareCount: number;
};

/** Legacy books plus any Strategy project slug (e.g. "asia"). */
export type AdminRegion = "Overview" | "Africa" | "Europe" | "Alphaa" | string;

export type AdminRegionSlug = "overview" | "africa" | "europe" | "alphaa" | string;

export type AdminOverviewProjectTab = {
  slug: string;
  name: string;
};

export type AdminCountryCoverageFilter = {
  countries?: string[];
  region?: AdminRegion;
};

/** A Country Manager or Operation Manager in the Overview tiles' list. */
export type AdminLeaderPerson = {
  id: number;
  name: string;
  email: string;
  onHold: boolean;
  /** Project and the countries they cover there (OPs can have several). */
  places: { project: string; countries: string[] }[];
  /** CM: active team (directly or through a team lead). OP: active CMs under them. */
  team: number;
};

/** Active Country Managers and Operation Managers on an Overview tab. */
export type AdminLeaders = {
  countryManagers: AdminLeaderPerson[];
  operationManagers: AdminLeaderPerson[];
};

export type LeaderKpiProps = {
  kind: "manager" | "op";
  people: AdminLeaderPerson[];
  /** Names open the person's page (off when the viewer can't open it). */
  linkProfiles?: boolean;
};

export type AdminCoverageKpisProps = {
  coverage: AdminCountryCoverage;
  /** Admin Overview tab: makes On Hold open its details. */
  region?: string;
  /** Admin Overview only: adds the CM and OP tiles. */
  leaders?: AdminLeaders;
  /** Operation Manager viewers can't open other OPs' pages. */
  opProfilesLinkable?: boolean;
};

export type AdminCountryCoverageSectionProps = {
  coverage: AdminCountryCoverage;
  region: AdminRegion;
  projectName?: string;
};

export type BalanceCoverageSpareChange = {
  country: string;
  platform: string;
  platformLabel: string;
  handlerName: string;
  accountId: number;
  username: string | null;
  source: AdminEmployeeSource;
};

export type BalanceCoverageSpareGap = {
  country: string;
  platform: string;
  platformLabel: string;
  actual: number;
  target: number;
  missing: number;
  spareAvailable: number;
};

export type BalanceCoverageSpareResult = {
  applied: boolean;
  marked: BalanceCoverageSpareChange[];
  unmarked: BalanceCoverageSpareChange[];
  missing: BalanceCoverageSpareGap[];
  error?: string;
};

export type BalanceCoverageButtonProps = {
  region: AdminRegion;
};

export type BalanceCoverageModalProps = {
  open: boolean;
  region: AdminRegion;
  onClose: () => void;
};

export type BalanceCoverageDialogProps = Omit<BalanceCoverageModalProps, "open">;

export type BalanceCoverageResultProps = {
  result: BalanceCoverageSpareResult;
};

export type AdminOverviewRegionTabsProps = {
  region: AdminRegion;
  projects: AdminOverviewProjectTab[];
  children: ReactNode;
  /** Hide the All regions tab (used for scoped Operation Manager views). */
  hideAllRegions?: boolean;
};

export type AdminCountryCoverageTableProps = {
  rows: AdminCountryCoverageRow[];
  totals: AdminCountryCoverageTotals;
  showAlphaaPlatforms?: boolean;
  /** Project tab shown (e.g. "Europe 2"), for country labels like "Moldova 2". */
  projectName?: string;
};

export type AdminCountryCoverageResponse =
  | {
      ok: true;
      coverage: AdminCountryCoverage;
      showAlphaaPlatforms: boolean;
    }
  | { ok: false; error: string };

export type AdminCountryCoverageDetailProps = {
  row: AdminCountryCoverageRow;
  showAlphaaPlatforms?: boolean;
};

export type CoverageLiveScopeMetric = {
  id: string;
  label: string;
  count: AdminCoverageCount;
  tone: "personal" | "umbrella" | "native" | "default";
};

export type CoverageLivePlatformMetric = {
  key: string;
  platform: StrategyPlatformKey;
  label: string;
  scopes: CoverageLiveScopeMetric[];
};

export type CoverageLivePlatformCardProps = {
  metric: CoverageLivePlatformMetric;
};

export type CoverageLivePlatformGridProps = {
  metrics: CoverageLivePlatformMetric[];
  label?: string;
  description?: string;
  showHeader?: boolean;
  embedded?: boolean;
};

export type CoverageLiveTotalsProps = {
  resources: AdminCoverageCount;
  totalAccounts: AdminCoverageCount;
};

export type CoverageLiveHolderCardProps = {
  holder: AdminCountryCoverageHolder;
  country: string;
  language: string;
  showAlphaaPlatforms?: boolean;
};

export type AdminCoveragePlatformScopeIcon = "personal" | "umbrella" | "native";

export type AdminCoveragePlatformHeadCellProps = {
  platform: StrategyPlatformKey;
  label: string;
  scopeIcon?: AdminCoveragePlatformScopeIcon;
  className?: string;
};

export type AdminCountryCoverageRowProps = {
  row: AdminCountryCoverageRow;
  showAlphaaPlatforms?: boolean;
  projectName?: string;
  /** Main tab: personal / umbrella sub-columns (replaces the plain platform cells). */
  scopeColumns?: MainScopeColumn[];
};

export type AdminCountryHolderGapRowProps = {
  holder: AdminCountryCoverageHolder;
  country: string;
  language: string;
  showAlphaaPlatforms?: boolean;
  scopeColumns?: MainScopeColumn[];
};

export type AlphaaCoveragePlatformColumnsProps = {
  variant: "header" | "footer";
  totals?: AlphaaExtraPlatformCoverage;
};

export type AdminCoverageCountCellProps = {
  count: AdminCoverageCount;
  label: string;
};

export type EmployeeActivityItem = {
  kind: string;
  created_at: string;
  description: string;
};

export type AdminTempEmployeeEditorBundle = {
  source: "temp";
  projectLabel: AdminEmployeeProjectLabel;
  fetchedAt: string;
  fullName: string;
  role: Role;
  profile: EmployeeFormInitial;
  teamLeads: AdminTeamLeadOption[];
  managers: AdminManagerOption[];
  ops: AdminSupervisorOption[];
  admins: AdminSupervisorOption[];
  projects: EmployeeCreateProjectOption[];
  targets: UpdateEmployeeTargetsPayload;
  activeCounts: Record<string, number>;
  /** Admin / Head of Department may move a Country Manager to another project. */
  canChangeProject?: boolean;
  /** Admin / Head of Department may open Orbit as this person (read only). */
  canViewAs?: boolean;
};

export type AdminAlphaaEmployeeEditorBundle = {
  source: "alphaa";
  projectLabel: MainProjectLabel;
  fetchedAt: string;
  fullName: string;
  role: Role;
  /** Same profile shape as Africa/Europe so the editor UI stays unified. */
  profile: EmployeeFormInitial;
  teamLeads: AdminTeamLeadOption[];
  managers: AdminManagerOption[];
  ops: AdminSupervisorOption[];
  admins: AdminSupervisorOption[];
  /** Admin / Head of Department may open Orbit as this person (read only). */
  canViewAs?: boolean;
};

export type AdminEmployeeEditorBundle =
  | AdminTempEmployeeEditorBundle
  | AdminAlphaaEmployeeEditorBundle;

export type ConfirmDialogProps = {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
  pending?: boolean;
  tone?: "default" | "danger";
};

export type EmployeeFormProps = {
  initial: EmployeeFormInitial;
  teamLeads: AdminTeamLeadOption[];
  managers: AdminManagerOption[];
  ops: AdminSupervisorOption[];
  admins: AdminSupervisorOption[];
  /** Strategy projects — used when assigning an Operation Manager. */
  projects?: EmployeeCreateProjectOption[];
  /** temp = Africa/Europe; alphaa = Main project (same UI, different save path). */
  source?: AdminEmployeeSource;
  embedded?: boolean;
  onSaved?: () => void;
  employmentStatusLocked?: boolean;
  /** Admin / Head of Department: show the Project picker for Country Managers. */
  canChangeProject?: boolean;
};

export type EmployeeTargetsFormProps = {
  userId: number;
  initial: UpdateEmployeeTargetsPayload;
  activeCounts: Record<string, number>;
  embedded?: boolean;
  onSaved?: () => void;
};

export type EmployeeTableRowProps = {
  row: AdminEmployeeListRow;
  holders: BulkImportHolderOption[];
  /** Admin-only: show the page-permissions action. */
  canManagePermissions?: boolean;
  /** Admin / HOD: show the read-only View as action. */
  canViewAs?: boolean;
};

export type EmployeesTableProps = {
  rows: AdminEmployeeListRow[];
  holders: BulkImportHolderOption[];
  toolbar?: ReactNode;
  canManagePermissions?: boolean;
  canViewAs?: boolean;
  /** employeeFiltersKey of the filters these rows were loaded for. */
  filtersKey?: string;
};

/** A project + country that has accounts (Employees filter dropdowns). */
export type EmployeeFilterCountry = {
  /** temp_users.region (built-in key or Strategy project name). */
  region: string;
  country: string;
};

export type EmployeesTableToolbarProps = {
  initialQ: string;
  counts: EmployeeListStatusCounts;
  holders: BulkImportHolderOption[];
  canCreateEmployees?: boolean;
  /** The "Sync sheets" permission. */
  canSyncSheets?: boolean;
  filterCountries: EmployeeFilterCountry[];
  projects: EmployeeCreateProjectOption[];
};

export type EmployeesToolbarFiltersProps = {
  filterCountries: EmployeeFilterCountry[];
  projects: EmployeeCreateProjectOption[];
};

export type EmployeesHeadingActionsProps = {
  canCreateEmployees?: boolean;
};

export type EmployeesToolbarSearchProps = {
  initialQ: string;
};

export type EmployeesStatusChipsProps = {
  counts: EmployeeListStatusCounts;
};

export type EmployeesToolbarSelectOption = {
  value: string;
  label: string;
  country?: string;
};

export type EmployeesToolbarSelectProps = {
  label: string;
  value: string;
  ariaLabel: string;
  allLabel: string;
  options: EmployeesToolbarSelectOption[];
  onChange: (value: string) => void;
};

export type EmployeeCountryGroup = {
  project: string;
  countries: string[];
};

export type EmployeeCountryCellProps = {
  countries: string[];
  /** When set (more than one project), countries are shown per project. */
  groups?: EmployeeCountryGroup[];
};

export type EmployeeProjectCellProps = {
  project: string | null;
  projects?: string[];
};

export type AccountTotalsCellProps = {
  added: number;
  assigned: number;
};

export type CountryFilterSelectProps = {
  value: string;
  onChange: (country: string) => void;
  countries?: readonly string[];
};

export type AdminCountrySelectProps = {
  value: string;
  onChange: (country: string) => void;
  countries?: readonly string[];
  disabled?: boolean;
  ariaLabel?: string;
  ariaInvalid?: boolean;
  ariaDescribedBy?: string;
  invalid?: boolean;
  /** When set, the list starts with this choice to leave the country empty. */
  emptyLabel?: string;
  /** Project picked (e.g. "Europe 2"): shows labels like "Moldova 2". */
  project?: string;
};

export type EmployeeStatusSelectProps = {
  userId: number;
  fullName: string;
  status: EmploymentStatus;
  source?: AdminEmployeeSource;
};

export type EmployeeActiveToggleProps = {
  userId: number;
  fullName: string;
  isActive: boolean;
  source?: AdminEmployeeSource;
};

export type EmployeeStatusBadgeProps = {
  status: EmploymentStatus;
};

export type EmployeeViewButtonProps = {
  employeeId: number;
  fullName: string;
  role: Role;
  source: AdminEmployeeSource;
  country?: string | null;
  region?: string | null;
};

export type EmployeeProjectBadgeProps = {
  label: AdminEmployeeProjectLabel;
};

export type EmployeeCodeButtonProps = {
  employeeId: number;
  fullName: string;
  employeeCode: string | null;
};

export type AdminEmployeeCodeModalProps = {
  open: boolean;
  employeeId: number;
  fullName: string;
  employeeCode: string | null;
  onClose: () => void;
};

export type EmployeeEditModalProps = {
  userId: number;
  fullName: string;
  role: Role;
  source: AdminEmployeeSource;
  projectLabel: AdminEmployeeProjectLabel;
  open: boolean;
  onClose: () => void;
  bundle: AdminEmployeeEditorBundle | null;
  loading: boolean;
  error: string | null;
  onReload: () => void;
};

export type EmployeeEditModalTabsProps = {
  panel: AdminEmployeePanel;
  onChange: (panel: AdminEmployeePanel) => void;
  source: AdminEmployeeSource;
};

export type EmployeeDeleteButtonProps = {
  userId: number;
  fullName: string;
  source?: AdminEmployeeSource;
};

export type AdminEmployeeActivityListProps = {
  items: EmployeeActivityItem[];
};

export type AdminSocialAccountListItem = {
  id: number;
  /** Temp Platform key, or a normalized ALPHAA extra/raw platform key. */
  platform: string;
  account_name: string;
  account_handle: string | null;
  account_url: string | null;
  category: string | null;
  username: string | null;
  account_email: string | null;
  account_password: string | null;
  email_password: string | null;
  mobile_number: string | null;
  account_scope: AccountScope;
  status: "active" | "archived" | "suspended";
  is_spare: boolean;
  /** Shared employees only: which of their places this account counts for. */
  place?: AccountPlaceInfo;
  bio: string | null;
  /** Google Sheet Language1 / Language2 (empty = the country's language / none). */
  language1: string | null;
  language2: string | null;
  /** The Google Sheet "Region" this account is sent with. */
  sheet_region: string;
};

/** One project / country a shared employee works in. */
export type SharedPlace = { region: string; country: string };

export type SharedPlaceOption = SharedPlace & {
  key: string;
  label: string;
  isHome: boolean;
};

export type AccountPlaceInfo = {
  /** Key of the place the account counts for (see sharedPlaceKey). */
  key: string;
  options: SharedPlaceOption[];
  /** Admin / Head of Department may move the account to another place. */
  canChange: boolean;
};

export type AdminSpareAccountListItem = {
  id: number;
  source: AdminEmployeeSource;
  /** Temp Platform key, or a normalized ALPHAA extra/raw platform key. */
  platform: string;
  username: string | null;
  account_name: string;
  account_url: string | null;
  category: string | null;
  status: AdminSocialAccountListItem["status"];
  handler_id: number;
  handler_name: string;
  country: string | null;
  region: string | null;
  /** ALPHAA `users.projects`, plus country for Africa/Europe handlers. */
  projects: string[];
};

export type SpareMarkHolderOption = {
  id: number;
  source: AdminEmployeeSource;
  full_name: string;
  country: string | null;
  region: string | null;
  projects: string[];
};

export type SpareAccountFilters = {
  project: string;
  platform: string;
  category: string;
};

export type AccountHolderOption = {
  id: number;
  full_name: string;
  country: string;
};

export type AdminSocialAccountInput = {
  platform: Platform;
  accountScope?: AccountScope;
  accountHolder: string;
  holderUserId?: number;
  url: string;
  category: string;
  username: string;
  email: string;
  accountPassword: string;
  emailPassword: string;
  mobileNumber: string;
  status?: "active" | "archived" | "suspended";
  /** Account bio (Google Sheet "Account Bio"). */
  bio?: string;
  /** Shown only (locked): the Google Sheet "Region" this account is sent with. */
  region?: string;
  /** Google Sheet "Language1"; empty = the country's language. */
  language1?: string;
  /** Google Sheet "Language2"; empty = none. */
  language2?: string;
};

export type AdminAccountMutationResult = { error?: string };

export type EmployeeAccountsPanelProps = {
  userId: number;
  fullName: string;
  country: string | null;
  language: string | null;
  accounts: AdminSocialAccountListItem[];
  assignedCount: number;
  canAdd: boolean;
  canImport?: boolean;
  canMarkSpare?: boolean;
  readOnly?: boolean;
  holders: BulkImportHolderOption[];
  holderSource?: AdminEmployeeSource;
  onChanged?: () => void;
  /** Shared employee's row: new accounts count for this place. */
  place?: SharedPlace | null;
};

export type EmployeeAccountsTableProps = {
  userId: number;
  fullName: string;
  accounts: AdminSocialAccountListItem[];
  canMarkSpare?: boolean;
  onChanged?: () => void;
  readOnly?: boolean;
  source?: AdminEmployeeSource;
};

export type AccountRowProps = {
  holderId: number;
  holderName: string;
  account: AdminSocialAccountListItem;
  canMarkSpare?: boolean;
  onChanged?: () => void;
  readOnly?: boolean;
  source?: AdminEmployeeSource;
};

export type SetSpareAccountFn = (
  accountId: number,
  isSpare: boolean,
  source?: AdminEmployeeSource
) => Promise<AdminAccountMutationResult>;

export type AccountSpareToggleButtonProps = {
  accountId: number;
  accountName: string;
  isSpare: boolean;
  onChanged?: () => void;
  source?: AdminEmployeeSource;
  setSpare?: SetSpareAccountFn;
};

export type SpareAccountsModalProps = {
  open: boolean;
  onClose: () => void;
  accounts: AdminSpareAccountListItem[];
  holders: SpareMarkHolderOption[];
  setSpare?: SetSpareAccountFn;
  subtitle?: string;
};

export type SpareAccountsDialogProps = Omit<SpareAccountsModalProps, "open">;

export type SpareAccountsButtonProps = {
  accounts: AdminSpareAccountListItem[];
  holders: SpareMarkHolderOption[];
  setSpare?: SetSpareAccountFn;
  subtitle?: string;
};

export type SpareAccountsListProps = {
  accounts: AdminSpareAccountListItem[];
  pendingKey: string | null;
  pending: boolean;
  onUnmark: (account: AdminSpareAccountListItem) => void;
  emptyMessage?: string;
};

export type SpareAccountsFiltersProps = {
  accounts: AdminSpareAccountListItem[];
  holders: SpareMarkHolderOption[];
  value: SpareAccountFilters;
  onChange: (value: SpareAccountFilters) => void;
};

export type SpareAccountsMarkPanelProps = {
  holders: SpareMarkHolderOption[];
  filters: SpareAccountFilters;
  onSpareChange: (item: AdminSpareAccountListItem, isSpare: boolean) => void;
  setSpare?: SetSpareAccountFn;
};

export type SpareModalTab = "spare" | "mark";

export type AccountHolderSelectProps = {
  value: AdminSocialAccountInput;
  options: AccountHolderOption[];
  error?: string;
  onChange: (patch: Partial<AdminSocialAccountInput>) => void;
};

export type AccountFormFieldsProps = {
  value: AdminSocialAccountInput;
  fieldErrors: Partial<Record<keyof AdminSocialAccountInput, string>>;
  platformLocked?: boolean;
  showAccountScope?: boolean;
  hideEmailPassword?: boolean;
  /** Main accounts: also offer YouTube, Threads, … */
  allowMainPlatforms?: boolean;
  /** Main accounts: an empty Language 2 is sent as the country's language. */
  mainAccount?: boolean;
  /** The real language an empty Language 1 / 2 is sent as (e.g. Persian). */
  countryLanguage?: string | null;
  holderOptions?: AccountHolderOption[];
  onChange: (patch: Partial<AdminSocialAccountInput>) => void;
};

export type AccountEditModalProps = {
  open: boolean;
  mode: "create" | "edit";
  holderId: number;
  holderName: string;
  initial: AdminSocialAccountInput;
  accountId?: number;
  holderOptions?: AccountHolderOption[];
  source?: AdminEmployeeSource;
  /** Main accounts: also offer YouTube, Threads, … */
  allowMainPlatforms?: boolean;
  onClose: () => void;
  onSaved?: () => void;
  save?: (
    payload: AdminSocialAccountInput
  ) => Promise<AdminAccountMutationResult>;
};

export type AccountDeleteButtonProps = {
  accountId: number;
  accountName: string;
  onDeleted?: () => void;
  source?: AdminEmployeeSource;
};

export type AccountSpareBadgeProps = {
  isSpare: boolean;
};

export type AccountCategoryBadgeProps = {
  category: string | null;
};

export type AccountStatusBadgeProps = {
  status: AdminSocialAccountListItem["status"];
};

export type AccountUrlCellProps = {
  url: string | null;
  label: string;
};

export type BulkImportHolderOption = {
  id: number;
  source: "temp" | "alphaa";
  full_name: string;
  country: string | null;
  language: string | null;
  team_lead_name: string | null;
  manager_name: string | null;
  /** The holder's saved project (temp_users.region), so shared countries keep it. */
  region?: string | null;
};

export type BulkImportSelectedEmployeeProps = {
  holder: BulkImportHolderOption;
};

export type EmployeeReporting = {
  teamLeadName: string | null;
  managerName: string | null;
};

export type EmployeeReportingResponse =
  | { ok: true; reporting: EmployeeReporting }
  | { ok: false; error: string };

export type UseEmployeeReportingResult = {
  reporting: EmployeeReporting | null;
  loading: boolean;
};

export type EmployeeAccountsResponse =
  | { ok: true; accounts: AdminSocialAccountListItem[] }
  | { ok: false; error: string };

export type UseEmployeeAccountsResult = {
  accounts: AdminSocialAccountListItem[];
  loading: boolean;
  error: string | null;
  reload: () => void;
};

export type EmployeeAccountsFetch = {
  key: string;
  accounts: AdminSocialAccountListItem[];
  error: string | null;
};

export type BulkImportAccountDraft = {
  id: string;
  /** Core platform, or a Main-only one (YouTube, Threads, …) for Main holders. */
  platform: Platform | AlphaaExtraPlatformKey | "";
  accountHolder: string;
  url: string;
  category: string;
  username: string;
  email: string;
  accountPassword: string;
  emailPassword: string;
  mobileNumber: string;
  status: "active" | "archived" | "suspended";
  /** Project import only: the row's own Country cell. */
  country?: string;
  /** Personal / Umbrella for any platform (Facebook's follows its platform). */
  accountScope?: "personal" | "umbrella";
};

/** One handler (name + country) found in a project-wide import sheet. */
export type ProjectImportHolder = {
  name: string;
  country: string;
  accounts: number;
  /** Already an employee in this project; otherwise one is created. */
  existing: boolean;
};

export type ProjectImportPreview = {
  holders: ProjectImportHolder[];
  /** What will happen to odd rows (nothing blocks), with their sheet row numbers. */
  notes: { message: string; rows: number[] }[];
  /** Row id → why that row won't be imported. */
  skipped: Record<string, string>;
  /** Rows already saved (same link): skipped, not imported again. */
  duplicates: number;
  /**
   * Handlers whose country in the sheet differs from Orbit: moved to the sheet's
   * country (shared: false), or given a shared place in a second country (shared: true).
   */
  placeChanges: { name: string; from: string; to: string; shared: boolean }[];
  /** The project's countries (for the Country picker in the table). */
  countries: string[];
  /** Every account row of the sheet, for the review table. */
  rows: BulkImportAccountDraft[];
  /**
   * Replace mode: saved accounts kept (same link) and deleted (not in the sheet),
   * and (US only) employees not in the sheet that will be deleted.
   */
  replace: { kept: number; deleted: number; employeesRemoved: number } | null;
};

/** add: keep saved accounts. replace: the project ends with exactly the sheet's accounts. */
export type ProjectImportMode = "add" | "replace";

export type ProjectImportResult = {
  imported: number;
  skipped: number;
  created: number;
  /** Replace: saved accounts kept and updated from the sheet. */
  updated?: number;
  /** Replace: saved accounts of the project that were not in the sheet. */
  deleted?: number;
  /** Replace (US only): employees not in the sheet that were deleted. */
  employeesRemoved?: number;
  /** Employees moved to the country the sheet gives them. */
  employeesMoved?: number;
  /** Handlers in a second country, given a shared place there. */
  sharedPlaces?: number;
};

export type StrategyProjectImportModalProps = {
  open: boolean;
  projectSlug: string;
  projectName: string;
  /** Replace is offered for projects created in Strategy only (not Africa/Europe/Asia). */
  canReplace: boolean;
  onClose: () => void;
};

export type BulkImportParseResult = {
  language: string;
  warnings: string[];
  rows: BulkImportAccountDraft[];
};

export type BulkImportParseSuccess = BulkImportParseResult;
export type BulkImportMutationResult =
  | { error: string }
  | BulkImportParseResult
  | { imported: number };

export type EmployeesBulkImportButtonProps = {
  holders: BulkImportHolderOption[];
  initialHolderId?: number;
  initialHolderSource?: "temp" | "alphaa";
  allowedCountries?: string[];
  variant?: "icon" | "button";
};

/** A project created in Strategy: its people value, countries and their languages. */
export type BulkImportProject = {
  region: string;
  countries: string[];
  /** Country → its language in Strategy. */
  languages: Record<string, string>;
};

export type BulkImportModalProps = {
  open: boolean;
  holders: BulkImportHolderOption[];
  initialHolderId?: number;
  initialHolderSource?: "temp" | "alphaa";
  allowedCountries?: string[];
  onClose: () => void;
};

export type BulkImportHolderStepProps = {
  holders: BulkImportHolderOption[];
  /** Projects created in Strategy (e.g. US), so their countries can be picked. */
  projects: BulkImportProject[];
  holderId: string;
  region: "" | SetupRegion;
  country: string;
  allowedCountries?: string[];
  onHolderIdChange: (holderId: string) => void;
  onRegionChange: (region: "" | SetupRegion) => void;
  onCountryChange: (country: string) => void;
};

export type BulkImportUploadStepProps = {
  fileName: string | null;
  error: string | null;
  pending: boolean;
  onFile: (file: File) => void;
};

export type BulkImportReviewTableProps = {
  holderName: string;
  country: string;
  region: string;
  language: string;
  rows: BulkImportAccountDraft[];
  rowFieldErrors?: Record<string, Record<string, string>>;
  strict?: boolean;
  onLanguageChange: (language: string) => void;
  onRowChange: (id: string, patch: Partial<BulkImportAccountDraft>) => void;
  onRemoveRow: (id: string) => void;
  onAddRow: () => void;
};

export type BulkImportReviewRowProps = {
  row: BulkImportAccountDraft;
  fieldErrors?: Record<string, string>;
  strict?: boolean;
  onChange: (patch: Partial<BulkImportAccountDraft>) => void;
  onRemove: () => void;
  /** Main holder: offer the Main-only platforms (YouTube, Threads, …). */
  allowMainPlatforms?: boolean;
};

export type SheetsExportAccountRow = {
  region: string | null;
  country: string | null;
  language: string | null;
  /** The country's language set in Strategy; wins over the holder's own language. */
  plan_language?: string | null;
  /** The project's region set in Strategy (e.g. America); the sheet Region column. */
  plan_region?: string | null;
  handler_name: string;
  platform: Platform;
  account_scope: AccountScope;
  account_name: string;
  account_handle: string | null;
  account_url: string | null;
  category: string | null;
  username: string | null;
  account_email: string | null;
  account_password: string | null;
  mobile_number: string | null;
  status: "active" | "archived" | "suspended";
  /** Set on the account in Orbit; wins over the country's language. */
  account_language1?: string | null;
  account_language2?: string | null;
};

export type AlphaaSheetsExportFlag = boolean | string | null;

/** Row shape for the ALPHAA sheet export (original ALPHAA column names). */
export type AlphaaSheetsExportAccountRow = {
  region: string | null;
  country: string | null;
  /** The country's language set in Strategy (Main project), used when Language 1 is empty. */
  plan_language?: string | null;
  platform: string | null;
  direction: string | null;
  acc_name: string | null;
  acc_bio: string | null;
  acc_url: string | null;
  personal: AlphaaSheetsExportFlag;
  umberlla: AlphaaSheetsExportFlag;
  native: AlphaaSheetsExportFlag;
  blogs: AlphaaSheetsExportFlag;
  golden: AlphaaSheetsExportFlag;
  acc_state: string | null;
  language1: string | null;
  language2: string | null;
  handler_name: string | null;
  acc_username: string | null;
  acc_email: string | null;
  acc_password_hash: string | null;
  acc_mobile: string | null;
  rss: string | null;
  dropbox: string | null;
};

export type SheetsSyncResult = {
  success: boolean;
  message: string;
  count?: number;
  africaCount?: number;
  europeCount?: number;
  /** @deprecated Use europeCount */
  balkanCount?: number;
  asiaCount?: number;
  alphaaCount?: number;
  /** Projects written to a tab of their own, e.g. { US: 734 }. */
  projectCounts?: Record<string, number>;
  /** Projects whose tab (same name) isn't in the spreadsheet yet. */
  missingTabs?: string[];
  /** Accounts whose project has no tab, so they were not written. */
  skippedCount?: number;
};

export type SyncSheetsButtonProps = {
  variant?: "icon" | "button";
  ariaLabel?: string;
  title?: string;
  label?: string;
  /** Reload the page's data after a sync (e.g. Strategy's row counts). */
  refreshAfterSync?: boolean;
};

/** Admin data extract tool — filter Africa/Europe temp + ALPHAA legacy accounts. */
export type AdminExtractRegionFilter =
  | "all"
  | "Africa"
  | "Europe"
  | "Alphaa"
  | "Asia"
  /** A project created in Strategy (its temp_users.region value). */
  | (string & {});

/** A project created in Strategy, as the Extract filters see it. */
export type ExtractProjectOption = {
  region: string;
  name: string;
  countries: string[];
};

export type AdminExtractSpareFilter = "exclude" | "include" | "only";

export type AdminExtractStatusFilter =
  | "active"
  | "all"
  | "archived"
  | "suspended";

/** Roles available on the Extract tool (admin excluded). */
export type AdminExtractRoleFilter =
  | "employee"
  | "team_lead"
  | "manager"
  | "op";

export type AdminExtractFilters = {
  region: AdminExtractRegionFilter;
  countries: string[];
  /** Temp Platform keys and/or AlphaaExtraPlatformKey values. */
  platforms: string[];
  scopes: AccountScope[];
  /** Empty = all extractable roles. */
  roles: AdminExtractRoleFilter[];
  status: AdminExtractStatusFilter;
  spare: AdminExtractSpareFilter;
};

export type AdminExtractRow = {
  id: number;
  source: "temp" | "alphaa";
  region: string | null;
  country: string | null;
  handler_name: string;
  handler_role: AdminExtractRoleFilter | null;
  /** Normalized platform key (temp Platform or Alphaa extra / raw label). */
  platform: string;
  account_scope: AccountScope;
  username: string | null;
  account_name: string;
  account_url: string | null;
  category: string | null;
  status: "active" | "archived" | "suspended";
  is_spare: boolean;
  /** Africa template columns (Excel export). Null on role/user rows. */
  account_email?: string | null;
  account_password?: string | null;
  mobile_number?: string | null;
  language?: string | null;
};

export type AdminExtractBucketCount = {
  key: string;
  label: string;
  count: number;
  /** By platform: how many of `count` are Umbrella (the rest are Personal). */
  umbrella?: number;
};

export type AdminExtractSummary = {
  total: number;
  byRegion: AdminExtractBucketCount[];
  byCountry: AdminExtractBucketCount[];
  byPlatform: AdminExtractBucketCount[];
  byScope: AdminExtractBucketCount[];
  byRole: AdminExtractBucketCount[];
};

export type AdminExtractResult = {
  rows: AdminExtractRow[];
  summary: AdminExtractSummary;
};

export type ExtractToolProps = {
  countries: string[];
  projects: ExtractProjectOption[];
  /** Built-in projects to offer (Operation Managers: only theirs); null = all. */
  builtInRegions: string[] | null;
};

export type ExtractPlatformChip = {
  id: string;
  label: string;
  platforms: string[];
};

export type ExtractFiltersProps = {
  value: AdminExtractFilters;
  countries: string[];
  projects: ExtractProjectOption[];
  builtInRegions: string[] | null;
  onChange: (next: AdminExtractFilters) => void;
  actions?: ReactNode;
};

export type ExtractSummaryProps = {
  summary: AdminExtractSummary | null;
};

export type ExtractPreviewTableProps = {
  rows: AdminExtractRow[];
};

export type ExtractExportButtonProps = {
  rows: AdminExtractRow[];
  disabled?: boolean;
};

export type EmployeeResetPasswordButtonProps = {
  userId: number;
  fullName: string;
  source: "temp" | "alphaa";
};
