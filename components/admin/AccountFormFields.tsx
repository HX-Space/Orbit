"use client";

import { SETUP_CATEGORIES } from "@/lib/setup-options";
import { SHEET_LANGUAGE_OPTIONS } from "@/lib/sheets-validation-values";
import { PLATFORMS, PLATFORM_LABELS, type Platform } from "@/lib/platform-config";
import {
  ALPHAA_EXTRA_PLATFORM_KEYS,
  ALPHAA_EXTRA_PLATFORM_LABELS,
} from "@/lib/alphaa-coverage-platforms";
import { platformUrlPlaceholder } from "@/lib/setup-schema";
import { SetupSelect } from "@/components/setup/SetupSelect";
import { SetupTextField } from "@/components/setup/SetupTextField";
import { AccountHolderSelect } from "@/components/admin/AccountHolderSelect";
import { AccountScopeSelect } from "@/components/admin/AccountScopeSelect";
import {
  accountScopeForPlatform,
  applyAccountScopeToPlatform,
  resolveAccountScope,
} from "@/lib/account-scope";
import type { AccountFormFieldsProps } from "@/types/admin";

const fieldClass =
  "rounded outline-none border border-[var(--color-hairline)] bg-[var(--color-cream-tint)] px-3 py-2.5 text-[15px] font-medium text-[var(--color-ink)] focus-visible:ring-2 focus-visible:ring-[var(--color-emerald)] disabled:cursor-not-allowed disabled:opacity-50";

