/**
 * The public address of the web app, for metadata, Open Graph images, the
 * sitemap and robots.txt. Set NEXT_PUBLIC_SITE_URL in production; on Vercel the
 * production domain is used when it is not set.
 */
export function siteUrl(): URL {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL;
  if (explicit) return new URL(explicit);
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (vercel) return new URL(`https://${vercel}`);
  return new URL("http://localhost:3001");
}

export const siteName = "Otto";
export const siteTitle = "Otto · Every gram of gold, signed by both sides";
export const siteDescription =
  "Gold moves on trust. Otto makes it signed: every gram handed between a jeweller, a workshop and a karigar is photographed on the scale, checked by code and confirmed by both sides in their own language.";
