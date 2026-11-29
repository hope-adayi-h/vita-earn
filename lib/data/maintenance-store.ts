import "server-only";
import { createClient } from "@supabase/supabase-js";

export interface MaintenanceSettings {
  isActive: boolean;
  reopeningAt: string | null; // ISO string UTC
  title: string;
  message: string;
  bypassUserIds: string[];
}

export interface MaintenancePublicState {
  isActive: boolean;
  reopeningAt: string | null;
  title: string;
  message: string;
}

function getAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Supabase service role non configuré");
  return createClient(url, key, { auth: { persistSession: false } });
}

/** Lit les paramètres complets de maintenance (côté admin). */
export async function getMaintenanceSettings(): Promise<MaintenanceSettings> {
  try {
    const supabase = getAdminClient();
    const { data, error } = await supabase
      .from("maintenance_settings")
      .select("*")
      .eq("id", 1)
      .single();

    if (error || !data) {
      return defaultSettings();
    }

    let normalizedReopeningAt: string | null = null;
    if (data.reopening_at) {
      const parsed = new Date(data.reopening_at);
      if (!Number.isNaN(parsed.getTime())) {
        normalizedReopeningAt = parsed.toISOString();
      }
    }

    return {
      isActive: Boolean(data.is_active),
      reopeningAt: normalizedReopeningAt,
      title: data.title ?? "Maintenance en cours",
      message:
        data.message ??
        "Le site est temporairement indisponible. Merci de revenir bientôt.",
      bypassUserIds: Array.isArray(data.bypass_user_ids)
        ? data.bypass_user_ids
        : [],
    };
  } catch {
    return defaultSettings();
  }
}

/** Lit uniquement les champs publics (title, message, is_active, reopening_at). */
export async function getMaintenancePublicState(): Promise<MaintenancePublicState> {
  const s = await getMaintenanceSettings();
  return {
    isActive: s.isActive,
    reopeningAt: s.reopeningAt,
    title: s.title,
    message: s.message,
  };
}

/** Met à jour les paramètres de maintenance (admin uniquement). */
export async function setMaintenanceSettings(input: {
  isActive?: boolean;
  reopeningAt?: string | null;
  title?: string;
  message?: string;
}): Promise<void> {
  const supabase = getAdminClient();
  const patch: Record<string, unknown> = {};
  if (input.isActive !== undefined) patch.is_active = input.isActive;
  if (input.reopeningAt !== undefined)
    patch.reopening_at = input.reopeningAt ?? null;
  if (input.title !== undefined) patch.title = input.title;
  if (input.message !== undefined) patch.message = input.message;

  const { error } = await supabase
    .from("maintenance_settings")
    .upsert({ id: 1, ...patch }, { onConflict: "id" });

  if (error) throw new Error(error.message);
}

/** Ajoute un userId à la liste de bypass maintenance. */
export async function addMaintenanceBypass(userId: string): Promise<void> {
  const supabase = getAdminClient();
  const current = await getMaintenanceSettings();
  const ids = current.bypassUserIds.includes(userId)
    ? current.bypassUserIds
    : [...current.bypassUserIds, userId];

  const { error } = await supabase
    .from("maintenance_settings")
    .upsert({ id: 1, bypass_user_ids: ids }, { onConflict: "id" });

  if (error) throw new Error(error.message);
}

/** Retire un userId de la liste de bypass maintenance. */
export async function removeMaintenanceBypass(userId: string): Promise<void> {
  const supabase = getAdminClient();
  const current = await getMaintenanceSettings();
  const ids = current.bypassUserIds.filter((id) => id !== userId);

  const { error } = await supabase
    .from("maintenance_settings")
    .upsert({ id: 1, bypass_user_ids: ids }, { onConflict: "id" });

  if (error) throw new Error(error.message);
}

/**
 * Vérifie si la maintenance est active côté serveur.
 * - Si is_active = false => pas en maintenance
 * - Si reopening_at est dans le passé côté serveur => auto-reopen, désactive la maintenance
 */
export async function isMaintenanceActive(
  userId?: string
): Promise<boolean> {
  const s = await getMaintenanceSettings();
  if (!s.isActive) return false;

  // Auto-reopen si la date de réouverture est passée
  if (s.reopeningAt) {
    const reopeningDate = new Date(s.reopeningAt);
    if (!Number.isNaN(reopeningDate.getTime()) && reopeningDate <= new Date()) {
      // Désactiver automatiquement côté serveur
      try {
        await setMaintenanceSettings({ isActive: false });
      } catch {
        // Silencieux : on retourne quand même false
      }
      return false;
    }
  }

  // Vérifier si l'utilisateur est dans la liste de bypass
  if (userId && s.bypassUserIds.includes(userId)) return false;

  return true;
}

function defaultSettings(): MaintenanceSettings {
  return {
    isActive: false,
    reopeningAt: null,
    title: "Maintenance en cours",
    message:
      "Le site est temporairement indisponible. Merci de revenir bientôt.",
    bypassUserIds: [],
  };
}
