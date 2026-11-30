"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  verifyAdminCode,
  verifySecondaryAdminCode,
  generateAdminSessionToken,
  checkAdminLockRateLimit,
  registerFailedAdminAttempt,
  resetAdminAttempts,
  getCurrentHourlyInfo,
  SUPER_ADMIN_EMAIL,
  checkAdminSession,
  getServerVerifiedAdminIdentity,
} from "@/lib/security/admin-lock";
import { sanitizePostgrestValue } from "@/lib/security/sanitize-filter";
import {
  getAllUsers,
  saveUser,
  activateUser,
  deactivateUser,
  banUser,
  unbanUser,
  updateUserPassword,
  updateUserPhone,
  updateUserUpline,
  updateUserCountry,
  deleteUser,
  findUserByIdentifier,
} from "@/lib/auth/local-store";
import { updateStoredWithdrawalStatus, getAllStoredWithdrawals } from "@/lib/data/withdrawals-store";
import { saveStoredDeposit, resolveOperatorName } from "@/lib/data/deposits-store";
import {
  updateStoredProductStatus,
  saveMarketplaceSettings,
  getMarketplaceSettings,
  grantSellerExtraQuota,
  removeSellerQuotaEntry,
  type MarketplaceSettings,
  type SellerQuotaSummary,
} from "@/lib/data/products-store";
import { SasPayClient } from "@/lib/payments/saspay";
import { getAdminNotificationSummary } from "@/lib/data/admin-notifications";
import type { AdminNotificationSummary } from "@/lib/data/admin-notifications-types";

const SESSION_COOKIE_NAME = "vita_admin_unlocked";

/**
 * Vérifie l'identité de l'administrateur avec tolérance et résilience
 */
export async function verifyAdminUser() {
  const { isAdmin, isSuperAdmin, userEmail, userId } = await checkAdminSession();

  if (isAdmin) {
    return {
      user: {
        id: userId || "usr_espoir_master",
        email: userEmail || SUPER_ADMIN_EMAIL,
      },
      isAdmin: true,
      isSuperAdmin,
    };
  }

  throw new Error("Accès formellement refusé : privilèges administrateur requis.");
}

/**
 * Récupère en temps réel toutes les notifications en attente de traitement dans l'administration
 */
export async function getAdminNotificationsAction(): Promise<{
  ok: boolean;
  summary: AdminNotificationSummary;
}> {
  try {
    const summary = await getAdminNotificationSummary();
    return { ok: true, summary };
  } catch (err) {
    console.error("Erreur récupération notifications admin:", err);
    return {
      ok: false,
      summary: {
        totalCount: 0,
        withdrawalsCount: 0,
        kycCount: 0,
        liveCount: 0,
        productsCount: 0,
        depositsCount: 0,
        items: [],
        lastCheckedAt: new Date().toISOString(),
      },
    };
  }
}

/**
 * Déverrouille l'accès Admin avec un Code Secret Maître ou le Code Dynamique Horaire
 */
export async function unlockAdminWithCodeAction(
  code: string
): Promise<{ success?: boolean; error?: string }> {
  try {
    const cookieStore = cookies();
    const identity = await getServerVerifiedAdminIdentity();
    if (!identity.isAdmin) {
      return { error: "Accès refusé." };
    }

    const rateKey = identity.userId || identity.userEmail || SUPER_ADMIN_EMAIL;

    // 1. Vérifier la limitation de débit anti-brute-force
    const rateCheck = await checkAdminLockRateLimit(rateKey);
    if (!rateCheck.allowed) {
      return {
        error: `Accès temporairement bloqué. Réessayez dans ${rateCheck.lockedMinutesRemaining} minute(s).`,
      };
    }

    // 2. Vérifier le code correspondant au compte connecté (Super Admin vs Admin Secondaire)
    const isValid = identity.isSuperAdmin
      ? verifyAdminCode(code)
      : verifySecondaryAdminCode(code);

    if (!isValid) {
      await registerFailedAdminAttempt(rateKey);
      return {
        error: "Code d'accès incorrect.",
      };
    }

    // 3. Le code est authentifié et valide : réinitialiser les tentatives
    await resetAdminAttempts(rateKey);
    const tokenEmail = identity.userEmail || SUPER_ADMIN_EMAIL;
    const token = generateAdminSessionToken(tokenEmail);

    const isProd = process.env.NODE_ENV === "production";
    const secureCookieOpts = {
      path: "/",
      httpOnly: true,
      secure: isProd,
      sameSite: "lax" as const,
      maxAge: 60 * 60 * 24 * 30, // 30 jours
    };

    // Poser le jeton de déverrouillage de session admin
    cookieStore.set(SESSION_COOKIE_NAME, token, {
      ...secureCookieOpts,
      maxAge: 60 * 60 * 2, // 2 heures
    });

    if (identity.isSuperAdmin) {
      // Établir formellement la session Super Admin (Espoir) comme avant
      const superAdminSession = {
        id: "usr_espoir_master",
        username: "Espoir",
        fullName: "Espoir",
        email: SUPER_ADMIN_EMAIL,
        role: "admin",
        isActivated: true,
        country: "Togo",
        phone: "+228 90 00 00 00",
      };

      cookieStore.set("vita_session_user", JSON.stringify(superAdminSession), secureCookieOpts);
      cookieStore.set("vita_test_role", "admin", secureCookieOpts);
      cookieStore.set("vita_test_user", "Espoir", secureCookieOpts);
      cookieStore.set("vita_test_email", SUPER_ADMIN_EMAIL, secureCookieOpts);
      cookieStore.set("vita_account_activated", "true", secureCookieOpts);
    }

    // Journal d'audit si Supabase configuré
    try {
      const adminClient = createAdminClient();
      await adminClient.from("audit_logs").insert({
        user_id: identity.isSuperAdmin ? "usr_espoir_master" : identity.userId,
        action: "admin_unlocked_with_code",
        entity_type: "admin_session",
      });
    } catch {}

    return { success: true };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Erreur non autorisée.";
    return { error: message };
  }
}

