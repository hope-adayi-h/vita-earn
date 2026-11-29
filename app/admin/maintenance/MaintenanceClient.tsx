"use client";

import { useState, useTransition } from "react";
import {
  Power,
  Trash2,
  UserPlus,
  Save,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Info,
} from "lucide-react";
import {
  saveMaintenanceSettingsAction,
  addBypassUserAction,
  removeBypassUserAction,
} from "./actions";

interface MaintenanceClientProps {
  isActive: boolean;
  reopeningAt: string | null;
  title: string;
  message: string;
  bypassUserIds: string[];
  saved?: boolean;
  errorMessage?: string;
}

export function MaintenanceClient({
  isActive,
  reopeningAt,
  title,
  message,
  bypassUserIds,
  saved = false,
  errorMessage,
}: MaintenanceClientProps) {
  const [pending, startTransition] = useTransition();
  const [bypassInput, setBypassInput] = useState("");

  // Format datetime-local value from ISO string
  const toLocalDatetime = (iso: string | null) => {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  return (
    <div className="space-y-6">
      {/* Alerte d'erreur */}
      {errorMessage && (
        <div className="flex items-center gap-3 p-4 bg-red-50 border border-red-200 rounded-2xl text-red-800 text-sm font-semibold">
          <AlertTriangle className="w-5 h-5 text-red-600 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Alerte de succès */}
      {saved && (
        <div className="flex items-center gap-3 p-4 bg-emerald-50 border border-emerald-200 rounded-2xl text-emerald-800 text-sm font-semibold">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <span>Paramètres enregistrés avec succès.</span>
        </div>
      )}

      {/* Statut actuel */}
      <div
        className={`flex items-center gap-3 p-4 rounded-2xl border ${
          isActive
            ? "bg-red-50 border-red-200 text-red-800"
            : "bg-emerald-50 border-emerald-200 text-emerald-800"
        }`}
      >
        {isActive ? (
          <AlertTriangle className="w-5 h-5 text-red-500 shrink-0" />
        ) : (
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
        )}
        <div>
          <p className="font-black text-sm">
            {isActive ? "Site en maintenance" : "Site actif et accessible"}
          </p>
          <p className="text-xs opacity-80 mt-0.5">
            {isActive
              ? "Les utilisateurs non-bypass voient la page de maintenance."
              : "Tous les utilisateurs peuvent accéder normalement au site."}
          </p>
        </div>
      </div>

      {/* Formulaire principal */}
      <form
        action={saveMaintenanceSettingsAction}
        className="bg-white border border-slate-200 rounded-3xl p-6 space-y-5"
      >
        <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
          <Power className="w-4 h-4 text-[#0084FF]" />
          Paramètres de maintenance
        </h2>

        {/* Activer / Désactiver */}
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-2">
            Mode maintenance
          </label>
          <div className="flex gap-3">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                name="is_active"
                value="false"
                defaultChecked={!isActive}
                className="accent-emerald-600"
              />
              <span className="text-xs font-semibold text-slate-700">
                Site actif (normal)
              </span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                name="is_active"
                value="true"
                defaultChecked={isActive}
                className="accent-red-600"
              />
              <span className="text-xs font-semibold text-red-700">
                Activer la maintenance
              </span>
            </label>
          </div>
        </div>

        {/* Date de réouverture */}
        <div>
          <label
            htmlFor="reopening_at"
            className="block text-xs font-bold text-slate-700 mb-1.5"
          >
            <Clock className="inline w-3.5 h-3.5 mr-1 text-slate-500" />
            Date et heure de réouverture (optionnel)
          </label>
          <input
            type="datetime-local"
            id="reopening_at"
            name="reopening_at"
            defaultValue={toLocalDatetime(reopeningAt)}
            className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0084FF]/30"
          />
          <p className="text-[11px] text-slate-400 mt-1">
            Si renseigné, le site se rouvre automatiquement à cette date.
            Laissez vide pour pas de compte à rebours.
          </p>
        </div>

        {/* Titre affiché */}
        <div>
          <label
            htmlFor="title"
            className="block text-xs font-bold text-slate-700 mb-1.5"
          >
            Titre de la page maintenance
          </label>
          <input
            type="text"
            id="title"
            name="title"
            defaultValue={title}
            maxLength={120}
            className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0084FF]/30"
          />
        </div>

        {/* Message affiché */}
        <div>
          <label
            htmlFor="message"
            className="block text-xs font-bold text-slate-700 mb-1.5"
          >
            Message affiché aux utilisateurs
          </label>
          <textarea
            id="message"
            name="message"
            defaultValue={message}
            rows={3}
            maxLength={500}
            className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0084FF]/30 resize-none"
          />
        </div>

        <button
          type="submit"
          disabled={pending}
          className="flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-[#0084FF] hover:bg-blue-600 text-white text-xs font-black transition-all disabled:opacity-60 cursor-pointer"
        >
          <Save className="w-4 h-4" />
          {pending ? "Enregistrement..." : "Enregistrer les paramètres"}
        </button>
      </form>

      {/* Utilisateurs en bypass */}
      <div className="bg-white border border-slate-200 rounded-3xl p-6 space-y-4">
        <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
          <UserPlus className="w-4 h-4 text-[#0084FF]" />
          Utilisateurs exemptés de la maintenance
        </h2>

        <div className="flex items-start gap-2 p-3 bg-blue-50 rounded-xl border border-blue-100">
          <Info className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
          <p className="text-xs text-blue-700">
            Les utilisateurs listés ici peuvent accéder au site normalement même
            pendant la maintenance. Entrez leur UUID Supabase.
          </p>
        </div>

        {/* Ajouter un bypass */}
        <form
          action={addBypassUserAction}
          className="flex gap-2"
          onSubmit={() =>
            startTransition(() => {
              setBypassInput("");
            })
          }
        >
          <input
            type="text"
            name="user_id"
            value={bypassInput}
            onChange={(e) => setBypassInput(e.target.value)}
            placeholder="UUID de l'utilisateur (ex: 333d799b-...)"
            className="flex-1 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0084FF]/30"
          />
          <button
            type="submit"
            disabled={!bypassInput.trim() || pending}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0084FF] hover:bg-blue-600 text-white text-xs font-black disabled:opacity-50 cursor-pointer transition-all"
          >
            <UserPlus className="w-3.5 h-3.5" />
            Ajouter
          </button>
        </form>

        {/* Liste des bypass */}
        {bypassUserIds.length === 0 ? (
          <p className="text-xs text-slate-400 italic">
            Aucun utilisateur exempté pour l&apos;instant.
          </p>
        ) : (
          <ul className="space-y-2">
            {bypassUserIds.map((uid) => (
              <li
                key={uid}
                className="flex items-center justify-between gap-2 px-3 py-2 bg-slate-50 rounded-xl border border-slate-200"
              >
                <span className="text-xs font-mono text-slate-700 truncate">
                  {uid}
                </span>
                <form action={removeBypassUserAction}>
                  <input type="hidden" name="user_id" value={uid} />
                  <button
                    type="submit"
                    className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 transition-colors cursor-pointer"
                    title="Retirer l'exemption"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
