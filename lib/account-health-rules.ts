import type { AccountHealthIssueKey } from "@/types/account-health";

/** What each problem is called on screen. Plain words, one problem each. */
export const ACCOUNT_HEALTH_LABELS: Record<AccountHealthIssueKey, string> = {
  link_extra: "Link has extra text at the end",
  link_missing: "Link is missing",
  link_wrong_site: "Link is for a different platform",
  link_homepage: "Link opens the home page, not the account",
  link_duplicate: "Duplicated link",
  name_duplicate: "Duplicated account name",
  email_missing: "Email is missing",
  email_invalid: "Email is written wrong",
  email_other_person: "Email used by another employee",
  mobile_missing: "Mobile number is missing",
  mobile_invalid: "Mobile number is wrong",
  mobile_other_person: "Mobile number used by another employee",
  password_missing: "Account password is missing",
  email_password_missing: "Email password is missing",
  category_missing: "Category is missing",
  holder_suspended: "Employee is suspended but the account is active",
};

/** Cleaned by the Monday check itself: nothing to mark. */
export const AUTO_FIXED_ISSUES: AccountHealthIssueKey[] = ["link_extra"];

/** Must be fixed: these can never be marked "not a problem". */
export const MUST_FIX_ISSUES: AccountHealthIssueKey[] = [
  "link_duplicate",
  "email_missing",
  "mobile_missing",
  "mobile_invalid",
];
