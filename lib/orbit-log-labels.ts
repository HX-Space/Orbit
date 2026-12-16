import type { OrbitLogAction, OrbitLogResource } from "@/types/logs";

/** Activity log: what each action and area is called on screen. */
export const ORBIT_LOG_ACTION_LABELS: Record<OrbitLogAction, string> = {
  sign_in: "Sign in",
  sign_out: "Sign out",
  password_change: "Password",
  create: "Create",
  update: "Update",
  delete: "Delete",
  import: "Import",
  approve: "Approve",
  reject: "Reject",
  submit: "Submit",
  sync: "Sync",
  spare: "Spare",
  fit_to_plan: "Fit to plan",
  strategy: "Strategy",
  view_as: "View as",
  check: "Check",
};

export const ORBIT_LOG_RESOURCE_LABELS: Record<OrbitLogResource, string> = {
  auth: "Sign-in",
  employee: "Employee",
  account: "Account",
  submission: "Submission",
  qc: "QC review",
  setup: "Setup",
  sheets: "Google Sheets",
  strategy: "Strategy",
  coverage: "Coverage",
  data_health: "Data health",
};
