"use client";

import { useState } from "react";
import { Globe, Save, CheckCircle2, AlertCircle } from "lucide-react";
import type { CurrencyRateInfo } from "@/lib/currency";

interface AdminCurrencyRatesCardProps {
  initialRates: CurrencyRateInfo[];
}

export function AdminCurrencyRatesCard({ initialRates }: AdminCurrencyRatesCardProps) {
  const [rates, setRates] = useState<CurrencyRateInfo[]>(initialRates);
  const [savingCode, setSavingCode] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const handleFieldChange = (
    countryCode: string,
    field: "rateFromFcfa" | "currencySymbol" | "decimals",
    value: string
  ) => {
    setRates((prev) =>
      prev.map((r) => {
        if (r.countryCode !== countryCode) return r;
        if (field === "currencySymbol") return { ...r, currencySymbol: value };
        if (field === "decimals") return { ...r, decimals: Math.max(0, Math.min(4, Number(value) || 0)) };
        return { ...r, rateFromFcfa: Number(value) || 0 };
      })
    );
  };

  const handleSaveRow = async (rate: CurrencyRateInfo) => {
    setSavingCode(rate.countryCode);
    setFeedback(null);
    try {
      const resp = await fetch("/api/admin/currency-rates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          countryCode: rate.countryCode,
          rateFromFcfa: rate.rateFromFcfa,
          currencySymbol: rate.currencySymbol,
          decimals: rate.decimals,
        }),
      });
      const data = await resp.json();
      if (!resp.ok || !data.success) {
        setFeedback({ type: "error", text: data.error || "Erreur lors de la sauvegarde du taux." });
      } else {
        if (Array.isArray(data.rates)) setRates(data.rates);
        setFeedback({
          type: "success",
          text: `Taux mis à jour pour ${rate.countryName} (${rate.currencySymbol}).`,
        });
      }
    } catch {
      setFeedback({ type: "error", text: "Erreur réseau." });
    } finally {
      setSavingCode(null);
    }
  };

  return (
    <div className="bg-white rounded-3xl p-5 sm:p-6 shadow-sm border border-slate-100 space-y-4">
      <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
        <div className="w-10 h-10 rounded-2xl bg-blue-50 text-[#0084FF] flex items-center justify-center shrink-0">
          <Globe className="w-5 h-5" />
        </div>
        <div>
          <h2 className="text-base sm:text-lg font-black text-slate-900">
            Taux de change d&apos;affichage par pays (base 1 FCFA)
          </h2>
          <p className="text-xs text-slate-500">
            La base de données, SasPay et l&apos;admin restent en FCFA. Ces taux fixes convertissent uniquement l&apos;affichage utilisateur.
          </p>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-2xl text-xs font-bold flex items-center gap-2 ${
            feedback.type === "success"
              ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
              : "bg-red-50 text-red-800 border border-red-200"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead>
            <tr className="border-b border-slate-200 text-slate-500 uppercase text-[10px] font-bold">
              <th className="py-2 pr-3">Pays</th>
              <th className="py-2 px-2">Devise</th>
              <th className="py-2 px-2">Symbole</th>
              <th className="py-2 px-2">Taux (1 FCFA =)</th>
              <th className="py-2 px-2">Décimales</th>
              <th className="py-2 pl-2 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rates.map((r) => (
              <tr key={r.countryCode} className="hover:bg-slate-50/70">
                <td className="py-2.5 pr-3 font-bold text-slate-900">
                  {r.countryName} <span className="text-slate-400 font-normal">({r.countryCode})</span>
                </td>
                <td className="py-2.5 px-2 font-mono text-slate-600">{r.currencyCode}</td>
                <td className="py-2.5 px-2">
                  <input
                    type="text"
                    value={r.currencySymbol}
                    onChange={(e) => handleFieldChange(r.countryCode, "currencySymbol", e.target.value)}
                    className="w-20 px-2 py-1 rounded-lg border border-slate-200 text-xs font-bold text-slate-900"
                  />
                </td>
                <td className="py-2.5 px-2">
                  <input
                    type="number"
                    step="0.000001"
                    min="0.000001"
                    value={r.rateFromFcfa}
                    onChange={(e) => handleFieldChange(r.countryCode, "rateFromFcfa", e.target.value)}
                    className="w-28 px-2 py-1 rounded-lg border border-slate-200 text-xs font-bold text-slate-900"
                  />
                </td>
                <td className="py-2.5 px-2">
                  <input
                    type="number"
                    min="0"
                    max="4"
                    value={r.decimals}
                    onChange={(e) => handleFieldChange(r.countryCode, "decimals", e.target.value)}
                    className="w-16 px-2 py-1 rounded-lg border border-slate-200 text-xs font-bold text-slate-900"
                  />
                </td>
                <td className="py-2.5 pl-2 text-right">
                  <button
                    type="button"
                    onClick={() => handleSaveRow(r)}
                    disabled={savingCode === r.countryCode}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-[#0084FF] text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                  >
                    <Save className="w-3 h-3" />
                    <span>{savingCode === r.countryCode ? "..." : "Enregistrer"}</span>
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
