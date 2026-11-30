import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminNavbar } from "@/components/admin/AdminNavbar";
import { getMaintenanceSettings } from "@/lib/data/maintenance-store";
import { checkAdminSession, isAdminUnlocked } from "@/lib/security/admin-lock";
import { MaintenanceClient } from "./MaintenanceClient";
import { WrenchIcon } from "lucide-react";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Maintenance — Vita Earn Admin",
};

export default async function MaintenancePage({
  searchParams,
}: {
  searchParams?: { saved?: string; error?: string };
}) {
  // Vérification admin + déverrouillage côté serveur
  const { isAdmin, isSuperAdmin, userEmail } = await checkAdminSession();
  if (!isAdmin) redirect("/");
  const unlocked = await isAdminUnlocked();
  if (!unlocked) redirect("/admin/lock");

  const settings = await getMaintenanceSettings();
  const saved = searchParams?.saved === "1";
  const errorMessage = searchParams?.error || undefined;

  return (
    <div className="space-y-6">
      <AdminNavbar
        userEmail={userEmail || "admin"}
        isSuperAdmin={isSuperAdmin}
        pendingWithdrawalsCount={0}
        pendingProductsCount={0}
      />

      <div>
        <div className="flex items-center gap-3 mb-1">
          <div className="w-10 h-10 rounded-2xl bg-orange-100 border border-orange-200 flex items-center justify-center text-orange-600 shrink-0">
            <WrenchIcon className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-black text-slate-900">
              Mode Maintenance
            </h1>
            <p className="text-xs text-slate-500">
              Activez la maintenance pour bloquer l&apos;accès au site et
              afficher un compte à rebours aux visiteurs.
            </p>
          </div>
        </div>
      </div>

      <MaintenanceClient
        isActive={settings.isActive}
        reopeningAt={settings.reopeningAt}
        title={settings.title}
        message={settings.message}
        bypassUserIds={settings.bypassUserIds}
        saved={saved}
        errorMessage={errorMessage}
      />
    </div>
  );
}
