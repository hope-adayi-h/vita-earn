import { cookies } from "next/headers";
import { getActiveMarketplaceProducts, type StoredProduct } from "@/lib/data/products-store";
import { createClient } from "@/lib/supabase/server";
import { MarketplaceClient } from "./MarketplaceClient";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Place de Marché — Vita Earn",
  description:
    "Découvrez et achetez des produits physiques, services et ressources digitales certifiés au Togo et en Afrique de l'Ouest.",
};

export default async function MarchePage() {
  const cookieStore = cookies();
  const sessionUserCookie = cookieStore.get("vita_session_user")?.value;
  let sessionUser: { isActivated?: boolean } | null = null;
  if (sessionUserCookie) {
    try {
      sessionUser = JSON.parse(sessionUserCookie);
    } catch {
      try {
        sessionUser = JSON.parse(decodeURIComponent(sessionUserCookie));
      } catch {}
    }
  }

  const adminUnlocked = cookieStore.get("vita_admin_unlocked")?.value;
  const isActivatedCookie = cookieStore.get("vita_account_activated")?.value === "true";

  let isLoggedIn = Boolean(
    sessionUser ||
      adminUnlocked ||
      cookieStore.get("vita_test_user")?.value ||
      cookieStore.get("vita_test_email")?.value
  );
  let isActivated = Boolean(isActivatedCookie || adminUnlocked || sessionUser?.isActivated);

  // Vérification Supabase Auth si disponible
  if (!isActivated || !isLoggedIn) {
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        isLoggedIn = true;
        const { data: profile } = await supabase
          .from("profiles")
          .select("is_activated")
          .eq("id", user.id)
          .maybeSingle();
        if (profile?.is_activated) {
          isActivated = true;
        }
      }
    } catch {}
  }

  const rawProducts = await getActiveMarketplaceProducts();

  // RÈGLE STRICTE : Les informations du vendeur (nom, localisation, téléphone, lien digital)
  // ne sont JAMAIS envoyées au client si le compte n'est pas activé.
  const products: StoredProduct[] = isActivated
    ? rawProducts
    : rawProducts.map((p) => ({
        ...p,
        sellerUsername: "",
        sellerLocation: "",
        sellerPhone: "",
        digitalLink: undefined,
      }));

  return (
    <MarketplaceClient
      initialProducts={products}
      isActivated={isActivated}
      isLoggedIn={isLoggedIn}
    />
  );
}
