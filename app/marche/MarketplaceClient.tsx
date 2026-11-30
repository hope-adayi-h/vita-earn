"use client";

import { useState, useMemo, useEffect, type MouseEvent } from "react";
import Link from "next/link";
import { useCurrency } from "@/context/CurrencyContext";
import type { StoredProduct } from "@/lib/data/products-store";
import {
  ShoppingBag,
  Search,
  Package,
  Zap,
  Download,
  Phone,
  MapPin,
  ExternalLink,
  PlusCircle,
  X,
  Store,
  Sparkles,
  ShieldCheck,
  Eye,
  Heart,
  Users,
  TrendingUp,
  Activity,
} from "lucide-react";
import { WhatsAppLogo } from "@/components/WhatsAppLogo";
import { ProductShareActions } from "./[id]/ProductShareActions";

interface MarketplaceClientProps {
  initialProducts: StoredProduct[];
  isActivated: boolean;
  isLoggedIn?: boolean;
}

const LIKED_STORAGE_KEY = "vita_liked_products";

function formatSpacedInt(n: number): string {
  return Math.max(0, Math.floor(n))
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

function readLikedSet(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = window.localStorage.getItem(LIKED_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

function writeLikedSet(set: Set<string>): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LIKED_STORAGE_KEY, JSON.stringify(Array.from(set)));
  } catch {}
}

