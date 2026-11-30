"use server";

import { revalidatePath } from "next/cache";
import { checkAdminSession, isAdminUnlocked } from "@/lib/security/admin-lock";
import {
  deleteEmploiPost,
  moderateEmploiPost,
  type StoredEmploiPost,
} from "@/lib/data/emploi-store";

export interface EmploiAdminActionResult {
  success: boolean;
  message?: string;
  error?: string;
  posts?: StoredEmploiPost[];
}

export async function moderateEmploiPostAction(
  id: string,
  decision: "approved" | "rejected",
  adminNote?: string
): Promise<EmploiAdminActionResult> {
  try {
    const { isAdmin } = await checkAdminSession();
    const unlocked = await isAdminUnlocked();
    if (!isAdmin || !unlocked) {
      return { success: false, error: "Accès refusé : privilèges administrateur requis." };
    }

    if (!id || typeof id !== "string") {
      return { success: false, error: "Identifiant introuvable." };
    }

    const posts = await moderateEmploiPost(id, decision, adminNote);

    revalidatePath("/admin/emploi");
    revalidatePath("/emploi");

    return {
      success: true,
      message:
        decision === "approved"
          ? "Emploi approuvé et publié auprès de tous les utilisateurs."
          : "Publication rejetée.",
      posts,
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Erreur lors de la modération.";
    return { success: false, error: msg };
  }
}

export async function deleteEmploiPostAction(id: string): Promise<EmploiAdminActionResult> {
  try {
    const { isAdmin } = await checkAdminSession();
    const unlocked = await isAdminUnlocked();
    if (!isAdmin || !unlocked) {
      return { success: false, error: "Accès refusé : privilèges administrateur requis." };
    }

    if (!id || typeof id !== "string") {
      return { success: false, error: "Identifiant introuvable." };
    }

    const posts = await deleteEmploiPost(id);

    revalidatePath("/admin/emploi");
    revalidatePath("/emploi");

    return {
      success: true,
      message: "Publication supprimée avec succès.",
      posts,
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Erreur lors de la suppression.";
    return { success: false, error: msg };
  }
}
