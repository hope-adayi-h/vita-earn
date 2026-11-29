"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  getMaintenanceSettings,
  setMaintenanceSettings,
  addMaintenanceBypass,
  removeMaintenanceBypass,
} from "@/lib/data/maintenance-store";

async function requireAdmin() {
  const cookieStore = cookies();
  const adminUnlocked = cookieStore.get("vita_admin_unlocked")?.value;
  const testRole = cookieStore.get("vita_test_role")?.value;
  const testUser = cookieStore.get("vita_test_user")?.value;
  const sessionUser = cookieStore.get("vita_session_user")?.value;

  let isAdmin = false;
  if (adminUnlocked) isAdmin = true;
  if (testRole === "admin") isAdmin = true;
  if (testUser?.toLowerCase() === "espoir") isAdmin = true;
  if (sessionUser) {
    try {
      const parsed = JSON.parse(decodeURIComponent(sessionUser));
      if (
        parsed?.role === "admin" ||
        parsed?.username?.toLowerCase() === "espoir" ||
        parsed?.email === "adayiespoir60@gmail.com"
      ) {
        isAdmin = true;
      }
    } catch {}
  }

  if (!isAdmin) redirect("/admin/lock");
}

export async function saveMaintenanceSettingsAction(formData: FormData) {
  await requireAdmin();

  const isActive = formData.get("is_active") === "true";
  const reopeningAtRaw = formData.get("reopening_at") as string | null;
  const title =
    (formData.get("title") as string | null)?.trim() || "Maintenance en cours";
  const message =
    (formData.get("message") as string | null)?.trim() ||
    "Le site est temporairement indisponible. Merci de revenir bientôt.";

  let reopeningAt: string | null = null;
  if (reopeningAtRaw && reopeningAtRaw.trim() !== "") {
    const d = new Date(reopeningAtRaw);
    if (!Number.isNaN(d.getTime())) {
      reopeningAt = d.toISOString();
    }
  }

  let saveError: string | null = null;
  try {
    await setMaintenanceSettings({ isActive, reopeningAt, title, message });
  } catch (err) {
    saveError =
      err instanceof Error
        ? err.message
        : "Impossible d'enregistrer les paramètres de maintenance.";
  }

  if (saveError) {
    redirect(`/admin/maintenance?error=${encodeURIComponent(saveError)}`);
  }
  redirect("/admin/maintenance?saved=1");
}

export async function addBypassUserAction(formData: FormData) {
  await requireAdmin();
  const userId = (formData.get("user_id") as string | null)?.trim();
  if (!userId) return;

  let saveError: string | null = null;
  try {
    await addMaintenanceBypass(userId);
  } catch (err) {
    saveError =
      err instanceof Error ? err.message : "Impossible d'ajouter l'exemption.";
  }

  if (saveError) {
    redirect(`/admin/maintenance?error=${encodeURIComponent(saveError)}`);
  }
  redirect("/admin/maintenance?bypass_added=1");
}

export async function removeBypassUserAction(formData: FormData) {
  await requireAdmin();
  const userId = (formData.get("user_id") as string | null)?.trim();
  if (!userId) return;

  let saveError: string | null = null;
  try {
    await removeMaintenanceBypass(userId);
  } catch (err) {
    saveError =
      err instanceof Error ? err.message : "Impossible de retirer l'exemption.";
  }

  if (saveError) {
    redirect(`/admin/maintenance?error=${encodeURIComponent(saveError)}`);
  }
  redirect("/admin/maintenance?bypass_removed=1");
}

export async function toggleMaintenanceAction(isActive: boolean) {
  await requireAdmin();
  await setMaintenanceSettings({ isActive });
}

export async function getMaintenanceSettingsAction() {
  await requireAdmin();
  return getMaintenanceSettings();
}
