export type Role =
  | "employee"
  | "team_lead"
  | "admin"
  | "manager"
  | "op"
  | "hoo";

export type EmploymentStatus = "active" | "on_hold" | "deactivated";

export type Platform =
  | "x"
  | "facebook_personal"
  | "facebook_umbrella"
  | "instagram"
  | "tiktok";

export type AccountScope = "personal" | "umbrella";

export type TempUser = {
  id: number;
  full_name: string;
  email: string;
  password_hash: string;
  role: Role;
  phone: string | null;
  is_active: boolean;
  employee_code: string | null;
  employment_status: EmploymentStatus;

  hire_date: string;

  current_level: number;

  team_lead_id: number | null;
  manager_id: number | null;
  op_id: number | null;

  target_x_count: number;
  target_facebook_personal_count: number;
  target_facebook_umbrella_count: number;
  target_instagram_count: number;
  target_tiktok_count: number;

  region: string;
  country: string | null;
  /** Strategy project slug for Operation Managers (scoped admin views). */
  op_project_slug?: string | null;
  language: string | null;
  setup_needs_review: boolean;

  created_at: string;
  updated_at: string;
};

export type TempSocialMediaAccount = {
  id: number;
  user_id: number;

  platform: Platform;
  account_name: string;
  account_handle: string | null;
  account_url: string | null;

  starting_followers: number;
  current_followers: number;

  category: string | null;
  username: string | null;
  account_email: string | null;
  account_password: string | null;
  email_password: string | null;
  mobile_number: string | null;

  account_scope: AccountScope;

  status: "active" | "archived" | "suspended";
  is_spare: boolean;
  /** Shared employees: the project / country this account counts for (NULL = holder's). */
  assigned_region?: string | null;
  assigned_country?: string | null;
  /** Account bio (Google Sheet "Account Bio"). */
  bio?: string | null;
  /** Google Sheet Language1 / Language2. */
  language1?: string | null;
  language2?: string | null;
  /** Main accounts: the Google Sheet "Region" value. */
  geo_region?: string | null;

  created_at: string;
  updated_at: string;
};

export type TempGrowth = {
  id: number;
  user_id: number;
  social_media_account_id: number;

  submission_date: string;

  followers: number;
  posts: number;
  retweets_with_content: number;
  replies: number;
  reels: number;
  notes: string | null;

  target_followers: number;
  target_posts: number;
  target_retweets_with_content: number;
  target_replies: number;
  target_reels: number;

  is_auto_reset: boolean;
  submitted_at: string | null;

  qc_status:
    | "pending"
    | "approved"
    | "rejected_with_deduction"
    | "rejected_no_deduction";
  qc_decision_amount: string;
  qc_comment: string | null;
  qc_reviewed_by: number | null;
  qc_reviewed_at: string | null;

  created_at: string;
  updated_at: string;
};

