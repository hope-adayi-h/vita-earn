import Link from "next/link";
import {
  MessageSquare,
  Send,
  Users,
  ShieldCheck,
  ExternalLink,
  ChevronLeft,
  GraduationCap,
} from "lucide-react";
import { getCommunitySettingsAction } from "@/lib/actions/support";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Centre Communautaire — Vita Earn",
  description: "Rejoignez nos canaux officiels WhatsApp, Telegram et la communauté formations Vita Earn.",
};

export default async function CommunautePage() {
  const links = await getCommunitySettingsAction();

  return (
    <div className="min-h-screen bg-[#F4F7F0] py-6 sm:py-10 px-4">
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-vita-deep hover:underline"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Retour à l&apos;accueil</span>
          </Link>
          <span className="text-[11px] font-bold text-emerald-800 bg-emerald-100 px-2.5 py-1 rounded-full">
            Communauté Officielle
          </span>
        </div>

        <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-xs border border-gray-100 space-y-6">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-vita-surface text-vita-deep flex items-center justify-center shrink-0">
              <Users className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-vita-deep">Centre Communautaire</h1>
              <p className="text-xs sm:text-sm text-vita-muted">
                Nos canaux officiels WhatsApp, Telegram & Accompagnement Formations
              </p>
            </div>
          </div>

          <div className="p-4 bg-vita-surface rounded-2xl border border-vita-border/80 flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-vita-medium shrink-0 mt-0.5" />
            <p className="text-xs text-vita-text leading-relaxed">
              Pour votre sécurité, utilisez exclusivement les liens listés ici. Aucun administrateur officiel Vita Earn ne vous demandera votre mot de passe ou code secret.
            </p>
          </div>

          <div className="space-y-4">
            {/* 1. Chaîne WhatsApp Officielle */}
            <div className="p-5 rounded-2xl border border-emerald-200 bg-emerald-50/60 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                  <MessageSquare className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-sm sm:text-base font-bold text-gray-900">Chaîne WhatsApp Officielle</h2>
                  <p className="text-xs text-gray-600">Annonces, actualités de la plateforme & astuces</p>
                </div>
              </div>
              {links.whatsappChannelUrl ? (
                <a
                  href={links.whatsappChannelUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs transition-colors shrink-0"
                >
                  <span>Rejoindre la chaîne</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              ) : (
                <span className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-gray-200 text-gray-500 font-bold text-xs shrink-0">
                  Bientôt disponible
                </span>
              )}
            </div>

            {/* 2. Canal Telegram Officiel */}
            <div className="p-5 rounded-2xl border border-sky-200 bg-sky-50/60 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-full bg-sky-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                  <Send className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-sm sm:text-base font-bold text-gray-900">Canal Telegram Officiel</h2>
                  <p className="text-xs text-gray-600">Preuves de paiement, quiz & discussions VIP</p>
                </div>
              </div>
              {links.telegramChannelUrl ? (
                <a
                  href={links.telegramChannelUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs shadow-xs transition-colors shrink-0"
                >
                  <span>Rejoindre le canal Telegram</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              ) : (
                <span className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-gray-200 text-gray-500 font-bold text-xs shrink-0">
                  Bientôt disponible
                </span>
              )}
            </div>

            {/* 3. Communauté d'Accompagnement des Formations */}
            <div className="p-5 rounded-2xl border border-purple-200 bg-purple-50/60 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-full bg-purple-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                  <GraduationCap className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-sm sm:text-base font-bold text-gray-900">Communauté Accompagnement Formations</h2>
                  <p className="text-xs text-gray-600">Posez toutes vos questions concernant les formations disponibles sur le site</p>
                </div>
              </div>
              {links.formationsCommunityUrl ? (
                <a
                  href={links.formationsCommunityUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs shadow-xs transition-colors shrink-0"
                >
                  <span>Rejoindre la communauté</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              ) : (
                <span className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-gray-200 text-gray-500 font-bold text-xs shrink-0">
                  Bientôt disponible
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
