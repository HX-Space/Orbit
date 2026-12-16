import type {
  AdminSocialAccountInput,
  AdminSocialAccountListItem,
} from "@/types/admin";
import type { ManagerAccountListItem } from "@/types/manager";
import { accountScopeForPlatform } from "@/lib/account-scope";
import { PLATFORMS, type Platform } from "@/lib/platform-config";
import { ALPHAA_EXTRA_PLATFORM_KEYS } from "@/lib/alphaa-coverage-platforms";

function asPlatform(value: string): Platform {
  // Keep Main platforms (YouTube, Threads, …) as they are, so an edit never turns them into X.
  return (PLATFORMS as readonly string[]).includes(value) ||
    (ALPHAA_EXTRA_PLATFORM_KEYS as readonly string[]).includes(value)
    ? (value as Platform)
    : "x";
}

export function emptyAdminSocialAccountInput(
  holderName: string
): AdminSocialAccountInput {
  return {
    platform: "x",
    accountHolder: holderName,
    url: "",
    category: "",
    username: "",
    email: "",
    accountPassword: "",
    emailPassword: "",
    mobileNumber: "",
    status: "active",
    accountScope: "personal",
    bio: "",
    language1: "",
    language2: "",
  };
}

export function adminSocialAccountToInput(
  account: AdminSocialAccountListItem,
  holderName = ""
): AdminSocialAccountInput {
  return {
    platform: asPlatform(account.platform),
    // Not shown in the form: kept as saved, else the holder's name.
    accountHolder: account.account_handle?.trim() || holderName,
    url: account.account_url ?? "",
    category: account.category ?? "",
    username: account.username ?? "",
    email: account.account_email ?? "",
    accountPassword: account.account_password ?? "",
    emailPassword: account.email_password ?? "",
    mobileNumber: account.mobile_number ?? "",
    status: account.status,
    accountScope: accountScopeForPlatform(
      asPlatform(account.platform),
      account.account_scope
    ),
    bio: account.bio ?? "",
    language1: account.language1 ?? "",
    language2: account.language2 ?? "",
    region: account.sheet_region,
  };
}

export function managerAccountToInput(
  account: ManagerAccountListItem,
  holderId: number,
  holderName: string
): AdminSocialAccountInput {
  return {
    platform: account.platform,
    accountHolder: account.account_handle?.trim() || holderName,
    holderUserId: holderId,
    url: account.account_url ?? "",
    category: account.category ?? "",
    username: account.username ?? "",
    email: account.account_email ?? "",
    accountPassword: account.account_password ?? "",
    emailPassword: account.email_password ?? "",
    mobileNumber: account.mobile_number ?? "",
    status: account.status,
    accountScope: accountScopeForPlatform(account.platform, account.account_scope),
    bio: account.bio ?? "",
    language1: account.language1 ?? "",
    language2: account.language2 ?? "",
    region: account.sheet_region,
  };
}
