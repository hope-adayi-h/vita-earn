import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getMaintenanceSettings } from "@/lib/data/maintenance-store";
import { MaintenanceCountdown } from "@/components/MaintenanceCountdown";
import { MaintenanceSecretAccess } from "@/components/MaintenanceSecretAccess";
import { WrenchIcon, Clock, ShieldAlert } from "lucide-react";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Maintenance — Vita Earn",
  description: "Le site est temporairement en maintenance. Revenez bientôt.",
};

export default async function MaintenancePage() {
  let settings;
  try {
    settings = await getMaintenanceSettings();
  } catch {
    // Si la lecture échoue, le site reste ouvert
    redirect("/");
  }

  // Si le site n'est plus en maintenance, rediriger vers l'accueil
  if (!settings.isActive) {
    redirect("/");
  }

  // Valider reopeningAt de manière sûre (vide, invalide ou déjà passé)
  let validReopeningAt: string | null = null;
  if (settings.reopeningAt) {
    const reopeningDate = new Date(settings.reopeningAt);
    if (!Number.isNaN(reopeningDate.getTime())) {
      if (reopeningDate <= new Date()) {
        redirect("/");
      }
      validReopeningAt = reopeningDate.toISOString();
    }
  }

  const hasCountdown = Boolean(validReopeningAt);

  return (
    <div className="min-h-screen bg-[#F4F7F0] flex items-center justify-center px-4 py-12 relative">
      <MaintenanceSecretAccess />
      <div className="max-w-md w-full">
        {/* Carte principale */}
        <div className="bg-white border border-red-200 rounded-3xl p-8 shadow-xl shadow-red-950/5 text-center space-y-6">
          {/* Badge statut rouge en direct */}
          <div className="flex justify-center">
            <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-red-600 text-white text-[11px] font-black uppercase tracking-wider shadow-sm shadow-red-600/30">
              <span className="w-2 h-2 rounded-full bg-white animate-ping" />
              <span>Maintenance en cours</span>
            </span>
          </div>

          {/* Icône */}
          <div className="flex justify-center">
            <div className="w-16 h-16 rounded-3xl bg-red-50 border border-red-200 flex items-center justify-center shadow-xs">
              <WrenchIcon className="w-8 h-8 text-red-600" />
            </div>
          </div>

          {/* Titre et message */}
          <div>
            <h1 className="text-xl font-black text-[#14201A] leading-tight">
              {settings.title}
            </h1>
            <p className="text-sm text-[#5B6B60] mt-2 leading-relaxed">
              {settings.message}
            </p>
          </div>

          {/* Compte à rebours */}
          {hasCountdown && validReopeningAt && (
            <div className="space-y-3 pt-1">
              <div className="flex items-center justify-center gap-2 text-xs font-black text-red-600 uppercase tracking-wider">
                <Clock className="w-3.5 h-3.5 text-red-600" />
                <span>Réouverture dans</span>
              </div>
              <MaintenanceCountdown reopeningAt={validReopeningAt} />
            </div>
          )}

          {!hasCountdown && (
            <p className="text-xs text-[#5B6B60] italic">
              La date de réouverture n&apos;a pas encore été communiquée.
            </p>
          )}

          {/* Bouton / bandeau rouge de statut */}
          <div className="pt-2">
            <div className="w-full py-3 px-4 rounded-2xl bg-red-600 text-white text-xs font-black tracking-wide flex items-center justify-center gap-2 shadow-md shadow-red-600/20">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>Accès temporairement suspendu</span>
            </div>
          </div>

          {/* Branding */}
          <div className="pt-2 border-t border-slate-100">
            <span className="text-xs font-black text-[#1B4D0F] tracking-widest uppercase">
              Vita Earn
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
