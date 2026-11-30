import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getBaseAppUrl } from "@/lib/utils";
import { ReferralSection } from "@/components/ReferralSection";
import {
  Wallet,
  Users,
  ShieldCheck,
  Calendar,
  LogOut,
} from "lucide-react";
import { signOutAction } from "@/app/auth/actions";
import { getCurrentUserCurrencyRate } from "@/lib/data/currency-rates-store";
import { formatDisplayCurrency } from "@/lib/currency";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Paramètres du compte — Vita Earn",
  description: "Gère ton profil, ta sécurité et tes préférences.",
};

export default async function ProfilPage() {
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

  const testUser = cookieStore.get("vita_test_user")?.value || sessionUser?.username;
  const testEmail = cookieStore.get("vita_test_email")?.value || sessionUser?.email;
  const isActivatedCookie = cookieStore.get("vita_account_activated")?.value === "true";

  const supabase = createClient();
  let user: any = null;
  try {
    const { data } = await supabase.auth.getUser();
    user = data?.user || null;
  } catch {}

  const adminClient = createAdminClient();

  // 1. Détection profil et utilisateur
  let profile: any = null;
  const candidateId = user?.id || (sessionUser?.id && sessionUser.id.includes("-") ? sessionUser.id : null);

  if (candidateId) {
    const { data } = await adminClient.from("profiles").select("*").eq("id", candidateId).maybeSingle();
    profile = data;
  }

  const candidateName = sessionUser?.username || sessionUser?.fullName || testUser;
  const candidateEmail = user?.email || sessionUser?.email || testEmail;

  if (!profile && candidateName) {
    const { data } = await adminClient
      .from("profiles")
      .select("*")
      .or(`username.ilike.${candidateName.trim()},full_name.ilike.${candidateName.trim()}`)
      .limit(1)
      .maybeSingle();
    profile = data;
  }

  // Détection spécifique pour le compte Super Administrateur (Espoir)
  const isEspoir =
    candidateName?.toLowerCase() === "espoir" ||
    testUser?.toLowerCase() === "espoir" ||
    candidateEmail?.toLowerCase() === "adayiespoir60@gmail.com" ||
    sessionUser?.role === "admin" ||
    cookieStore.get("vita_test_role")?.value === "admin";

  if (isEspoir && (!profile || profile.role !== "admin")) {
    const { data } = await adminClient
      .from("profiles")
      .select("*")
      .eq("role", "admin")
      .limit(1)
      .maybeSingle();
    if (data) profile = data;
  }

  const activeUserId = profile?.id || (isEspoir ? "333d799b-84ea-493b-b35e-754f88c81b7f" : candidateId);
  let balance = 0;
  let inviteCount = 0;
  let uplineUsername = "—";

  if (activeUserId && activeUserId.includes("-")) {
    try {
      const [wRes, l1RefsRes, uplineRes, triviaRes] = await Promise.all([
        adminClient.from("wallet_balances").select("balance, available_balance").eq("user_id", activeUserId).maybeSingle(),
        adminClient.from("referrals").select("referred_id").eq("referrer_id", activeUserId),
        adminClient.from("referrals").select("referrer_id").eq("referred_id", activeUserId).maybeSingle(),
        adminClient.from("user_task_earnings").select("accumulated_amount").eq("user_id", activeUserId).eq("task_type", "trivia").maybeSingle(),
      ]);

      const triviaAmt = Number(triviaRes.data?.accumulated_amount) || 0;
      if (wRes.data) {
        balance = (Number(wRes.data.available_balance ?? wRes.data.balance) || 0) + triviaAmt;
      }

      // Total des invitations cumulées sur les 3 niveaux (N1 + N2 + N3)
      const l1Ids = (l1RefsRes.data || []).map((r) => r.referred_id);
      let l2Ids: string[] = [];
      let l3Ids: string[] = [];

      if (l1Ids.length > 0) {
        const { data: l2Refs } = await adminClient
          .from("referrals")
          .select("referred_id")
          .in("referrer_id", l1Ids);

        l2Ids = (l2Refs || []).map((r) => r.referred_id);

        if (l2Ids.length > 0) {
          const { data: l3Refs } = await adminClient
            .from("referrals")
            .select("referred_id")
            .in("referrer_id", l2Ids);

          l3Ids = (l3Refs || []).map((r) => r.referred_id);
        }
      }

      inviteCount = l1Ids.length + l2Ids.length + l3Ids.length;

      if (uplineRes.data?.referrer_id) {
        const { data: uplineProfile } = await adminClient
          .from("profiles")
          .select("full_name, username")
          .eq("id", uplineRes.data.referrer_id)
          .maybeSingle();
        if (uplineProfile?.full_name || uplineProfile?.username) {
          uplineUsername = uplineProfile.full_name || uplineProfile.username;
        }
      }
    } catch {}
  } else if (sessionUser?.balance !== undefined) {
    balance = Number(sessionUser.balance) || 0;
  }

  // Résolution du parrain si non trouvé via table referrals
  if (uplineUsername === "—") {
    if (sessionUser?.upline && sessionUser.upline !== "No One" && sessionUser.upline !== "Aucun") {
      uplineUsername = sessionUser.upline;
    } else if (isEspoir || profile?.role === "admin") {
      uplineUsername = "Aucun";
    } else {
      uplineUsername = "Aucun";
    }
  }

  const userCurrencyRate = await getCurrentUserCurrencyRate();
  const isActivated = isEspoir
    ? true
    : Boolean(profile?.is_activated || isActivatedCookie || sessionUser?.isActivated);

  const rawUsername =
    profile?.full_name ||
    profile?.username ||
    sessionUser?.fullName ||
    sessionUser?.username ||
    testUser ||
    (isEspoir ? "Espoir" : "Membre");

  const username = rawUsername ? rawUsername.trim().charAt(0).toUpperCase() + rawUsername.trim().slice(1) : "Membre";

  const words = username.trim().split(/\s+/).filter(Boolean);
  const initials = (
    words.length > 1
      ? (words[0][0] + words[1][0])
      : username.trim().slice(0, 2)
  ).toUpperCase() || "VE";

  const country = profile?.country || sessionUser?.country || "TOGO";

  const dateRaw = profile?.created_at || user?.created_at || sessionUser?.createdAt;
  const dateObj = dateRaw ? new Date(dateRaw) : new Date();

  const monthNamesShort = [
    "Jan", "Fév", "Mar", "Avr", "Mai", "Juin",
    "Juil", "Août", "Sep", "Oct", "Nov", "Déc"
  ];
  const joinedMonthYear = `${monthNamesShort[dateObj.getMonth()]} ${dateObj.getFullYear()}`;

  const monthNamesFull = [
    "janvier", "février", "mars", "avril", "mai", "juin",
    "juillet", "août", "septembre", "octobre", "novembre", "décembre"
  ];
  const joinedFullDate = `${dateObj.getDate()} ${monthNamesFull[dateObj.getMonth()]} ${dateObj.getFullYear()}`;

  let phone = profile?.phone || sessionUser?.phone || cookieStore.get("vita_registered_phone")?.value || "";
  if (!phone || phone === "+228 90 00 00 00") {
    phone = "Non renseigné";
  }

  let finalEmail = user?.email || sessionUser?.email || testEmail || "";
  if (isEspoir && (!finalEmail || finalEmail === "admin@vitaearn.com")) {
    finalEmail = "adayiespoir60@gmail.com";
  }
  if (!finalEmail) {
    finalEmail = "Non renseigné";
  }

  const referralCode = profile?.referral_code || sessionUser?.referralCode || (isEspoir ? "VE-ESPOIR" : "VE8K2X");
  const appUrl = getBaseAppUrl();

  return (
    <div className="min-h-screen bg-[#F4F7F0] dark:bg-[#0A120E] py-6 sm:py-10 px-3 sm:px-4 transition-colors">
      <div className="max-w-xl mx-auto space-y-6">
        {/* En-tête Titre & Sous-titre */}
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-black text-[#14201A] dark:text-white tracking-tight">
            Paramètres du compte
          </h1>
          <p className="text-xs sm:text-sm text-[#5B6B60] dark:text-gray-300">
            Gère ton profil, ta sécurité et tes préférences.
          </p>
        </div>

        {/* 1. Carte de profil avec bannière et avatar */}
        <div className="bg-white dark:bg-[#131E17] rounded-3xl border border-gray-100 dark:border-[#1E2E24] shadow-xs overflow-hidden">
          {/* Bannière en dégradé vert avec halo discret */}
          <div className="h-28 sm:h-32 w-full bg-gradient-to-r from-[#14500C] via-[#2F7A1A] to-[#7ED321] relative overflow-hidden">
            <div className="absolute -top-12 -right-12 w-44 h-44 bg-[#7C3AED]/25 rounded-full blur-2xl pointer-events-none" />
          </div>

          {/* Informations utilisateur sous la bannière */}
          <div className="px-5 sm:px-7 pb-6 pt-0 relative z-10">
            <div className="flex flex-col sm:flex-row items-start sm:items-end justify-between gap-3">
              {/* Avatar rond avec initiales */}
              <div className="flex items-end gap-3.5 -mt-10 sm:-mt-12 relative z-10">
                <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-[#D9F99D] text-[#14500C] font-black text-2xl sm:text-3xl flex items-center justify-center border-4 border-white dark:border-[#131E17] shadow-md shrink-0 select-none">
                  {initials}
                </div>
                <div className="pt-8 sm:pt-10">
                  <h2 className="text-lg sm:text-xl font-black text-[#14201A] dark:text-white truncate">
                    {username}
                  </h2>
                  <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                    {/* Badge statut */}
                    {isActivated ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#14500C] dark:text-[#86EFAC] bg-[#DCFCE7] dark:bg-emerald-950/70 border border-emerald-300 dark:border-emerald-800 px-2.5 py-0.5 rounded-full">
                        Compte activé
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 px-2.5 py-0.5 rounded-full">
                        Non activé
                      </span>
                    )}

                    {/* Badge pays */}
                    <span className="inline-flex items-center text-[11px] font-bold text-[#14500C] dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-2.5 py-0.5 rounded-full uppercase">
                      {country}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 2. Quatre cartes en grille 2×2 */}
        <div className="grid grid-cols-2 gap-3 sm:gap-4">
          {/* CARTE 1 : SOLDE */}
          <div className="rounded-2xl sm:rounded-3xl p-4 sm:p-5 bg-gradient-to-br from-[#D9F99D] to-[#86EFAC] shadow-xs space-y-2 border border-emerald-300/40">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-white/95 shadow-2xs flex items-center justify-center">
              <Wallet className="w-4 h-4 text-[#14500C]" />
            </div>
            <div>
              <p className="text-[10px] sm:text-[11px] font-black tracking-wider uppercase text-[#14500C]/75">
                SOLDE
              </p>
              <p className="text-base sm:text-xl font-black text-[#14500C] truncate mt-0.5">
                {formatDisplayCurrency(balance, userCurrencyRate)}
              </p>
            </div>
          </div>

          {/* CARTE 2 : INVITÉS */}
          <div className="rounded-2xl sm:rounded-3xl p-4 sm:p-5 bg-gradient-to-br from-[#DCFCE7] to-[#A7F3D0] shadow-xs space-y-2 border border-emerald-300/40">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-white/95 shadow-2xs flex items-center justify-center">
              <Users className="w-4 h-4 text-[#14500C]" />
            </div>
            <div>
              <p className="text-[10px] sm:text-[11px] font-black tracking-wider uppercase text-[#14500C]/75">
                INVITÉS
              </p>
              <p className="text-base sm:text-2xl font-black text-[#14500C] truncate mt-0.5">
                {inviteCount}
              </p>
            </div>
          </div>

          {/* CARTE 3 : STATUT */}
          <div className="rounded-2xl sm:rounded-3xl p-4 sm:p-5 bg-gradient-to-br from-[#166534] to-[#65A30D] shadow-xs space-y-2 text-white">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-white/95 shadow-2xs flex items-center justify-center">
              <ShieldCheck className="w-4 h-4 text-[#166534]" />
            </div>
            <div>
              <p className="text-[10px] sm:text-[11px] font-black tracking-wider uppercase text-white/80">
                STATUT
              </p>
              <p className="text-base sm:text-xl font-black text-white truncate mt-0.5">
                {isActivated ? "Activé" : "Non activé"}
              </p>
            </div>
          </div>

          {/* CARTE 4 : INSCRIT */}
          <div className="rounded-2xl sm:rounded-3xl p-4 sm:p-5 bg-gradient-to-br from-[#EDE9FE] to-[#BBF7D0] shadow-xs space-y-2 border border-emerald-200/50">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-white/95 shadow-2xs flex items-center justify-center">
              <Calendar className="w-4 h-4 text-purple-700" />
            </div>
            <div>
              <p className="text-[10px] sm:text-[11px] font-black tracking-wider uppercase text-purple-900/75">
                INSCRIT
              </p>
              <p className="text-base sm:text-xl font-black text-[#14201A] truncate mt-0.5">
                {joinedMonthYear}
              </p>
            </div>
          </div>
        </div>

        {/* 3. Onglet "Aperçu du profil" souligné en vert */}
        <div className="border-b border-gray-200 dark:border-gray-800 pt-2">
          <span className="pb-2 text-sm font-black text-[#14500C] dark:text-[#A3E635] border-b-2 border-[#2F7A1A] inline-block">
            Aperçu du profil
          </span>
        </div>

        {/* 4. Cartes avec les informations utilisateur */}
        <div className="space-y-2.5">
          {/* NOM D'UTILISATEUR */}
          <div className="bg-white dark:bg-[#131E17] border border-gray-100 dark:border-[#1E2E24] rounded-2xl p-3.5 sm:p-4 shadow-2xs">
            <p className="text-[10px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-wider">
              NOM D'UTILISATEUR
            </p>
            <p className="text-sm sm:text-base font-semibold text-[#14201A] dark:text-gray-100 mt-0.5 truncate">
              {username}
            </p>
          </div>

          {/* E-MAIL */}
          <div className="bg-white dark:bg-[#131E17] border border-gray-100 dark:border-[#1E2E24] rounded-2xl p-3.5 sm:p-4 shadow-2xs">
            <p className="text-[10px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-wider">
              E-MAIL
            </p>
            <p className="text-sm sm:text-base font-semibold text-[#14201A] dark:text-gray-100 mt-0.5 truncate">
              {finalEmail}
            </p>
          </div>

          {/* TÉLÉPHONE */}
          <div className="bg-white dark:bg-[#131E17] border border-gray-100 dark:border-[#1E2E24] rounded-2xl p-3.5 sm:p-4 shadow-2xs">
            <p className="text-[10px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-wider">
              TÉLÉPHONE
            </p>
            <p className="text-sm sm:text-base font-semibold text-[#14201A] dark:text-gray-100 mt-0.5 truncate">
              {phone}
            </p>
          </div>

          {/* PARRAIN */}
          <div className="bg-white dark:bg-[#131E17] border border-gray-100 dark:border-[#1E2E24] rounded-2xl p-3.5 sm:p-4 shadow-2xl">
            <p className="text-[10px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-wider">
              PARRAIN
            </p>
            <p className="text-sm sm:text-base font-semibold text-[#14201A] dark:text-gray-100 mt-0.5 truncate">
              {uplineUsername}
            </p>
          </div>

          {/* INSCRIT LE */}
          <div className="bg-white dark:bg-[#131E17] border border-gray-100 dark:border-[#1E2E24] rounded-2xl p-3.5 sm:p-4 shadow-2xs">
            <p className="text-[10px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-wider">
              INSCRIT LE
            </p>
            <p className="text-sm sm:text-base font-semibold text-[#14201A] dark:text-gray-100 mt-0.5 truncate">
              {joinedFullDate}
            </p>
          </div>

          {/* PAYS */}
          <div className="bg-white dark:bg-[#131E17] border border-gray-100 dark:border-[#1E2E24] rounded-2xl p-3.5 sm:p-4 shadow-2xs">
            <p className="text-[10px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-wider">
              PAYS
            </p>
            <p className="text-sm sm:text-base font-semibold text-[#14201A] dark:text-gray-100 mt-0.5 truncate uppercase">
              {country}
            </p>
          </div>
        </div>

        {/* 5. Bloc "Inviter des amis" */}
        <div className="pt-2">
          <ReferralSection referralCode={referralCode} appUrl={appUrl} username={username} />
        </div>

        {/* 6. Bouton Se Déconnecter */}
        <div className="pt-2 pb-6 text-center">
          <form action={signOutAction}>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-bold text-red-600 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-xl transition-colors inline-flex items-center gap-2 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Se déconnecter de Vita Earn</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