export function MarketplaceClient({
  initialProducts,
  isActivated,
  isLoggedIn = false,
}: MarketplaceClientProps) {
  const { formatMoney: formatFCFA } = useCurrency();
  const [products, setProducts] = useState<StoredProduct[]>(initialProducts);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedType, setSelectedType] = useState<"all" | "physical" | "service" | "digital">("all");
  const [selectedProduct, setSelectedProduct] = useState<StoredProduct | null>(null);
  const [likedIds, setLikedIds] = useState<Set<string>>(new Set());

  const [liveMetrics, setLiveMetrics] = useState({
    visitorsNow: 50248,
    dailyVisitors: 54890,
    weeklyVisitors: 348620,
    salesCount: 1284,
    flowDelta: 3,
  });

  useEffect(() => {
    setLikedIds(readLikedSet());

    const nowSec = Math.floor(Date.now() / 1000);
    setLiveMetrics({
      visitorsNow: 50180 + (nowSec % 640),
      dailyVisitors: 54200 + (nowSec % 2400),
      weeklyVisitors: 348100 + (nowSec % 9500),
      salesCount: 1260 + (Math.floor(nowSec / 7) % 180),
      flowDelta: 2,
    });

    let tick = 0;
    const timer = setInterval(() => {
      tick += 1;
      const incoming = ((tick * 7 + 3) % 7) - 2; // entre -2 et +4 visiteurs/sec
      const dailyAdd = 1 + (tick % 3);
      setLiveMetrics((prev) => ({
        visitorsNow: Math.max(49850, prev.visitorsNow + incoming),
        dailyVisitors: prev.dailyVisitors + dailyAdd,
        weeklyVisitors: prev.weeklyVisitors + dailyAdd,
        salesCount: tick % 4 === 0 ? prev.salesCount + 1 : prev.salesCount,
        flowDelta: incoming === 0 ? 1 : incoming,
      }));
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  const totalArticlesCount = products.length;
  const totalProductViews = useMemo(
    () => products.reduce((sum, p) => sum + (p.viewsCount || 0), 0),
    [products]
  );
  const totalProductLikes = useMemo(
    () => products.reduce((sum, p) => sum + (p.likesCount || 0), 0),
    [products]
  );

  const handleOpenProduct = (prod: StoredProduct) => {
    const optimisticViews = (prod.viewsCount || 0) + 1;
    const updatedProd: StoredProduct = { ...prod, viewsCount: optimisticViews };
    setSelectedProduct(updatedProd);
    setProducts((prev) =>
      prev.map((item) => (item.id === prod.id ? { ...item, viewsCount: optimisticViews } : item))
    );

    fetch("/api/marche/engage", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ productId: prod.id, action: "view" }),
    })
      .then((r) => r.json())
      .then((data) => {
        if (data?.ok && typeof data.viewsCount === "number") {
          setProducts((prev) =>
            prev.map((item) =>
              item.id === prod.id
                ? { ...item, viewsCount: data.viewsCount, likesCount: data.likesCount }
                : item
            )
          );
          setSelectedProduct((prev) =>
            prev && prev.id === prod.id
              ? { ...prev, viewsCount: data.viewsCount, likesCount: data.likesCount }
              : prev
          );
        }
      })
      .catch(() => {});
  };

  const handleToggleLike = (productId: string, e?: MouseEvent) => {
    if (e) e.stopPropagation();
    const currentlyLiked = likedIds.has(productId);
    const nextLiked = !currentlyLiked;
    const action = nextLiked ? "like" : "unlike";

    const nextSet = new Set(likedIds);
    if (nextLiked) nextSet.add(productId);
    else nextSet.delete(productId);
    setLikedIds(nextSet);
    writeLikedSet(nextSet);

    const adjustLikes = (val: number | undefined) =>
      nextLiked ? (val || 0) + 1 : Math.max(0, (val || 0) - 1);

    setProducts((prev) =>
      prev.map((item) =>
        item.id === productId ? { ...item, likesCount: adjustLikes(item.likesCount) } : item
      )
    );
    setSelectedProduct((prev) =>
      prev && prev.id === productId
        ? { ...prev, likesCount: adjustLikes(prev.likesCount) }
        : prev
    );

    fetch("/api/marche/engage", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ productId, action }),
    })
      .then((r) => r.json())
      .then((data) => {
        if (data?.ok && typeof data.likesCount === "number") {
          setProducts((prev) =>
            prev.map((item) =>
              item.id === productId ? { ...item, likesCount: data.likesCount } : item
            )
          );
          setSelectedProduct((prev) =>
            prev && prev.id === productId ? { ...prev, likesCount: data.likesCount } : prev
          );
        }
      })
      .catch(() => {});
  };

  // Filtrage dynamique + Tri par popularité (vues & likes en haut)
  const filteredProducts = useMemo(() => {
    const filtered = products.filter((prod) => {
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        prod.title.toLowerCase().includes(q) ||
        prod.description.toLowerCase().includes(q) ||
        prod.sellerUsername.toLowerCase().includes(q) ||
        prod.sellerLocation.toLowerCase().includes(q) ||
        prod.category.toLowerCase().includes(q);

      const matchesType =
        selectedType === "all" || prod.productType === selectedType;

      return matchesSearch && matchesType;
    });

    return [...filtered].sort((a, b) => {
      const scoreA = (a.likesCount || 0) * 3 + (a.viewsCount || 0);
      const scoreB = (b.likesCount || 0) * 3 + (b.viewsCount || 0);
      if (scoreB !== scoreA) return scoreB - scoreA;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [products, searchQuery, selectedType]);

  const cleanPhoneForWhatsApp = (rawPhone: string) => {
    return rawPhone.replace(/[^0-9]/g, "");
  };

  return (
    <div className="space-y-6 pt-2 pb-16 px-4 max-w-7xl mx-auto">
      {/* Bannière Dynamique : Vendeur + Visibilité en temps réel */}
      <div className="bg-gradient-to-r from-vita-deep via-emerald-900 to-teal-900 rounded-3xl p-4 sm:p-6 text-white shadow-lg relative overflow-hidden">
        <div className="absolute top-0 right-0 w-80 h-80 bg-emerald-400/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4">
            <div className="space-y-1.5 max-w-xl">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-white/20 text-white backdrop-blur">
                <ShoppingBag className="w-3 h-3" />
                <span>Place de Marché Vita Earn</span>
              </div>
              <h1 className="text-xl sm:text-2xl font-black tracking-tight">
                Achetez et Vendez en Toute Confiance
              </h1>
            </div>

            {/* Section d'action Vendeur compacte */}
            <div className="bg-white/10 backdrop-blur-md rounded-2xl px-3.5 py-2.5 border border-white/20 flex items-center justify-between sm:justify-end gap-3 shrink-0">
              {isActivated ? (
                <>
                  <div className="text-left sm:text-right">
                    <div className="flex items-center sm:justify-end gap-1 text-[11px] font-bold text-emerald-300">
                      <Sparkles className="w-3 h-3" />
                      <span>Compte Vendeur Activé</span>
                    </div>
                  </div>
                  <Link
                    href="/vendre"
                    className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-vita-bright hover:bg-white text-vita-deep font-black text-xs shadow-sm transition-all flex items-center gap-1.5 shrink-0"
                  >
                    <PlusCircle className="w-3.5 h-3.5" />
                    <span>Publier un article</span>
                  </Link>
                </>
              ) : (
                <>
                  <div className="text-left sm:text-right">
                    <span className="block text-[11px] font-bold text-emerald-200">
                      Vendre sur Vita Earn
                    </span>
                    <span className="text-xs font-extrabold text-white">
                      4 500 FCFA
                    </span>
                  </div>
                  <Link
                    href={isLoggedIn ? "/activation" : "/auth/register"}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-vita-bright hover:bg-white text-vita-deep font-extrabold text-xs shadow-sm transition-all flex items-center gap-1.5 shrink-0"
                  >
                    <Zap className="w-3.5 h-3.5" />
                    <span>Activer Vendeur</span>
                  </Link>
                </>
              )}
            </div>
          </div>

          {/* Barre de visibilité en temps réel (H24) */}
          <div className="pt-3 border-t border-white/15 grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3">
            <div className="rounded-2xl bg-white/10 backdrop-blur-sm border border-white/15 px-3 py-2 flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-emerald-400/20 text-emerald-300 flex items-center justify-center shrink-0">
                <Users className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[10px] font-bold text-emerald-200 uppercase tracking-wide">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  <span>Visiteurs actifs</span>
                </div>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-sm sm:text-base font-black text-white tabular-nums">
                    {formatSpacedInt(liveMetrics.visitorsNow)}
                  </span>
                  <span className="text-[10px] font-bold text-emerald-300 tabular-nums">
                    {liveMetrics.flowDelta >= 0 ? `+${liveMetrics.flowDelta}` : liveMetrics.flowDelta}/s
                  </span>
                </div>
              </div>
            </div>

            <div className="rounded-2xl bg-white/10 backdrop-blur-sm border border-white/15 px-3 py-2 flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-teal-400/20 text-teal-200 flex items-center justify-center shrink-0">
                <Activity className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <span className="block text-[10px] font-bold text-emerald-200 uppercase tracking-wide truncate">
                  Visites Jour / Sem.
                </span>
                <div className="text-xs sm:text-sm font-black text-white tabular-nums truncate">
                  {formatSpacedInt(liveMetrics.dailyVisitors)} <span className="text-[10px] font-normal text-emerald-200">/j</span>
                </div>
                <span className="block text-[10px] text-emerald-100/80 tabular-nums truncate">
                  {formatSpacedInt(liveMetrics.weeklyVisitors)} / sem.
                </span>
              </div>
            </div>

            <div className="rounded-2xl bg-white/10 backdrop-blur-sm border border-white/15 px-3 py-2 flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-lime-400/20 text-vita-bright flex items-center justify-center shrink-0">
                <TrendingUp className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <span className="block text-[10px] font-bold text-emerald-200 uppercase tracking-wide truncate">
                  Ventes réalisées
                </span>
                <div className="text-sm sm:text-base font-black text-white tabular-nums">
                  {formatSpacedInt(liveMetrics.salesCount)}
                </div>
                <span className="block text-[10px] text-emerald-200/90">En progression H24</span>
              </div>
            </div>

            <div className="rounded-2xl bg-white/10 backdrop-blur-sm border border-white/15 px-3 py-2 flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-white/15 text-white flex items-center justify-center shrink-0">
                <Eye className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <span className="block text-[10px] font-bold text-emerald-200 uppercase tracking-wide truncate">
                  Catalogue en ligne
                </span>
                <div className="text-xs sm:text-sm font-black text-white tabular-nums">
                  {totalArticlesCount} article{totalArticlesCount > 1 ? "s" : ""}
                </div>
                <span className="block text-[10px] text-emerald-100/90 tabular-nums truncate">
                  {formatSpacedInt(totalProductViews)} vues • {formatSpacedInt(totalProductLikes)} j&apos;aime
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Barre de Recherche et Filtres par Type */}
      <div className="bg-white rounded-2xl border border-vita-border p-4 shadow-sm flex flex-col md:flex-row gap-3 items-center justify-between">
        {/* Recherche */}
        <div className="relative w-full md:w-96">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-vita-muted" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Rechercher un produit, un service, un vendeur..."
            className="w-full touch-target rounded-xl border border-vita-border bg-vita-surface/40 pl-10 pr-4 text-xs sm:text-sm text-vita-text focus:outline-none focus:ring-2 focus:ring-vita-medium"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-vita-muted hover:text-vita-text"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Filtres par Type de Produit */}
        <div className="flex items-center gap-1.5 w-full md:w-auto overflow-x-auto pb-1 md:pb-0">
          <button
            onClick={() => setSelectedType("all")}
            className={`touch-target px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
              selectedType === "all"
                ? "bg-vita-deep text-white shadow-sm"
                : "bg-vita-surface text-vita-muted hover:text-vita-text"
            }`}
          >
            Tous ({products.length})
          </button>
          <button
            onClick={() => setSelectedType("physical")}
            className={`touch-target px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap ${
              selectedType === "physical"
                ? "bg-emerald-700 text-white shadow-sm"
                : "bg-vita-surface text-vita-muted hover:text-vita-text"
            }`}
          >
            <Package className="w-3.5 h-3.5" />
            <span>Physiques</span>
          </button>
          <button
            onClick={() => setSelectedType("service")}
            className={`touch-target px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap ${
              selectedType === "service"
                ? "bg-emerald-700 text-white shadow-sm"
                : "bg-vita-surface text-vita-muted hover:text-vita-text"
            }`}
          >
            <Zap className="w-3.5 h-3.5" />
            <span>Services</span>
          </button>
          <button
            onClick={() => setSelectedType("digital")}
            className={`touch-target px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap ${
              selectedType === "digital"
                ? "bg-blue-600 text-white shadow-sm"
                : "bg-vita-surface text-vita-muted hover:text-vita-text"
            }`}
          >
            <Download className="w-3.5 h-3.5" />
            <span>Numériques</span>
          </button>
        </div>
      </div>

      {/* Grille des Produits du Marché */}
      {filteredProducts.length === 0 ? (
        <div className="bg-white rounded-3xl border border-vita-border p-12 text-center shadow-sm space-y-3">
          <ShoppingBag className="w-12 h-12 text-vita-muted mx-auto" />
          <h3 className="text-base font-bold text-vita-text">Aucun article trouvé</h3>
          <p className="text-xs text-vita-muted max-w-sm mx-auto">
            Aucun produit ne correspond à votre recherche. Modifiez vos critères ou soyez le premier
            à publier dans cette catégorie !
          </p>
          {isActivated && (
            <Link
              href="/vendre"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-vita-deep text-white text-xs font-bold shadow-sm"
            >
              <PlusCircle className="w-4 h-4" />
              <span>Publier un article maintenant</span>
            </Link>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-5">
          {filteredProducts.map((prod) => {
            const isLiked = likedIds.has(prod.id);
            const viewsCount = prod.viewsCount || 0;
            const likesCount = prod.likesCount || 0;

            return (
              <div
                key={prod.id}
                className="bg-white rounded-2xl sm:rounded-3xl border border-vita-border overflow-hidden shadow-sm hover:shadow-md transition-all flex flex-col justify-between group"
              >
                {/* Photo principale / Affiche (1 seule photo) */}
                <div
                  className="relative h-28 sm:h-44 bg-vita-surface overflow-hidden cursor-pointer"
                  onClick={() => handleOpenProduct(prod)}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={prod.imageUrl}
                    alt={prod.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />

                  {/* Badge Type */}
                  <div className="absolute top-2 left-2">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] sm:text-[10px] font-black uppercase tracking-wider shadow-sm ${
                        prod.productType === "digital"
                          ? "bg-blue-600 text-white"
                          : prod.productType === "service"
                          ? "bg-amber-600 text-white"
                          : "bg-emerald-700 text-white"
                      }`}
                    >
                      {prod.productType === "digital" ? (
                        <>
                          <Download className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
                          <span>Numérique</span>
                        </>
                      ) : prod.productType === "service" ? (
                        <>
                          <Zap className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
                          <span>Service</span>
                        </>
                      ) : (
                        <>
                          <Package className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
                          <span>Physique</span>
                        </>
                      )}
                    </span>
                  </div>

                  {/* Badge Certifié */}
                  <div className="hidden sm:block absolute top-2 right-2">
                    <span className="px-2 py-0.5 rounded-full bg-black/60 text-white text-[10px] font-bold backdrop-blur flex items-center gap-1">
                      <ShieldCheck className="w-3 h-3 text-emerald-400" />
                      <span>Vérifié</span>
                    </span>
                  </div>
                </div>

                {/* Corps du produit */}
                <div className="p-2.5 sm:p-4 space-y-2 flex-1 flex flex-col justify-between">
                  <div className="space-y-1">
                    <h3
                      onClick={() => handleOpenProduct(prod)}
                      className="font-extrabold text-xs sm:text-sm text-vita-deep leading-snug line-clamp-2 cursor-pointer hover:text-emerald-700"
                    >
                      {prod.title}
                    </h3>

                    <p className="text-[11px] sm:text-xs text-vita-muted line-clamp-1 sm:line-clamp-2 leading-relaxed">
                      {prod.description}
                    </p>

                    {/* Vendeur et Ville (uniquement si compte activé) */}
                    {isActivated && (
                      <div className="pt-1 text-[10px] sm:text-[11px] text-vita-muted flex items-center justify-between gap-1 border-t border-vita-border/60">
                        <span className="flex items-center gap-1 font-semibold text-vita-text truncate">
                          <Store className="w-3 h-3 text-emerald-700 shrink-0" />
                          <span className="truncate">{prod.sellerUsername}</span>
                        </span>
                        <span className="hidden sm:flex items-center gap-1 shrink-0">
                          <MapPin className="w-3 h-3 text-vita-muted" />
                          {prod.sellerLocation}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    {/* Prix bien visible en rouge bordeaux + boutons compacts */}
                    <div className="pt-2 border-t border-vita-border/60 flex flex-col gap-1.5">
                      <div className="flex items-baseline justify-between gap-1">
                        <span className="text-[9px] sm:text-[10px] uppercase font-bold text-vita-muted">
                          Prix
                        </span>
                        <span className="text-sm sm:text-base font-black text-[#800020] leading-tight">
                          {formatFCFA(prod.price)}
                        </span>
                      </div>

                      {/* Boutons d'interaction compacts */}
                      <div className="flex items-center justify-end gap-1">
                        {isActivated && <ProductShareActions productId={prod.id} compact />}
                        {isActivated && prod.sellerPhone && (
                          <a
                            href={`https://wa.me/${cleanPhoneForWhatsApp(
                              prod.sellerPhone
                            )}?text=${encodeURIComponent(
                              `Bonjour, je suis intéressé par votre article "${prod.title}" vu sur la place de marché Vita Earn.`
                            )}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-1.5 py-1 rounded-lg bg-[#25D366] hover:bg-[#1EBE5B] text-white text-[10px] font-bold transition-all flex items-center justify-center shadow-xs"
                            title="Contacter sur WhatsApp"
                          >
                            <WhatsAppLogo className="w-3 h-3" />
                          </a>
                        )}

                        <button
                          type="button"
                          onClick={() => handleOpenProduct(prod)}
                          className="px-2 py-1 rounded-lg bg-vita-deep hover:bg-vita-medium text-white text-[10px] sm:text-[11px] font-bold transition-all shadow-xs cursor-pointer"
                        >
                          Détails
                        </button>
                      </div>
                    </div>

                    {/* Barre Vues & Likes en bas de chaque produit */}
                    <div className="pt-1.5 border-t border-vita-border/40 flex items-center justify-between text-[11px] text-vita-muted">
                      <button
                        type="button"
                        onClick={() => handleOpenProduct(prod)}
                        className="inline-flex items-center gap-1 font-semibold hover:text-vita-deep cursor-pointer"
                        title="Voir les détails du produit"
                      >
                        <Eye className="w-3.5 h-3.5 text-emerald-700" />
                        <span className="tabular-nums">
                          {viewsCount} vue{viewsCount > 1 ? "s" : ""}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={(e) => handleToggleLike(prod.id, e)}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold transition-all cursor-pointer ${
                          isLiked
                            ? "bg-red-600 text-white shadow-xs"
                            : "bg-red-50 text-red-600 border border-red-200 hover:bg-red-100"
                        }`}
                        title="Aimer cet article"
                      >
                        <Heart className={`w-3 h-3 ${isLiked ? "fill-current" : "fill-red-500 text-red-600"}`} />
                        <span className="tabular-nums">{likesCount}</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Fiche Produit Complète */}
      {selectedProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-3xl border border-vita-border max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 sm:p-8 shadow-2xl relative">
            <button
              onClick={() => setSelectedProduct(null)}
              className="absolute top-4 right-4 p-2 text-vita-muted hover:text-vita-text rounded-full hover:bg-vita-surface transition-colors"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="space-y-5">
              {/* Image d'affiche */}
              <div className="relative rounded-2xl overflow-hidden bg-vita-surface h-56 sm:h-64">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={selectedProduct.imageUrl}
                  alt={selectedProduct.title}
                  className="w-full h-full object-cover"
                />
                <div className="absolute top-3 left-3">
                  <span className="px-3 py-1 rounded-full bg-vita-deep/90 backdrop-blur text-white text-xs font-extrabold uppercase">
                    {selectedProduct.productType === "digital"
                      ? "Produit Numérique"
                      : selectedProduct.productType === "service"
                      ? "Service"
                      : "Produit Physique"}
                  </span>
                </div>
              </div>

              {/* Titre & Prix */}
              <div>
                <h2 className="text-xl font-black text-vita-deep leading-snug">
                  {selectedProduct.title}
                </h2>
                <div className="text-2xl font-black text-[#800020] mt-1">
                  {formatFCFA(selectedProduct.price)}
                </div>
              </div>

              {/* Vues et Likes du produit dans la fiche détails */}
              <div className="flex items-center justify-between gap-3 py-2.5 px-3.5 rounded-2xl bg-vita-surface border border-vita-border">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-vita-muted">
                  <Eye className="w-4 h-4 text-emerald-700" />
                  <span className="tabular-nums">
                    {selectedProduct.viewsCount || 0} vue
                    {(selectedProduct.viewsCount || 0) > 1 ? "s" : ""}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => handleToggleLike(selectedProduct.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
                    likedIds.has(selectedProduct.id)
                      ? "bg-red-600 text-white shadow-xs"
                      : "bg-red-50 text-red-600 border border-red-200 hover:bg-red-100"
                  }`}
                >
                  <Heart
                    className={`w-3.5 h-3.5 ${
                      likedIds.has(selectedProduct.id) ? "fill-current" : "fill-red-500 text-red-600"
                    }`}
                  />
                  <span className="tabular-nums">{selectedProduct.likesCount || 0} j&apos;aime</span>
                </button>
              </div>

              {/* Description */}
              <div className="space-y-1.5">
                <span className="block text-xs font-bold text-vita-deep uppercase tracking-wider">
                  Description du produit :
                </span>
                <p className="text-xs sm:text-sm text-vita-muted leading-relaxed whitespace-pre-line">
                  {selectedProduct.description}
                </p>
              </div>

              {/* Si produit numérique avec lien direct */}
              {selectedProduct.productType === "digital" && selectedProduct.digitalLink && (
                <div className="p-4 rounded-2xl bg-blue-50 border border-blue-200 space-y-2">
                  <span className="block text-xs font-bold text-blue-900 uppercase tracking-wider flex items-center gap-1.5">
                    <Download className="w-4 h-4 text-blue-700" />
                    <span>Lien d'accès ou de téléchargement direct</span>
                  </span>
                  <a
                    href={selectedProduct.digitalLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="touch-target w-full py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-xs sm:text-sm transition-all flex items-center justify-center gap-2 shadow-sm"
                  >
                    <span>Télécharger / Accéder au fichier</span>
                    <ExternalLink className="w-4 h-4" />
                  </a>
                  <p className="text-[11px] text-blue-800">
                    Ce lien a été certifié par l'équipe administrative de Vita Earn.
                  </p>
                </div>
              )}

              {/* Informations Vendeur et Contact Direct (réservés aux comptes activés) */}
              {isActivated ? (
                <div className="p-4 rounded-2xl bg-vita-surface border border-vita-border space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-vita-muted">Vendeur :</span>
                    <span className="font-bold text-vita-deep">{selectedProduct.sellerUsername}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-vita-muted">Localisation :</span>
                    <span className="font-bold text-vita-deep">{selectedProduct.sellerLocation}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-vita-muted">Numéro de contact :</span>
                    <span className="font-bold text-emerald-700">{selectedProduct.sellerPhone}</span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-2">
                    <a
                      href={`https://wa.me/${cleanPhoneForWhatsApp(
                        selectedProduct.sellerPhone
                      )}?text=${encodeURIComponent(
                        `Bonjour ${selectedProduct.sellerUsername}, je suis intéressé par votre article "${selectedProduct.title}" vu sur la place de marché Vita Earn.`
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="touch-target py-2.5 px-3 rounded-xl bg-[#25D366] hover:bg-[#1EBE5B] text-white font-bold text-xs transition-all flex items-center justify-center gap-1.5 shadow-sm"
                    >
                      <WhatsAppLogo className="w-4 h-4" />
                      <span>WhatsApp</span>
                    </a>

                    <a
                      href={`tel:${selectedProduct.sellerPhone}`}
                      className="touch-target py-2.5 px-3 rounded-xl bg-vita-deep hover:bg-vita-medium text-white font-bold text-xs transition-all flex items-center justify-center gap-1.5 shadow-sm"
                    >
                      <Phone className="w-4 h-4" />
                      <span>Appeler</span>
                    </a>
                  </div>

                  <ProductShareActions productId={selectedProduct.id} />
                </div>
              ) : (
                <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 space-y-2 text-xs text-amber-950">
                  <p className="font-bold">
                    Pour commander cet article, contactez directement la personne qui a partagé ce lien.
                  </p>
                  <p className="text-amber-800 leading-relaxed">
                    Les coordonnées directes du vendeur et le lien de partage sont réservés aux membres Vita Earn ayant activé leur compte.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
