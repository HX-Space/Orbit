/**
 * One clean form for account links, used when a link is saved (import, account
 * form, setup) and by the Monday data-health job for links saved before.
 *
 * X / Facebook / Instagram / TikTok links only (Main's YouTube, Threads, … links
 * are left as typed, apart from spaces):
 * - https, lower case, no "#…", no trailing "/"
 * - no "?…" share/tracking parameters (igsh, mibextid, s, t, lang, …), except the
 *   id of a Facebook profile.php?id=123 link, which is the profile itself
 * - twitter.com → x.com, m. / mobile. prefix dropped; www. is kept
 */

const CORE = new Set(["x", "facebook_personal", "facebook_umbrella", "instagram", "tiktok"]);

export function cleanAccountUrl(platform: string, value: string | null | undefined): string {
  let raw = (value ?? "").trim();
  if (!raw || !CORE.has(platform)) return raw;
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(raw)) raw = `https://${raw.replace(/^\/+/, "")}`;

  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return raw;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return raw;

  let host = url.hostname.toLowerCase().replace(/^(m|mobile)\./, "");
  if (/^(www\.)?twitter\.com$/.test(host)) host = "x.com";

  const path = decodeSafe(url.pathname).replace(/\/+$/, "").toLowerCase();
  const id = path.endsWith("/profile.php") ? url.searchParams.get("id")?.trim() : "";
  const search = id ? `?id=${encodeURIComponent(id)}` : "";
  return `https://${host}${path}${search}`;
}

function decodeSafe(path: string) {
  try {
    return decodeURI(path);
  } catch {
    return path;
  }
}

/** Two links are the same account when their clean forms match (www. ignored). */
export function accountLinkKey(platform: string, value: string | null | undefined): string {
  return cleanAccountUrl(platform, value)
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/\/+$/, "");
}
