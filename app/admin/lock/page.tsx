import { redirect, notFound } from "next/navigation";
import {
  isAdminUnlocked,
  getCurrentHourlyInfo,
  SUPER_ADMIN_EMAIL,
  getServerVerifiedAdminIdentity,
} from "@/lib/security/admin-lock";
import { AdminLockClient } from "./AdminLockClient";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Sas de Sécurité Administrateur — Vita Earn",
};

export default async function AdminLockPage() {
  // Vérifier côté serveur que l'utilisateur connecté a bien le rôle admin
  const identity = await getServerVerifiedAdminIdentity();
  if (!identity.isAdmin) {
    notFound();
  }

  // Si la session est DÉJÀ déverrouillée, aller directement sur /admin
  const unlocked = await isAdminUnlocked();
  if (unlocked) {
    redirect("/admin");
  }

  const hourlyInfo = identity.isSuperAdmin ? getCurrentHourlyInfo() : null;

  return (
    <AdminLockClient
      userEmail={identity.userEmail || (identity.isSuperAdmin ? SUPER_ADMIN_EMAIL : "")}
      isSuperAdmin={identity.isSuperAdmin}
      minutesRemaining={hourlyInfo?.minutesRemaining || 60}
      currentHourlyCode={hourlyInfo?.code || ""}
    />
  );
}