/**
 * Déverrouille l'accès Admin via Face ID / Touch ID / Biométrie appareil (WebAuthn)
 */
export async function unlockAdminWithBiometricsAction(): Promise<{
  success?: boolean;
  error?: string;
}> {
  try {
    const identity = await getServerVerifiedAdminIdentity();
    if (!identity.isAdmin) {
      return { error: "Accès refusé." };
    }

    const cookieStore = cookies();
    const tokenEmail = identity.isSuperAdmin
      ? SUPER_ADMIN_EMAIL
      : identity.userEmail || SUPER_ADMIN_EMAIL;
    const rateKey = identity.isSuperAdmin
      ? SUPER_ADMIN_EMAIL
      : identity.userId || identity.userEmail;

    await resetAdminAttempts(rateKey);
    const token = generateAdminSessionToken(tokenEmail);
    if (!token) {
      return { error: "Configuration serveur incomplète." };
    }

    const isProd = process.env.NODE_ENV === "production";
    const secureCookieOpts = {
      path: "/",
      httpOnly: true,
      secure: isProd,
      sameSite: "lax" as const,
      maxAge: 60 * 60 * 24 * 30, // 30 jours
    };

    cookieStore.set(SESSION_COOKIE_NAME, token, {
      ...secureCookieOpts,
      maxAge: 60 * 60 * 2, // 2 heures
    });

    if (identity.isSuperAdmin) {
      const superAdminSession = {
        id: "usr_espoir_master",
        username: "Espoir",
        fullName: "Espoir",
        email: SUPER_ADMIN_EMAIL,
        role: "admin",
        isActivated: true,
        country: "Togo",
        phone: "+228 90 00 00 00",
      };

      cookieStore.set("vita_session_user", JSON.stringify(superAdminSession), secureCookieOpts);
      cookieStore.set("vita_test_role", "admin", secureCookieOpts);
      cookieStore.set("vita_test_user", "Espoir", secureCookieOpts);
      cookieStore.set("vita_test_email", SUPER_ADMIN_EMAIL, secureCookieOpts);
      cookieStore.set("vita_account_activated", "true", secureCookieOpts);
    }

    try {
      const adminClient = createAdminClient();
      await adminClient.from("audit_logs").insert({
        user_id: identity.isSuperAdmin ? "usr_espoir_master" : identity.userId,
        action: "admin_unlocked_with_biometrics",
        entity_type: "admin_session",
      });
    } catch {}

    return { success: true };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Erreur non autorisée.";
    return { error: message };
  }
}

/**
 * Verrouille manuellement la session Administrateur (Reverrouillage immédiat)
 */
export async function lockAdminSessionAction() {
  const cookieStore = cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
  revalidatePath("/admin");
  redirect("/admin/lock");
}

/**
 * Récupère le code horaire actuel (accessible uniquement par l'admin connecté)
 */
export async function getAdminHourlyCodeAction(): Promise<{
  code?: string;
  minutesRemaining?: number;
  error?: string;
}> {
  try {
    await verifyAdminUser();
    return getCurrentHourlyInfo();
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Accès non autorisé.";
    return { error: message };
  }
}

/**
 * Traitement / Revue d'une demande de retrait Mobile Money (procédure PostgreSQL review_withdrawal)
 */
