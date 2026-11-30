"use client";

import { useState, useEffect } from "react";
import {
  X,
  MessageSquare,
  ExternalLink,
  Send,
  Users,
  ShieldCheck,
  GraduationCap,
} from "lucide-react";
import {
  getCommunitySettingsAction,
  type CommunitySettings,
} from "@/lib/actions/support";

interface CommunityModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function CommunityModal({ isOpen, onClose }: CommunityModalProps) {
  const [links, setLinks] = useState<CommunitySettings>({
    whatsappChannelUrl: "https://whatsapp.com/channel/0029Vaexample",
    telegramChannelUrl: "https://t.me/vitaearn_officiel",
    formationsCommunityUrl: "https://chat.whatsapp.com/example",
  });

  useEffect(() => {
    if (isOpen) {
      getCommunitySettingsAction().then((res) => {
        if (res) setLinks(res);
      });
    }
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Fond obscurci */}
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-xs transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Boîte modale */}
      <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl overflow-hidden z-10 max-h-[90vh] flex flex-col border border-gray-100 animate-in fade-in zoom-in-95 duration-200">
        {/* En-tête vert */}
        <div className="p-4 sm:p-5 bg-vita-deep text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
              <Users className="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold">Centre Communautaire</h2>
              <p className="text-xs text-white/80">Canaux officiels & Accompagnement Formations</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white/10 text-white hover:bg-white/20 transition-colors"
            aria-label="Fermer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Contenu */}
        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto">
          <div className="p-3.5 bg-vita-surface rounded-xl border border-vita-border/80 flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-vita-medium shrink-0 mt-0.5" />
            <p className="text-xs text-vita-text leading-relaxed">
              Rejoignez nos canaux officiels pour suivre les annonces importantes, les preuves de retrait en direct, et poser vos questions sur les formations.
            </p>
          </div>

          <div className="space-y-3">
            {/* 1. Chaîne WhatsApp */}
            <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/50 hover:bg-emerald-50 transition-colors">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                    <MessageSquare className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-gray-900">Chaîne WhatsApp Officielle</h3>
                    <p className="text-[11px] text-gray-600">Actualités, plannings & alertes gains</p>
                  </div>
                </div>
                <span className="text-[10px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full">
                  Officiel
                </span>
              </div>
              {links.whatsappChannelUrl ? (
                <a
                  href={links.whatsappChannelUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full mt-2 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs transition-colors"
                >
                  <span>Rejoindre la Chaîne WhatsApp</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              ) : (
                <span className="w-full mt-2 inline-flex items-center justify-center px-4 py-2.5 rounded-xl bg-gray-200 text-gray-500 font-bold text-xs cursor-not-allowed">
                  Lien bientôt disponible
                </span>
              )}
            </div>

            {/* 2. Canal Telegram */}
            <div className="p-4 rounded-xl border border-sky-200 bg-sky-50/50 hover:bg-sky-50 transition-colors">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-full bg-sky-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                    <Send className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-gray-900">Canal Telegram Officiel</h3>
                    <p className="text-[11px] text-gray-600">Preuves de retrait, quiz & conseils</p>
                  </div>
                </div>
                <span className="text-[10px] font-bold text-sky-800 bg-sky-100 px-2 py-0.5 rounded-full">
                  Actif 24/7
                </span>
              </div>
              {links.telegramChannelUrl ? (
                <a
                  href={links.telegramChannelUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full mt-2 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs shadow-xs transition-colors"
                >
                  <span>Rejoindre le Canal Telegram</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              ) : (
                <span className="w-full mt-2 inline-flex items-center justify-center px-4 py-2.5 rounded-xl bg-gray-200 text-gray-500 font-bold text-xs cursor-not-allowed">
                  Lien bientôt disponible
                </span>
              )}
            </div>

            {/* 3. Communauté d'Accompagnement des Formations */}
            <div className="p-4 rounded-xl border border-purple-200 bg-purple-50/50 hover:bg-purple-50 transition-colors">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-full bg-purple-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                    <GraduationCap className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-gray-900">Communauté Accompagnement Formations</h3>
                    <p className="text-[11px] text-gray-600">Posez vos questions concernant les formations du site</p>
                  </div>
                </div>
                <span className="text-[10px] font-bold text-purple-800 bg-purple-100 px-2 py-0.5 rounded-full">
                  Formations
                </span>
              </div>
              {links.formationsCommunityUrl ? (
                <a
                  href={links.formationsCommunityUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full mt-2 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs shadow-xs transition-colors"
                >
                  <span>Rejoindre la Communauté Formations</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              ) : (
                <span className="w-full mt-2 inline-flex items-center justify-center px-4 py-2.5 rounded-xl bg-gray-200 text-gray-500 font-bold text-xs cursor-not-allowed">
                  Lien bientôt disponible
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Pied */}
        <div className="p-3.5 bg-gray-50 border-t border-gray-100 text-center">
          <button
            type="button"
            onClick={onClose}
            className="text-xs font-semibold text-gray-600 hover:text-gray-900 transition-colors"
          >
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
}
