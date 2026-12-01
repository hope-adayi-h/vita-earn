import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";

// -------------------------------------------------------------------------
// Helpers maintenance (inlinés ici pour éviter une importation server-only
// qui n'est pas supportée dans les Edge / Node middleware Next.js)
// -------------------------------------------------------------------------
async function getMaintenanceState(request: NextRequest): Promise<{
  isActive: boolean;
  bypassUserIds: string[];
}> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key || url.includes("placeholder"))
    return { isActive: false, bypassUserIds: [] };

  try {
    const supabase = createClient(url, key, { auth: { persistSession: false } });
    const { data } = await supabase
      .from("maintenance_settings")
      .select("is_active,reopening_at,bypass_user_ids")
      .eq("id", 1)
      .single();

    if (!data || !data.is_active) return { isActive: false, bypassUserIds: [] };

    // Auto-reopen si la date est dépassée (uniquement si date valide)
    if (data.reopening_at) {
      const reopeningDate = new Date(data.reopening_at);
      if (!Number.isNaN(reopeningDate.getTime()) && reopeningDate <= new Date()) {
        // Désactiver silencieusement (best-effort)
        supabase
          .from("maintenance_settings")
          .update({ is_active: false })
          .eq("id", 1)
          .then(() => {});
        return { isActive: false, bypassUserIds: [] };
      }
    }

    return {
      isActive: true,
      bypassUserIds: Array.isArray(data.bypass_user_ids)
        ? data.bypass_user_ids
        : [],
    };
  } catch {
    return { isActive: false, bypassUserIds: [] };
  }
}

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  const path = request.nextUrl.pathname;

  // 1. Routes publiques exemptées (API, ressources statiques)
  // /api/webhooks/saspay est TOUJOURS passé directement (jamais bloqué par la maintenance)
  if (
    path.startsWith("/api/") ||
    path.startsWith("/_next/") ||
    path.startsWith("/images/") ||
    path === "/favicon.ico" ||
    path === "/google0324c46f37289f7c.html" ||
    path === "/sitemap.xml" ||
    path === "/robots.txt" ||
    /\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|woff|woff2|json)$/i.test(path)
  ) {
    return NextResponse.next();
  }

  // 1b. Toujours autoriser les Server Actions Next.js sans redirection
  const isServerAction = request.headers.has("next-action");
  if (isServerAction) {
    return response;
  }

  // =========================================================================
  // GESTION PRIORITAIRE DES LIENS DE PARRAINAGE (/register/:username ou /register)
  // =========================================================================
  if (path.startsWith("/register/") || path === "/register") {
    let sponsorName = "";

    if (path.startsWith("/register/")) {
      const raw = path.replace("/register/", "").split("/")[0].trim();
      if (raw) {
        sponsorName = decodeURIComponent(raw).replace(/^@/, "").trim();
      }
    }

    if (!sponsorName && path === "/register") {
      const refParam =
        request.nextUrl.searchParams.get("sponsor") ||
        request.nextUrl.searchParams.get("ref") ||
        request.nextUrl.searchParams.get("upline");
      if (refParam) {
        sponsorName = refParam.replace(/^@/, "").trim();
      }
    }

    const registerUrl = new URL("/auth/register", request.url);
    if (sponsorName) {
      registerUrl.searchParams.set("sponsor", sponsorName);
    }

    const redirectRes = NextResponse.redirect(registerUrl);
    if (sponsorName) {
      redirectRes.cookies.set("vita_pending_sponsor", sponsorName, {
        path: "/",
        maxAge: 60 * 60 * 24 * 30, // Mémorisé 30 jours
        sameSite: "lax",
      });
    }
    return redirectRes;
  }

  // 1c. Routes publiques d'authentification et d'inscription (et page maintenance)
  const isAuthPath =
    path === "/maintenance" ||
    path.startsWith("/auth/") ||
    path.startsWith("/register") ||
    path === "/activation" ||
    path.startsWith("/marche");

  // Rétention du parrain sur /auth/register
  if (path === "/auth/register") {
    const urlSponsor =
      request.nextUrl.searchParams.get("sponsor") ||
      request.nextUrl.searchParams.get("ref") ||
      request.nextUrl.searchParams.get("upline");

    if (urlSponsor) {
      const clean = urlSponsor.replace(/^@/, "").trim();
      response.cookies.set("vita_pending_sponsor", clean, {
        path: "/",
        maxAge: 60 * 60 * 24 * 30,
        sameSite: "lax",
      });
    } else {
      // Si l'URL n'a pas de parrain mais que le cookie mémorisé existe, le réinjecter
      const savedSponsor = request.cookies.get("vita_pending_sponsor")?.value;
      if (savedSponsor) {
        const withSponsorUrl = new URL("/auth/register", request.url);
        withSponsorUrl.searchParams.set("sponsor", savedSponsor);
        return NextResponse.redirect(withSponsorUrl);
      }
    }
  }

  // 2. Vérification rapide et optimisée de la session utilisateur
  let isAuthenticated = false;
  let sessionUserObj: any = null;

  // Optimisation P0 : Vérification instantanée des cookies locaux sans appel réseau bloquant
  const sessionUserCookie = request.cookies.get("vita_session_user")?.value;
  if (sessionUserCookie) {
    try {
      sessionUserObj = JSON.parse(sessionUserCookie);
      if (sessionUserObj?.id || sessionUserObj?.username || sessionUserObj?.email) {
        isAuthenticated = true;
      }
    } catch {
      try {
        sessionUserObj = JSON.parse(decodeURIComponent(sessionUserCookie));
        if (sessionUserObj?.id || sessionUserObj?.username || sessionUserObj?.email) {
          isAuthenticated = true;
        }
      } catch {}
    }
  }

  const testUser = request.cookies.get("vita_test_user")?.value;
  const testEmail = request.cookies.get("vita_test_email")?.value;
  const testRole = request.cookies.get("vita_test_role")?.value;
  const adminUnlockCookie = request.cookies.get("vita_admin_unlocked")?.value;
  const isAccountActivated = request.cookies.get("vita_account_activated")?.value === "true";

  if (testUser || testEmail || testRole || adminUnlockCookie || isAccountActivated) {
    isAuthenticated = true;
  }

  let isLoggedOut = request.cookies.get("vita_logged_out")?.value === "true";
  if (sessionUserCookie || testUser || testEmail || testRole || isAccountActivated) {
    isLoggedOut = false;
  }

  // Restauration de session depuis le coffre persistant vita_accounts (365 jours) si pas de déconnexion volontaire
  const rawAccounts = !isLoggedOut ? request.cookies.get("vita_accounts")?.value : null;
  if (rawAccounts) {
    try {
      const parsedAccounts = JSON.parse(rawAccounts);
      if (Array.isArray(parsedAccounts) && parsedAccounts.length > 0) {
        const latest = parsedAccounts[parsedAccounts.length - 1];
        if (latest?.id || latest?.username || latest?.email) {
          isAuthenticated = true;
          if (!sessionUserObj) {
            sessionUserObj = latest;
          }
          // Si vita_session_user est manquant, le restaurer immédiatement
          if (!sessionUserCookie) {
            response.cookies.set("vita_session_user", JSON.stringify(latest), {
              path: "/",
              httpOnly: true,
              secure: process.env.NODE_ENV === "production",
              sameSite: "lax",
              maxAge: 60 * 60 * 24 * 30,
            });
          }
          if (!testUser && latest.username) {
            response.cookies.set("vita_test_user", latest.username, {
              path: "/",
              httpOnly: true,
              secure: process.env.NODE_ENV === "production",
              sameSite: "lax",
              maxAge: 60 * 60 * 24 * 30,
            });
          }
          if (!testRole && latest.role) {
            response.cookies.set("vita_test_role", latest.role, {
              path: "/",
              httpOnly: true,
              secure: process.env.NODE_ENV === "production",
              sameSite: "lax",
              maxAge: 60 * 60 * 24 * 30,
            });
          }
        }
      }
    } catch {}
  }

  // Vérifier s'il y a un cookie de session Supabase officiel (sb-*-auth-token, y compris chunked .0, .1)
  const allCookies = request.cookies.getAll();
  const hasSupabaseAuthCookie = allCookies.some(
    (c) => c.name.startsWith("sb-") && c.name.includes("auth-token")
  );

  // Si un cookie Supabase officiel existe et qu'on n'a pas encore vita_session_user, synchroniser la session
  // (Évite un appel réseau Supabase Auth bloquant à chaque navigation quand le cookie local est déjà présent)
  if (hasSupabaseAuthCookie && !sessionUserCookie) {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    if (
      supabaseUrl &&
      !supabaseUrl.includes("placeholder") &&
      supabaseAnonKey &&
      !supabaseAnonKey.includes("placeholder")
    ) {
      try {
        const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
          cookies: {
            getAll() {
              return request.cookies.getAll();
            },
            setAll(cookiesToSet: Array<{ name: string; value: string; options?: CookieOptions }>) {
              cookiesToSet.forEach(({ name, value }) =>
                request.cookies.set(name, value)
              );
              cookiesToSet.forEach(({ name, value, options }) =>
                response.cookies.set(name, value, options)
              );
            },
          },
        });

        const {
          data: { user },
        } = await supabase.auth.getUser();

        if (user) {
          isAuthenticated = true;
          if (!sessionUserCookie) {
            const rawName =
              (user.user_metadata?.username as string) ||
              (user.user_metadata?.full_name as string) ||
              (user.email ? user.email.split("@")[0] : "Membre");
            const isUserActuallyActivated = Boolean(
              user.user_metadata?.is_activated ||
              request.cookies.get("vita_account_activated")?.value === "true"
            );
            const healedUser = {
              id: user.id,
              username: rawName,
              fullName: rawName,
              email: user.email || "",
              role: (user.user_metadata?.role as string) || "user",
              isActivated: isUserActuallyActivated,
            };
            sessionUserObj = healedUser;
            response.cookies.set("vita_session_user", JSON.stringify(healedUser), {
              path: "/",
              httpOnly: true,
              secure: process.env.NODE_ENV === "production",
              sameSite: "lax",
              maxAge: 60 * 60 * 24 * 30,
            });
            response.cookies.set("vita_test_user", rawName, {
              path: "/",
              httpOnly: true,
              secure: process.env.NODE_ENV === "production",
              sameSite: "lax",
              maxAge: 60 * 60 * 24 * 30,
            });
          }
        }
      } catch {
        // Échec fermé
      }
    }
  }

  // Détection du rôle administrateur
  const isAdminUser =
    testRole === "admin" ||
    Boolean(adminUnlockCookie) ||
    sessionUserObj?.role === "admin" ||
    sessionUserObj?.username?.toLowerCase() === "espoir" ||
    sessionUserObj?.email === "adayiespoir60@gmail.com" ||
    testUser?.toLowerCase() === "espoir";

  // Détection du statut d'activation effectif
  const isUserActivated =
    isAdminUser ||
    Boolean(sessionUserObj?.isActivated) ||
    Boolean(isAccountActivated);

  // =========================================================================
  // VÉRIFICATION MAINTENANCE (après détection du rôle, avant auth checks)
  // Seuls /maintenance, /admin/lock, les admins et les comptes exemptés passent.
  // Toute autre route (y compris /auth/login, /auth/register, /register/...)
  // redirige vers /maintenance quand la maintenance est active.
  // =========================================================================
  const isMaintenanceExemptRoute =
    path === "/maintenance" ||
    path === "/admin/lock" ||
    (path === "/auth/login" &&
      request.nextUrl.searchParams.get("acces") === "admin");

  if (!isMaintenanceExemptRoute && !isAdminUser) {
    const currentUserId = sessionUserObj?.id as string | undefined;
    try {
      const maintenance = await getMaintenanceState(request);
      if (maintenance.isActive) {
        const isBypassed =
          Boolean(currentUserId) &&
          maintenance.bypassUserIds.includes(currentUserId as string);

        if (!isBypassed) {
          return NextResponse.redirect(new URL("/maintenance", request.url));
        }
      }
    } catch {
      // Si la lecture échoue, le site reste ouvert
    }
  }

  // RÈGLE P0 : Masquer /admin et /admin/* aux utilisateurs non-admin (redirection neutre)
  // Pour les admins, /admin/lock reste accessible jusqu'au déverrouillage
  if (path.startsWith("/admin")) {
    if (!isAdminUser) {
      return NextResponse.redirect(new URL("/", request.url));
    }
    if (path !== "/admin/lock" && !adminUnlockCookie) {
      const lockUrl = new URL("/admin/lock", request.url);
      return NextResponse.redirect(lockUrl);
    }
  }

  // 3. Si l'utilisateur n'est PAS connecté et tente d'accéder à une page protégée
  // (Tableau de bord /, Portefeuille, Vendre, Profil, Tâches, etc.)
  if (!isAuthenticated && !isAuthPath) {
    // Le sas admin est toujours accessible directement
    if (path === "/admin/lock") {
      return response;
    }
    const redirectUrl = new URL("/auth/login", request.url);
    if (path !== "/") {
      redirectUrl.searchParams.set("redirect", path);
    }
    return NextResponse.redirect(redirectUrl);
  }

  // 3b. RÈGLE STRICTE P0 : Verrouillage absolu du tableau de bord et des sections membres
  // pour tout utilisateur non activé. Redirection obligatoire vers /activation.
  if (isAuthenticated && !isAdminUser && !isUserActivated) {
    const isAllowedForUnactivated =
      path === "/maintenance" ||
      path === "/activation" ||
      path.startsWith("/activation/") ||
      path.startsWith("/auth/") ||
      path === "/auth/logout" ||
      path.startsWith("/marche");

    if (!isAllowedForUnactivated) {
      return NextResponse.redirect(new URL("/activation", request.url));
    }
  }

  // 4. Si l'utilisateur EST déjà connecté et visite /auth/login
  if (isAuthenticated && path === "/auth/login") {
    if (!isUserActivated && !isAdminUser) {
      // Permettre d'accéder au formulaire de connexion pour pouvoir se connecter à un autre compte
      return response;
    }
    const redirectParam = request.nextUrl.searchParams.get("redirect");
    if (
      redirectParam &&
      redirectParam.startsWith("/") &&
      redirectParam !== "/auth/login" &&
      redirectParam !== "/auth/register"
    ) {
      return NextResponse.redirect(new URL(redirectParam, request.url));
    }
    return NextResponse.redirect(new URL("/", request.url));
  }

  if (isAuthenticated && path === "/auth/register" && !request.nextUrl.searchParams.has("sponsor")) {
    if (!isUserActivated && !isAdminUser) {
      return NextResponse.redirect(new URL("/activation", request.url));
    }
    return NextResponse.redirect(new URL("/", request.url));
  }

  return response;
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - public assets (.png, .jpg, .webp, .svg, etc.)
     */
    "/((?!_next/static|_next/image|favicon.ico|api/|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