export async function reviewWithdrawalAction(params: {
  withdrawalId: string;
  action: "approve" | "processing" | "reject" | "paid";
  notes?: string;
}): Promise<{ success?: boolean; error?: string; message?: string }> {
  try {
    const { user, isAdmin } = await verifyAdminUser();
    if (!isAdmin) {
      return { error: "Accès formellement refusé : privilèges administrateur requis." };
    }

    let targetStatus: "pending" | "processing" | "approved" | "paid" | "rejected" = "processing";
    if (params.action === "approve") targetStatus = "approved";
    else if (params.action === "paid") targetStatus = "paid";
    else if (params.action === "reject") targetStatus = "rejected";
    else if (params.action === "processing") targetStatus = "processing";

    // 1. Mise à jour directe et sécurisée dans la table public.withdrawals sur Supabase
    try {
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(params.withdrawalId);
      if (isUuid) {
        const adminClient = createAdminClient();
        const { data: targetW } = await adminClient
          .from("withdrawals")
          .select("id, user_id, amount, status")
          .eq("id", params.withdrawalId)
          .maybeSingle();

        const reviewerId = user?.id && user.id.length === 36 ? user.id : "333d799b-84ea-493b-b35e-754f88c81b7f";

        if (targetW) {
          await adminClient
            .from("withdrawals")
            .update({
              status: targetStatus,
              admin_note: params.notes || null,
              reviewed_by: reviewerId,
              reviewed_at: new Date().toISOString(),
            })
            .eq("id", params.withdrawalId);

          // Si rejet : Restituer intégralement les fonds au client dans le grand livre (Règle P0)
          if (params.action === "reject" && targetW.status !== "rejected" && targetW.status !== "paid") {
            const { data: userWallet } = await adminClient
              .from("wallets")
              .select("id")
              .eq("user_id", targetW.user_id)
              .maybeSingle();

            if (userWallet) {
              const txId = crypto.randomUUID();
              await adminClient.from("ledger_entries").insert([
                {
                  tx_id: txId,
                  wallet_id: userWallet.id,
                  amount: Number(targetW.amount),
                  entry_type: "refund_credit",
                  reference_id: targetW.id,
                  description: `Remboursement retrait refusé #${targetW.id.substring(0, 8).toUpperCase()}`,
                },
                {
                  tx_id: txId,
                  wallet_id: "a3514696-fd19-40a9-a451-abae118f9591",
                  amount: -Number(targetW.amount),
                  entry_type: "adjustment",
                  reference_id: targetW.id,
                  description: `Restitution provision retrait refusé #${targetW.id.substring(0, 8).toUpperCase()}`,
                },
              ]);
            }
          }
        }
      }
    } catch (dbErr) {
      console.error("Erreur mise à jour Supabase retrait:", dbErr);
    }

    // 2. Mise à jour dans le store persistant de retraits
    updateStoredWithdrawalStatus(params.withdrawalId, targetStatus, params.notes);

    // 3. Mise à jour dans les cookies de session s'ils existent
    try {
      const cookieStore = cookies();
      const rawW = cookieStore.get("vita_withdrawals")?.value;
      if (rawW) {
        const records = JSON.parse(rawW);
        if (Array.isArray(records)) {
          const item = records.find((r: any) => r.id === params.withdrawalId);
          if (item) {
            item.status = targetStatus;
            if (targetStatus === "paid" || targetStatus === "approved") {
              item.processedAt = new Date().toISOString();
            }
            cookieStore.set("vita_withdrawals", JSON.stringify(records), {
              path: "/",
              httpOnly: true,
              maxAge: 60 * 60 * 24 * 365,
              sameSite: "lax",
            });
          }
        }
      }
    } catch {}

    revalidatePath("/admin");
    revalidatePath("/admin/retraits");
    revalidatePath("/retrait/historique");
    revalidatePath("/portefeuille");
    revalidatePath("/retrait");
    revalidatePath("/");

    let actionLabel = "mis à jour";
    if (params.action === "approve") actionLabel = "approuvé";
    if (params.action === "processing") actionLabel = "passé en cours de traitement";
    if (params.action === "reject") actionLabel = "rejeté et remboursé au client";
    if (params.action === "paid") actionLabel = "marqué payé avec succès";

    return {
      success: true,
      message: `Le retrait a été ${actionLabel}.`,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Erreur non autorisée.";
    return { error: message };
  }
}

/**
 * Déclenche un virement automatique Mobile Money via l'agrégateur SasPay
 * après vérification humaine et validation par l'administrateur (Human-in-the-loop).
 * Déduit les frais stricts de 5% et verse le montant net au numéro du bénéficiaire.
 */
export async function triggerSasPayPayoutAction(withdrawalId: string): Promise<{
  success?: boolean;
  error?: string;
  message?: string;
  payoutRef?: string;
}> {
  try {
    const { user, isAdmin } = await verifyAdminUser();
    if (!isAdmin) {
      return { error: "Accès refusé : privilèges administrateur requis." };
    }

    // 1. Rechercher la demande de retrait
    const allWithdrawals = getAllStoredWithdrawals();
    const target = allWithdrawals.find((w) => w.id === withdrawalId);

    if (!target) {
      return { error: "Demande de retrait introuvable." };
    }

    if (target.status === "paid") {
      return { error: "Ce retrait a déjà été payé." };
    }

    // 2. Calcul des frais fixes de 500 FCFA et du montant net
    const grossAmount = Number(target.amount);
    const fee = 500; // Frais fixes 500 FCFA
    const netAmount = Math.max(0, grossAmount - fee);

    // 3. Appel de l'API SasPay Payouts (POST /payouts/initialize/)
    const saspay = new SasPayClient();
    const idempotencyKey = `payout_${target.id}_${Date.now()}`;

    const payoutResult = await saspay.initializePayout({
      amount: netAmount,
      currency: "XOF",
      phoneNumber: target.phoneNumber,
      accountName: target.accountName || target.userName,
      paymentMethod: target.paymentMethod,
      idempotencyKey,
      description: `Retrait VitaEarn #${target.id.substring(0, 8)}`,
    });

    if (!payoutResult.success) {
      return {
        error: payoutResult.error || "Échec du déclenchement du virement SasPay.",
      };
    }

    const payoutRef =
      payoutResult.reference ||
      payoutResult.payoutId ||
      `SAS-${Date.now().toString(36).toUpperCase()}`;

    // 4. Mettre à jour le statut en 'paid' avec la référence SasPay
    updateStoredWithdrawalStatus(
      target.id,
      "paid",
      `Virement Mobile Money de ${netAmount.toLocaleString("fr-FR")} FCFA validé via SasPay (Frais 5%: ${fee.toLocaleString("fr-FR")} FCFA). Réf: ${payoutRef}`,
      { payoutRef, payoutProvider: "saspay" }
    );

    // 5. Mettre à jour les cookies si existants
    try {
      const cookieStore = cookies();
      const rawW = cookieStore.get("vita_withdrawals")?.value;
      if (rawW) {
        const records = JSON.parse(rawW);
        if (Array.isArray(records)) {
          const item = records.find((r: any) => r.id === target.id);
          if (item) {
            item.status = "paid";
            item.processedAt = new Date().toISOString();
            item.payoutRef = payoutRef;
            cookieStore.set("vita_withdrawals", JSON.stringify(records), {
              path: "/",
              httpOnly: true,
              maxAge: 60 * 60 * 24 * 365,
              sameSite: "lax",
            });
          }
        }
      }
    } catch {}

    // 6. Si Supabase est connecté, valider via review_withdrawal
    try {
      const adminClient = createAdminClient();
      await adminClient.rpc("review_withdrawal", {
        p_withdrawal_id: target.id,
        p_action: "paid",
        p_admin_id: user.id,
        p_notes: `Virement SasPay réussi. Réf: ${payoutRef}`,
      });
    } catch {}

    revalidatePath("/admin");
    revalidatePath("/admin/retraits");
    revalidatePath("/retrait/historique");
    revalidatePath("/portefeuille");
    revalidatePath("/retrait");
    revalidatePath("/");

    return {
      success: true,
      payoutRef,
      message: `Virement de ${netAmount.toLocaleString("fr-FR")} FCFA (frais 5% déduits) envoyé avec succès au numéro ${target.phoneNumber} via SasPay ! Référence : ${payoutRef}`,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Erreur inattendue.";
    return { error: message };
  }
}

/**
 * Gestion des rôles : Promouvoir ou Révoquer un Administrateur (Réservé au Super Admin)
 */
export async function manageAdminRoleAction(params: {
  identifier: string; // Email ou nom d'utilisateur
  newRole: "admin" | "user";
}): Promise<{ success?: boolean; error?: string; message?: string }> {
  try {
    const { user, isSuperAdmin } = await verifyAdminUser();
    if (!isSuperAdmin) {
      return {
        error: "Seul le Super Administrateur principal (Espoir) est autorisé à nommer ou révoquer des administrateurs.",
      };
    }

    const targetId = params.identifier.trim().toLowerCase();

    if (targetId === SUPER_ADMIN_EMAIL && params.newRole === "user") {
      return { error: "Le rôle du Super Administrateur principal ne peut pas être révoqué." };
    }

    let updated = false;

    // 1. Mise à jour dans Supabase si configuré
    try {
      const adminClient = createAdminClient();
      const safeTargetId = sanitizePostgrestValue(targetId);
      const { data: targetProfile } = safeTargetId
        ? await adminClient
            .from("profiles")
            .select("id, full_name, username")
            .or(`id.eq.${safeTargetId},full_name.eq.${safeTargetId},username.eq.${safeTargetId}`)
            .maybeSingle()
        : { data: null };

      if (targetProfile?.id) {
        await adminClient
          .from("profiles")
          .update({ role: params.newRole })
          .eq("id", targetProfile.id);

        await adminClient.from("audit_logs").insert({
          user_id: user.id,
          action: params.newRole === "admin" ? "grant_admin_role" : "revoke_admin_role",
          entity_type: "profiles",
          entity_id: targetProfile.id,
        });

        updated = true;
      }
    } catch {}

    // 2. Mise à jour dans le store local
    const localUsers = getAllUsers();
    const localTarget = localUsers.find(
      (u) =>
        u.email.toLowerCase() === targetId ||
        u.username.toLowerCase() === targetId
    );

    if (localTarget) {
      localTarget.role = params.newRole;
      saveUser(localTarget);
      updated = true;
    }

    if (!updated) {
      return { error: "Aucun utilisateur trouvé avec cet identifiant." };
    }

    revalidatePath("/admin");
    revalidatePath("/admin/utilisateurs");

    return {
      success: true,
      message:
        params.newRole === "admin"
          ? `Privilèges administrateur accordés avec succès à ${params.identifier}.`
          : `Privilèges administrateur révoqués pour ${params.identifier}.`,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Erreur non autorisée.";
    return { error: message };
  }
}

/**
 * Modération d'un produit (Approuver, Rejeter, Suspendre)
 */
export async function moderateProductAction(params: {
  productId: string;
  status: "active" | "rejected" | "archived";
  notes?: string;
}): Promise<{ success?: boolean; error?: string }> {
  try {
    const { user } = await verifyAdminUser();

    // 1. Mise à jour dans le store persistant
    await updateStoredProductStatus(params.productId, params.status, params.notes);

    // 2. Synchronisation Supabase si disponible
    try {
      const adminClient = createAdminClient();
      await adminClient
        .from("products")
        .update({
          status: params.status === "active" ? "approved" : params.status,
          rejection_reason: params.notes || null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", params.productId);

      await adminClient.from("audit_logs").insert({
        user_id: user.id,
        action: `product_${params.status}`,
        entity_type: "products",
        entity_id: params.productId,
      });
    } catch {}

    revalidatePath("/admin");
    revalidatePath("/admin/produits");
    revalidatePath("/marche");
    revalidatePath("/vendre");

    return { success: true };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Erreur non autorisée.";
    return { error: message };
  }
}

/**
 * Enregistrement des paramètres marketplace par l'administrateur
 */
export async function saveMarketplaceSettingsAction(input: {
  freeProductsLimit: number;
  extraProductPrice: number;
  totalExtraRevenue?: number;
  adminWhatsappNumber?: string;
}): Promise<{ success?: boolean; settings?: MarketplaceSettings; error?: string }> {
  try {
    const { user } = await verifyAdminUser();
    const res = await saveMarketplaceSettings(input, user.email || user.id);
    if (!res.success) {
      return { error: res.error || "Erreur lors de l'enregistrement des paramètres." };
    }

    revalidatePath("/admin/produits");
    revalidatePath("/vendre");
    revalidatePath("/marche");

    return { success: true, settings: res.settings };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Erreur non autorisée.";
    return { error: message };
  }
}

/**
 * Valide et accorde un quota supplémentaire (ou permanent) à un vendeur après paiement manuel
 */
export async function grantSellerQuotaAction(input: {
  sellerKey: string;
  sellerId: string;
  sellerUsername: string;
  sellerPhone: string;
  extraSlotsGranted: number;
  paidAmountFcfa?: number;
  isUnlimited: boolean;
}): Promise<{ success?: boolean; sellers?: SellerQuotaSummary[]; error?: string }> {
  try {
    const { user } = await verifyAdminUser();
    const sellers = await grantSellerExtraQuota({
      ...input,
      grantedBy: user.email || user.id,
    });

    revalidatePath("/admin/produits");
    revalidatePath("/vendre");

    return { success: true, sellers };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Erreur lors de l'autorisation.";
    return { error: message };
  }
}

/**
 * Supprime / réinitialise l'entrée d'un vendeur au quota
 */
export async function removeSellerQuotaAction(
  sellerKey: string
): Promise<{ success?: boolean; sellers?: SellerQuotaSummary[]; error?: string }> {
  try {
    await verifyAdminUser();
    const sellers = await removeSellerQuotaEntry(sellerKey);

    revalidatePath("/admin/produits");
    revalidatePath("/vendre");

    return { success: true, sellers };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Erreur lors de la suppression.";
    return { error: message };
  }
}

/**
 * Mise à jour des paramètres de la plateforme (platform_settings)
 */
export async function updatePlatformSettingsAction(params: {
  key: string;
  value: Record<string, unknown>;
  description?: string;
}): Promise<{ success?: boolean; error?: string }> {
  try {
    const { user } = await verifyAdminUser();
    const adminClient = createAdminClient();

    const { error } = await adminClient
      .from("platform_settings")
      .upsert({
        key: params.key,
        value: params.value,
        description: params.description,
        updated_at: new Date().toISOString(),
      });

    if (error) {
      return { error: error.message };
    }

    try {
      await adminClient.from("audit_logs").insert({
        user_id: user.id,
        action: "update_platform_setting",
        entity_type: "platform_settings",
      });
    } catch {}

    revalidatePath("/admin");
    revalidatePath("/admin/reglages");

    return { success: true };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Erreur non autorisée.";
    return { error: message };
  }
}

/**
 * Activation manuelle d'un utilisateur par l'administrateur
 */
export async function activateUserAction(params: {
  userId: string;
  identifier: string;
}): Promise<{ success?: boolean; error?: string; message?: string }> {
  try {
    const { user, isAdmin } = await verifyAdminUser();
    if (!isAdmin) {
      return { error: "Accès refusé : privilèges administrateur requis." };
    }

    const clean = params.identifier.trim().toLowerCase();

    // 1. Supabase si connecté
    try {
      const adminClient = createAdminClient();
      await adminClient
        .from("profiles")
        .update({ is_activated: true, activated_at: new Date().toISOString() })
        .eq("id", params.userId);

      const { data: existingPayment } = await adminClient
        .from("payments")
        .select("id")
        .eq("user_id", params.userId)
        .eq("purpose", "activation")
        .eq("status", "succeeded")
        .maybeSingle();

      if (!existingPayment) {
        await adminClient.from("payments").insert({
          user_id: params.userId,
          amount: 4500,
          provider: "MANUAL_ADMIN",
          status: "succeeded",
          purpose: "activation",
          idempotency_key: `manual_act_${params.userId}_${Date.now()}`,
        });
      }

      // Distribuer les commissions d'affiliation au parrain
      try {
        const { processSuccessfulActivation } = await import("@/lib/payments/activation-service");
        await processSuccessfulActivation({
          userId: params.userId,
          providerRef: "manual_admin",
        });
      } catch {}

      await adminClient.from("audit_logs").insert({
        user_id: user.id,
        action: "manual_user_activation",
        entity_type: "profiles",
        entity_id: params.userId,
      });
    } catch {}

    // 2. Store local & Cookies
    activateUser(clean || params.userId);
    try {
      const cookieStore = cookies();
      const raw = cookieStore.get("vita_accounts")?.value;
      if (raw) {
        const accounts = JSON.parse(raw);
        if (Array.isArray(accounts)) {
          const acc = accounts.find(
            (a: any) =>
              a.id === params.userId ||
              a.email?.toLowerCase() === clean ||
              a.username?.toLowerCase() === clean
          );
          if (acc) {
            acc.isActivated = true;
            acc.isBanned = false;
            cookieStore.set("vita_accounts", JSON.stringify(accounts), {
              path: "/",
              httpOnly: true,
              maxAge: 60 * 60 * 24 * 365,
            });
          }
        }
      }
    } catch {}

    // 3. Enregistrement dans le registre des dépôts
    try {
      const foundU = findUserByIdentifier(clean || params.userId);
      saveStoredDeposit({
        id: `dep_adm_${params.userId}_${Date.now()}`,
        userId: params.userId,
        username: foundU?.username || params.identifier,
        fullName: (foundU as any)?.fullName || foundU?.username || params.identifier,
        email: foundU?.email || `${params.identifier}@vitaearn.com`,
        phone: foundU?.phone || "+228 90 00 00 00",
        operator: resolveOperatorName("", foundU?.phone),
        amount: 4500,
        currency: "XOF",
        purpose: "Activation de compte",
        status: "succeeded",
        provider: "MANUAL_ADMIN",
        providerRef: `adm_${Date.now()}`,
        confirmationSource: "Validé manuellement par l'Administrateur",
        createdAt: new Date().toISOString(),
        confirmedAt: new Date().toISOString(),
      });
    } catch {}

    revalidatePath("/admin");
    revalidatePath("/admin/utilisateurs");
    revalidatePath("/admin/depots");
    revalidatePath("/admin/arbre");

    return {
      success: true,
      message: `Le compte ${params.identifier} a été activé avec succès.`,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Erreur inattendue.";
    return { error: message };
  }
}

/**
 * Désactivation manuelle d'un utilisateur par l'administrateur
 */
export async function deactivateUserAction(params: {
  userId: string;
  identifier: string;
}): Promise<{ success?: boolean; error?: string; message?: string }> {
  try {
    const { user, isAdmin } = await verifyAdminUser();
    if (!isAdmin) {
      return { error: "Accès refusé : privilèges administrateur requis." };
    }

    const clean = params.identifier.trim().toLowerCase();

    // 1. Supabase
    try {
      const adminClient = createAdminClient();
      await adminClient
        .from("profiles")
        .update({ is_activated: false, updated_at: new Date().toISOString() })
        .eq("id", params.userId);

      await adminClient.from("audit_logs").insert({
        user_id: user.id,
        action: "manual_user_deactivation",
        entity_type: "profiles",
        entity_id: params.userId,
      });
    } catch {}

    // 2. Store local & Cookies
    deactivateUser(clean || params.userId);
    try {
      const cookieStore = cookies();
      const raw = cookieStore.get("vita_accounts")?.value;
      if (raw) {
        const accounts = JSON.parse(raw);
        if (Array.isArray(accounts)) {
          const acc = accounts.find(
            (a: any) =>
              a.id === params.userId ||
              a.email?.toLowerCase() === clean ||
              a.username?.toLowerCase() === clean
          );
          if (acc) {
            acc.isActivated = false;
            cookieStore.set("vita_accounts", JSON.stringify(accounts), {
              path: "/",
              httpOnly: true,
              maxAge: 60 * 60 * 24 * 365,
            });
          }
        }
      }
    } catch {}

    revalidatePath("/admin");
    revalidatePath("/admin/utilisateurs");

    return {
      success: true,
      message: `Le compte ${params.identifier} a été désactivé.`,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Erreur inattendue.";
    return { error: message };
  }
}

/**
 * Suspension / Suppression d'un compte utilisateur
 */
export async function banOrDeleteUserAction(params: {
  userId: string;
  identifier: string;
  reason?: string;
}): Promise<{ success?: boolean; error?: string; message?: string }> {
  try {
    const { user, isAdmin } = await verifyAdminUser();
    if (!isAdmin) {
      return { error: "Accès refusé : privilèges administrateur requis." };
    }

    const clean = params.identifier.trim().toLowerCase();
    if (clean === SUPER_ADMIN_EMAIL || clean === "espoir") {
      return { error: "Le compte du Super Administrateur ne peut pas être suspendu ni supprimé." };
    }

    const reason = params.reason || "Compte suspendu par l'administrateur.";

    // 1. Supabase
    try {
      const adminClient = createAdminClient();
      await adminClient.auth.admin.updateUserById(params.userId, {
        user_metadata: { is_banned: true, banned_reason: reason },
      });
      await adminClient
        .from("profiles")
        .update({
          is_activated: false,
          kyc_status: "rejected",
          updated_at: new Date().toISOString(),
        })
        .eq("id", params.userId);

      await adminClient.from("audit_logs").insert({
        user_id: user.id,
        action: "ban_or_delete_user",
        entity_type: "profiles",
        entity_id: params.userId,
      });
    } catch {}

    // 2. Store local & Cookies
    banUser(clean || params.userId, reason);
    try {
      const cookieStore = cookies();
      const raw = cookieStore.get("vita_accounts")?.value;
      if (raw) {
        const accounts = JSON.parse(raw);
        if (Array.isArray(accounts)) {
          const acc = accounts.find(
            (a: any) =>
              a.id === params.userId ||
              a.email?.toLowerCase() === clean ||
              a.username?.toLowerCase() === clean
          );
          if (acc) {
            acc.isBanned = true;
            acc.bannedReason = reason;
            acc.isActivated = false;
            cookieStore.set("vita_accounts", JSON.stringify(accounts), {
              path: "/",
              httpOnly: true,
              maxAge: 60 * 60 * 24 * 365,
            });
          }
        }
      }
    } catch {}

    revalidatePath("/admin");
    revalidatePath("/admin/utilisateurs");

    return {
      success: true,
      message: `Le compte ${params.identifier} a été suspendu. L'utilisateur sera notifié de contacter le support client à toute tentative de connexion.`,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Erreur inattendue.";
    return { error: message };
  }
}

/**
 * Réhabilitation d'un compte suspendu
 */
export async function unbanUserAction(params: {
  userId: string;
  identifier: string;
}): Promise<{ success?: boolean; error?: string; message?: string }> {
  try {
    const { user, isAdmin } = await verifyAdminUser();
    if (!isAdmin) {
      return { error: "Accès refusé : privilèges administrateur requis." };
    }

    const clean = params.identifier.trim().toLowerCase();

    try {
      const adminClient = createAdminClient();
      await adminClient.auth.admin.updateUserById(params.userId, {
        user_metadata: { is_banned: false },
      });
      await adminClient
        .from("profiles")
        .update({ kyc_status: "verified" })
        .eq("id", params.userId);
    } catch {}

    unbanUser(clean || params.userId);

    revalidatePath("/admin");
    revalidatePath("/admin/utilisateurs");

    return {
      success: true,
      message: `Le compte ${params.identifier} a été réhabilité avec succès.`,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Erreur inattendue.";
    return { error: message };
  }
}

/**
 * Modification / Réinitialisation du mot de passe d'un utilisateur par l'administrateur
 */
export async function changeUserPasswordAction(params: {
  userId: string;
  identifier: string;
  newPassword: string;
}): Promise<{ success?: boolean; error?: string; message?: string }> {
  try {
    const { user, isAdmin } = await verifyAdminUser();
    if (!isAdmin) {
      return { error: "Accès refusé : privilèges administrateur requis." };
    }

    if (!params.newPassword || params.newPassword.length < 6) {
      return { error: "Le mot de passe doit comporter au moins 6 caractères." };
    }

    const clean = params.identifier.trim().toLowerCase();

    // 1. Supabase
    try {
      const adminClient = createAdminClient();
      await adminClient.auth.admin.updateUserById(params.userId, {
        password: params.newPassword,
      });

      await adminClient.from("audit_logs").insert({
        user_id: user.id,
        action: "admin_reset_user_password",
        entity_type: "auth.users",
        entity_id: params.userId,
      });
    } catch {}

    // 2. Store local & Cookies
    updateUserPassword(clean || params.userId, params.newPassword);
    try {
      const cookieStore = cookies();
      const raw = cookieStore.get("vita_accounts")?.value;
      if (raw) {
        const accounts = JSON.parse(raw);
        if (Array.isArray(accounts)) {
          const acc = accounts.find(
            (a: any) =>
              a.id === params.userId ||
              a.email?.toLowerCase() === clean ||
              a.username?.toLowerCase() === clean
          );
          if (acc) {
            acc.password = params.newPassword;
            cookieStore.set("vita_accounts", JSON.stringify(accounts), {
              path: "/",
              httpOnly: true,
              maxAge: 60 * 60 * 24 * 365,
            });
          }
        }
      }
    } catch {}

    revalidatePath("/admin/utilisateurs");

    return {
      success: true,
      message: `Le mot de passe de ${params.identifier} a été mis à jour avec succès.`,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Erreur inattendue.";
    return { error: message };
  }
}

/**
 * Changement du parrain d'un utilisateur par l'administrateur
 */
export async function changeUserUplineAction(params: {
  userId: string;
  identifier: string;
  newUplineIdentifier: string;
}): Promise<{ success?: boolean; error?: string; message?: string; newUpline?: string }> {
  try {
    const { user, isAdmin } = await verifyAdminUser();
    if (!isAdmin) {
      return { error: "Accès refusé : privilèges administrateur requis." };
    }

    let targetUpline = params.newUplineIdentifier.trim();
    if (targetUpline.startsWith("@")) {
      targetUpline = targetUpline.slice(1).trim();
    }
    if (!targetUpline) {
      return { error: "Veuillez renseigner un parrain valide (email, nom d'utilisateur ou code)." };
    }

    let foundUplineName = targetUpline;
    let foundUplineId = "";

    // Vérifier si réassignation en Fondateur / Aucun
    if (targetUpline.toLowerCase() === "aucun" || targetUpline.toLowerCase().includes("fondateur")) {
      foundUplineName = "Aucun (Fondateur)";
    } else {
      const localMatched = findUserByIdentifier(targetUpline);
      if (localMatched) {
        foundUplineName = localMatched.username;
      }
    }

    try {
      const adminClient = createAdminClient();
      const safeTargetUpline = sanitizePostgrestValue(targetUpline);
      const { data: refProfile } = safeTargetUpline
        ? await adminClient
            .from("profiles")
            .select("id, full_name, username, referral_code")
            .or(`username.ilike.${safeTargetUpline},full_name.ilike.%${safeTargetUpline}%,referral_code.eq.${safeTargetUpline.toUpperCase()}`)
            .maybeSingle()
        : { data: null };

      if (refProfile) {
        foundUplineName = refProfile.full_name || refProfile.username || foundUplineName;
        foundUplineId = refProfile.id;

        const { data: existingRef } = await adminClient
          .from("referrals")
          .select("id")
          .eq("referred_id", params.userId)
          .maybeSingle();

        if (existingRef) {
          await adminClient
            .from("referrals")
            .update({ referrer_id: foundUplineId })
            .eq("id", existingRef.id);
        } else {
          await adminClient.from("referrals").insert({
            referrer_id: foundUplineId,
            referred_id: params.userId,
          });
        }

        await adminClient.from("audit_logs").insert({
          user_id: user.id,
          action: "admin_changed_upline",
          entity_type: "referrals",
          entity_id: params.userId,
        });
      }
    } catch {}

    // Store local
    updateUserUpline(params.identifier || params.userId, foundUplineName);

    // Mettre à jour cookie de session vita_accounts si présent
    try {
      const cookieStore = cookies();
      const raw = cookieStore.get("vita_accounts")?.value;
      if (raw) {
        const accounts = JSON.parse(raw);
        if (Array.isArray(accounts)) {
          const cleanUser = (params.identifier || params.userId).toLowerCase().trim();
          const acc = accounts.find(
            (a: any) =>
              a.id === params.userId ||
              a.email?.toLowerCase() === cleanUser ||
              a.username?.toLowerCase() === cleanUser
          );
          if (acc) {
            acc.upline = foundUplineName;
            cookieStore.set("vita_accounts", JSON.stringify(accounts), {
              path: "/",
              httpOnly: true,
              maxAge: 60 * 60 * 24 * 365,
            });
          }
        }
      }
    } catch {}

    revalidatePath("/admin/utilisateurs");
    revalidatePath("/admin/arbre");

    return {
      success: true,
      message: `Le parrain de ${params.identifier} a été changé pour ${foundUplineName}.`,
      newUpline: foundUplineName,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Erreur inattendue.";
    return { error: message };
  }
}

/**
 * Modification du numéro de téléphone d'un utilisateur par l'administrateur
 */
export async function updateUserPhoneAction(params: {
  userId: string;
  identifier: string;
  newPhone: string;
}): Promise<{ success?: boolean; error?: string; message?: string; newPhone?: string }> {
  try {
    const { user, isAdmin } = await verifyAdminUser();
    if (!isAdmin) {
      return { error: "Accès refusé : privilèges administrateur requis." };
    }

    const cleanPhone = params.newPhone.trim();
    if (!cleanPhone || cleanPhone.length < 6) {
      return { error: "Veuillez renseigner un numéro de téléphone valide (ex: +228 90 00 00 00)." };
    }

    const clean = params.identifier.trim().toLowerCase();

    // 1. Supabase
    try {
      const adminClient = createAdminClient();
      await adminClient
        .from("profiles")
        .update({ phone: cleanPhone, updated_at: new Date().toISOString() })
        .eq("id", params.userId);

      await adminClient.auth.admin.updateUserById(params.userId, {
        phone: cleanPhone,
        user_metadata: { phone: cleanPhone },
      });

      await adminClient.from("audit_logs").insert({
        user_id: user.id,
        action: "admin_update_user_phone",
        entity_type: "profiles",
        entity_id: params.userId,
      });
    } catch {}

    // 2. Store local & Cookies
    updateUserPhone(clean || params.userId, cleanPhone);
    try {
      const cookieStore = cookies();
      const raw = cookieStore.get("vita_accounts")?.value;
      if (raw) {
        const accounts = JSON.parse(raw);
        if (Array.isArray(accounts)) {
          const acc = accounts.find(
            (a: any) =>
              a.id === params.userId ||
              a.email?.toLowerCase() === clean ||
              a.username?.toLowerCase() === clean
          );
          if (acc) {
            acc.phone = cleanPhone;
            cookieStore.set("vita_accounts", JSON.stringify(accounts), {
              path: "/",
              httpOnly: true,
              maxAge: 60 * 60 * 24 * 365,
            });
          }
        }
      }
    } catch {}

    revalidatePath("/admin/utilisateurs");

    return {
      success: true,
      message: `Le numéro de téléphone de ${params.identifier} a été mis à jour avec succès : ${cleanPhone}`,
      newPhone: cleanPhone,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Erreur inattendue.";
    return { error: message };
  }
}

/**
 * Modifie le pays d'un utilisateur (réservé exclusivement aux administrateurs)
 * Avec traçabilité complète dans le journal d'audit
 */
export async function adminUpdateUserCountryAction(params: {
  userId: string;
  identifier: string;
  country: string;
}): Promise<{ success?: boolean; error?: string; message?: string; newCountry?: string }> {
  try {
    const admin = await verifyAdminUser();
    const cleanCountry = (params.country || "").trim();
    if (!cleanCountry) {
      return { error: "Le pays ne peut pas être vide." };
    }

    const isConfigured =
      Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
      !process.env.NEXT_PUBLIC_SUPABASE_URL?.includes("placeholder");

    if (isConfigured) {
      const adminClient = createAdminClient();
      await adminClient
        .from("profiles")
        .update({ country: cleanCountry })
        .eq("id", params.userId);

      // Enregistrement dans le journal d'audit
      await adminClient.from("audit_logs").insert({
        user_id: admin.user.id,
        action: "admin_update_user_country",
        entity_type: "profiles",
        entity_id: params.userId,
        payload: {
          admin_email: admin.user.email,
          target_user_id: params.userId,
          target_identifier: params.identifier,
          new_country: cleanCountry,
          timestamp: new Date().toISOString(),
        },
      });
    }

    // Mise à jour locale persistante
    updateUserCountry(params.userId, cleanCountry);
    updateUserCountry(params.identifier, cleanCountry);

    try {
      const cookieStore = cookies();
      const raw = cookieStore.get("vita_accounts")?.value;
      if (raw) {
        const accounts = JSON.parse(raw);
        if (Array.isArray(accounts)) {
          const acc = accounts.find(
            (a: any) =>
              a.id === params.userId ||
              a.email?.toLowerCase() === params.identifier.toLowerCase() ||
              a.username?.toLowerCase() === params.identifier.toLowerCase()
          );
          if (acc) {
            acc.country = cleanCountry;
            cookieStore.set("vita_accounts", JSON.stringify(accounts), {
              path: "/",
              httpOnly: true,
              maxAge: 60 * 60 * 24 * 365,
            });
          }
        }
      }
    } catch {}

    revalidatePath("/admin/utilisateurs");
    revalidatePath("/admin");
    revalidatePath("/profil");

    return {
      success: true,
      message: `Le pays de ${params.identifier} a été mis à jour avec succès : ${cleanCountry}`,
      newCountry: cleanCountry,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Erreur inattendue.";
    return { error: message };
  }
}