export function AccountFormFields({
  value,
  fieldErrors,
  platformLocked = false,
  showAccountScope = false,
  hideEmailPassword = false,
  allowMainPlatforms = false,
  mainAccount = false,
  countryLanguage = null,
  holderOptions,
  onChange,
}: AccountFormFieldsProps) {
  const accountScope = resolveAccountScope(value.platform, value.accountScope);

  return (
    <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
      <label className="flex min-w-0 flex-col gap-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--color-muted)]">
        Platform
        <select
          value={value.platform}
          disabled={platformLocked}
          aria-label="Account platform"
          aria-invalid={Boolean(fieldErrors.platform)}
          onChange={(e) => {
            const platform = e.target.value as Platform;
            onChange({
              platform,
              accountScope: accountScopeForPlatform(platform, value.accountScope),
            });
          }}
          className={`cursor-pointer ${fieldClass}`}
        >
          {PLATFORMS.map((platform) => (
            <option key={platform} value={platform}>
              {PLATFORM_LABELS[platform]}
            </option>
          ))}
          {allowMainPlatforms
            ? ALPHAA_EXTRA_PLATFORM_KEYS.map((platform) => (
                <option key={platform} value={platform}>
                  {ALPHAA_EXTRA_PLATFORM_LABELS[platform]}
                </option>
              ))
            : null}
        </select>
      </label>
      {showAccountScope ? (
        <AccountScopeSelect
          value={accountScope}
          onChange={(accountScope) =>
            onChange({
              accountScope,
              platform: applyAccountScopeToPlatform(value.platform, accountScope),
            })
          }
        />
      ) : null}
      <label className="flex min-w-0 flex-col gap-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--color-muted)]">
        Status
        <select
          value={value.status ?? "active"}
          aria-label="Account status"
          onChange={(e) =>
            onChange({
              status: e.target
                .value as NonNullable<AccountFormFieldsProps["value"]["status"]>,
            })
          }
          className={`cursor-pointer ${fieldClass}`}
        >
          <option value="active">Active</option>
          <option value="archived">Temp locked</option>
          <option value="suspended">Suspended</option>
        </select>
      </label>
      {holderOptions && holderOptions.length > 0 ? (
        <AccountHolderSelect
          value={value}
          options={holderOptions}
          error={fieldErrors.accountHolder}
          onChange={onChange}
        />
      ) : (
        <SetupTextField
          label="Account name"
          value={value.accountHolder}
          ariaLabel="Account name"
          error={fieldErrors.accountHolder}
          ariaInvalid={Boolean(fieldErrors.accountHolder)}
          onChange={(accountHolder) => onChange({ accountHolder })}
        />
      )}
      <SetupTextField
        label="Username"
        value={value.username}
        ariaLabel="Account username"
        error={fieldErrors.username}
        ariaInvalid={Boolean(fieldErrors.username)}
        onChange={(username) => onChange({ username })}
      />
      <SetupTextField
        label="Profile URL"
        value={value.url}
        placeholder={platformUrlPlaceholder(value.platform)}
        ariaLabel="Account URL"
        error={fieldErrors.url}
        ariaInvalid={Boolean(fieldErrors.url)}
        onChange={(url) => onChange({ url })}
      />
      <SetupSelect
        id="account-category"
        label="Category"
        value={value.category}
        options={SETUP_CATEGORIES}
        placeholder="Select a category"
        ariaLabel="Account category"
        ariaInvalid={Boolean(fieldErrors.category)}
        error={fieldErrors.category}
        onChange={(category) => onChange({ category })}
      />
      <SetupTextField
        label="Email"
        type="email"
        value={value.email}
        ariaLabel="Account email"
        error={fieldErrors.email}
        ariaInvalid={Boolean(fieldErrors.email)}
        onChange={(email) => onChange({ email })}
      />
      <SetupTextField
        label="Mobile number"
        type="tel"
        value={value.mobileNumber}
        ariaLabel="Account mobile number"
        error={fieldErrors.mobileNumber}
        ariaInvalid={Boolean(fieldErrors.mobileNumber)}
        onChange={(mobileNumber) => onChange({ mobileNumber })}
      />
      <SetupTextField
        label="Account password"
        value={value.accountPassword}
        ariaLabel="Account password"
        autoComplete="off"
        error={fieldErrors.accountPassword}
        ariaInvalid={Boolean(fieldErrors.accountPassword)}
        onChange={(accountPassword) => onChange({ accountPassword })}
      />
      {hideEmailPassword ? null : (
        <SetupTextField
          label="Email password"
          value={value.emailPassword}
          ariaLabel="Email password"
          autoComplete="off"
          error={fieldErrors.emailPassword}
          ariaInvalid={Boolean(fieldErrors.emailPassword)}
          onChange={(emailPassword) => onChange({ emailPassword })}
        />
      )}
      {/* Shown only: the Google Sheet "Region" this account is sent with. */}
      <label className="flex min-w-0 flex-col gap-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--color-muted)]">
        Region
        <input
          type="text"
          value={value.region ?? ""}
          placeholder="Set by the project"
          disabled
          aria-label="Region (set by the project)"
          className={fieldClass}
        />
      </label>
      {/* Google Sheet Language1 / Language2. */}
      {(["language1", "language2"] as const).map((key) => {
        const current = value[key] ?? "";
        const options = SHEET_LANGUAGE_OPTIONS.includes(
          current as (typeof SHEET_LANGUAGE_OPTIONS)[number]
        ) || !current
          ? [...SHEET_LANGUAGE_OPTIONS]
          : [current, ...SHEET_LANGUAGE_OPTIONS];
        const label = key === "language1" ? "Language 1" : "Language 2";
        return (
          <label
            key={key}
            className="flex min-w-0 flex-col gap-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--color-muted)]"
          >
            {label}
            <select
              value={current}
              aria-label={label}
              onChange={(e) => onChange({ [key]: e.target.value })}
              className={`cursor-pointer ${fieldClass}`}
            >
              <option value="">
                {key === "language1" || mainAccount
                  ? countryLanguage || "Country's language"
                  : "None"}
              </option>
              {options.map((language) => (
                <option key={language} value={language}>
                  {language}
                </option>
              ))}
            </select>
          </label>
        );
      })}
      <label className="flex min-w-0 flex-col gap-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--color-muted)] sm:col-span-2">
        Account bio
        <textarea
          value={value.bio ?? ""}
          rows={3}
          maxLength={500}
          aria-label="Account bio"
          aria-invalid={Boolean(fieldErrors.bio)}
          onChange={(e) => onChange({ bio: e.target.value })}
          className={`resize-y normal-case tracking-normal ${fieldClass}`}
        />
        {fieldErrors.bio ? (
          <span className="normal-case tracking-normal text-[12px] font-medium text-[var(--color-coral)]">
            {fieldErrors.bio}
          </span>
        ) : null}
      </label>
    </div>
  );
}
