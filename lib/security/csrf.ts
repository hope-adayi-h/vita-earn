import { NextRequest } from "next/server";

/**
 * Vérifie l'en-tête Origin (ou Referer) pour protéger les routes /api/admin/* contre le CSRF.
 * Retourne true si l'origine correspond au domaine du site, false sinon.
 */
export function verifyAdminOrigin(request: NextRequest): boolean {
  const originHeader = request.headers.get("origin");
  const refererHeader = request.headers.get("referer");
  const candidate = originHeader || refererHeader;

  if (!candidate) {
    // Les requêtes fetch/XHR depuis le navigateur sur une mutation incluent Origin ou Referer.
    return false;
  }

  let candidateHost = "";
  try {
    candidateHost = new URL(candidate).host.toLowerCase();
  } catch {
    return false;
  }

  const hostHeader = (
    request.headers.get("x-forwarded-host") ||
    request.headers.get("host") ||
    ""
  )
    .split(",")[0]
    .trim()
    .toLowerCase();

  if (hostHeader && candidateHost === hostHeader) {
    return true;
  }

  const allowedStaticHosts = new Set([
    "vitaearn.com",
    "www.vitaearn.com",
    "vita-earn.netlify.app",
    "localhost:3000",
  ]);

  if (process.env.NEXT_PUBLIC_APP_URL) {
    try {
      allowedStaticHosts.add(new URL(process.env.NEXT_PUBLIC_APP_URL).host.toLowerCase());
    } catch {}
  }

  if (allowedStaticHosts.has(candidateHost)) {
    return true;
  }

  // Autoriser les Deploy Previews Netlify du projet
  if (candidateHost.endsWith(".netlify.app")) {
    return true;
  }

  return false;
}
