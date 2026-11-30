import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { AppProvider } from "@/context/AppContext";
import { CurrencyProvider } from "@/context/CurrencyContext";
import { getCurrentUserCurrencyRate } from "@/lib/data/currency-rates-store";
import { createClient } from "@/lib/supabase/server";
import { cookies } from "next/headers";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://vita-earn.netlify.app";
const GOOGLE_VERIFICATION = process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION;

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Vita Earn — Marketplace, Formations & Portefeuille Mobile Money",
    template: "%s | Vita Earn",
  },
  description:
    "Vita Earn est la plateforme de référence en Afrique de l'Ouest : place de marché (produits physiques, services et ressources digitales), formations, emploi et retraits Mobile Money (T-Money, Flooz, MTN, Orange).",
  keywords: [
    "Vita Earn",
    "VitaEarn",
    "vita earn togo",
    "marketplace Togo",
    "acheter et vendre en ligne Afrique de l'Ouest",
    "Mobile Money",
    "T-Money",
    "Flooz",
    "formations en ligne Togo",
    "offres d'emploi Togo",
  ],
  applicationName: "Vita Earn",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    locale: "fr_FR",
    url: SITE_URL,
    siteName: "Vita Earn",
    title: "Vita Earn — Marketplace, Formations & Portefeuille Mobile Money",
    description:
      "Achetez, vendez, formez-vous et gérez vos gains Mobile Money en toute confiance sur Vita Earn.",
  },
  twitter: {
    card: "summary_large_image",
    title: "Vita Earn — Marketplace, Formations & Portefeuille Mobile Money",
    description:
      "Achetez, vendez, formez-vous et gérez vos gains Mobile Money en toute confiance sur Vita Earn.",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  ...(GOOGLE_VERIFICATION
    ? { verification: { google: GOOGLE_VERIFICATION } }
    : {}),
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Récupération de l'utilisateur connecté côté serveur (règle absolue : getUser())
  let currentUser: {
    email?: string | null;
    name?: string | null;
    isActivated?: boolean;
    role?: string;
  } | null = null;

  const cookieStore = cookies();
  const sessionUserCookie = cookieStore.get("vita_session_user")?.value;
  let sessionUser: any = null;
  if (sessionUserCookie) {
    try {
      sessionUser = JSON.parse(sessionUserCookie);
    } catch {
      try {
        sessionUser = JSON.parse(decodeURIComponent(sessionUserCookie));
      } catch {}
    }
  }

  const isActivatedCookie = cookieStore.get("vita_account_activated")?.value === "true";
  const testRole = cookieStore.get("vita_test_role")?.value || sessionUser?.role;
  const testEmail = cookieStore.get("vita_test_email")?.value || sessionUser?.email;
  const testUser = cookieStore.get("vita_test_user")?.value || sessionUser?.username;

  let resolvedName = sessionUser?.username || sessionUser?.fullName || testUser;

  // Si le nom est "Membre", vérifier le dernier compte réel dans vita_accounts
  if (!resolvedName || resolvedName.toLowerCase() === "membre") {
    try {
      const rawAccounts = cookieStore.get("vita_accounts")?.value;
      if (rawAccounts) {
        const accs = JSON.parse(rawAccounts);
        if (Array.isArray(accs) && accs.length > 0) {
          const realAcc = [...accs].reverse().find(
            (a) =>
              a.username &&
              a.username.toLowerCase() !== "membre" &&
              a.username.toLowerCase() !== "admin"
          );
          if (realAcc?.username) {
            resolvedName = realAcc.username;
          }
        }
      }
    } catch {}
  }

  if (sessionUser) {
    currentUser = {
      email: sessionUser.email,
      name: resolvedName || sessionUser.username || sessionUser.fullName,
      isActivated: Boolean(sessionUser.isActivated || isActivatedCookie),
      role: sessionUser.role || "user",
    };
  } else if (testRole) {
    currentUser = {
      email: testEmail || (testRole === "admin" ? "admin@vitaearn.com" : "membre@vitaearn.com"),
      name: resolvedName || (testRole === "admin" ? "Administrateur" : "Membre"),
      isActivated: true,
      role: testRole,
    };
  } else {
    try {
      const rawAccounts = cookieStore.get("vita_accounts")?.value;
      if (rawAccounts) {
        const accs = JSON.parse(rawAccounts);
        if (Array.isArray(accs) && accs.length > 0) {
          const lastAcc =
            [...accs].reverse().find(
              (a) =>
                a.username &&
                a.username.toLowerCase() !== "membre" &&
                a.username.toLowerCase() !== "admin"
            ) || accs[accs.length - 1];

          currentUser = {
            email: lastAcc.email,
            name: lastAcc.username,
            isActivated: Boolean(lastAcc.isActivated || isActivatedCookie),
            role: lastAcc.role || "user",
          };
        }
      }
    } catch {}
  }

  let canAccessSecretAdmin =
    currentUser?.email?.toLowerCase() === "adayiespoir60@gmail.com" ||
    currentUser?.name?.toLowerCase() === "espoir";

  try {
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("is_activated, role, full_name")
        .eq("id", user.id)
        .single();

      if (profile?.role === "admin") {
        canAccessSecretAdmin = true;
      }

      currentUser = {
        email: user.email,
        name: profile?.full_name || sessionUser?.username || user.user_metadata?.username || user.email?.split("@")[0],
        isActivated: Boolean(profile?.is_activated || sessionUser?.isActivated || isActivatedCookie),
        role: profile?.role || testRole || "user",
      };
    }
  } catch {
    // Si l'environnement de dev n'est pas encore configuré avec Supabase, ne pas bloquer l'affichage
  }

  const userCurrencyRate = await getCurrentUserCurrencyRate();

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        name: "Vita Earn",
        alternateName: ["VitaEarn", "Vita Earn Togo"],
        url: SITE_URL,
        inLanguage: "fr",
        potentialAction: {
          "@type": "SearchAction",
          target: `${SITE_URL}/marche?q={search_term_string}`,
          "query-input": "required name=search_term_string",
        },
      },
      {
        "@type": "Organization",
        name: "Vita Earn",
        url: SITE_URL,
      },
    ],
  };

  return (
    <html lang="fr" className={inter.variable}>
      <body className="min-h-screen flex flex-col bg-vita-surface text-vita-text antialiased">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        <AppProvider>
          <CurrencyProvider initialRateInfo={userCurrencyRate}>
            <Navbar user={currentUser} canAccessSecretAdmin={canAccessSecretAdmin} />
            <main className="flex-1 w-full max-w-5xl mx-auto px-4 py-6 sm:py-8">
              {children}
            </main>
            <Footer />
          </CurrencyProvider>
        </AppProvider>
      </body>
    </html>
  );
}
