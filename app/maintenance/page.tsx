import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getMaintenanceSettings } from "@/lib/data/maintenance-store";
import { MaintenanceCountdown } from "@/components/MaintenanceCountdown";
import { WrenchIcon, Clock } from "lucide-react";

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
    <div className="min-h-screen bg-[#F4F7F0] flex items-center justify-center px-4 py-16">
      <div className="max-w-md w-full">
        {/* Carte principale */}
        <div className="bg-white border border-[#2F7A1A]/15 rounded-3xl p-8 shadow-lg text-center space-y-6">
          {/* Icône */}
          <div className="flex justify-center">
            <div className="w-16 h-16 rounded-3xl bg-[#F4F7F0] border border-[#2F7A1A]/20 flex items-center justify-center">
              <WrenchIcon className="w-8 h-8 text-[#2F7A1A]" />
            </div>
          </div>

          {/* Titre */}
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
            <div className="space-y-3">
              <div className="flex items-center justify-center gap-2 text-xs font-bold text-[#5B6B60] uppercase tracking-wider">
                <Clock className="w-3.5 h-3.5 text-[#2F7A1A]" />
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

          {/* Branding */}
          <div className="pt-2 border-t border-[#F4F7F0]">
            <span className="text-xs font-black text-[#1B4D0F] tracking-widest uppercase">
              Vita Earn
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
