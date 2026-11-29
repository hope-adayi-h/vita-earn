import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AdminNavbar } from "@/components/admin/AdminNavbar";
import { getMaintenanceSettings } from "@/lib/data/maintenance-store";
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
  // Vérification admin côté serveur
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

  const settings = await getMaintenanceSettings();
  const saved = searchParams?.saved === "1";
  const errorMessage = searchParams?.error || undefined;

  return (
    <div className="space-y-6">
      <AdminNavbar
        userEmail={testUser ?? "admin"}
        isSuperAdmin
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
