import "server-only";

import fs from "fs";
import path from "path";
import os from "os";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { findUserByIdentifier } from "@/lib/auth/local-store";
import { resolveUserCountry } from "@/lib/countries";
import {
  DEFAULT_CURRENCY_RATES,
  DEFAULT_TOGO_RATE,
  getDefaultCurrencyRate,
  type CurrencyRateInfo,
} from "@/lib/currency";

function getRatesFilePath(): string {
  try {
    const localDir = path.join(process.cwd(), "data");
    if (!fs.existsSync(localDir)) fs.mkdirSync(localDir, { recursive: true });
    return path.join(localDir, "currency_rates.json");
  } catch {
    const tmpDir = path.join(os.tmpdir(), "vita_earn_data");
    if (!fs.existsSync(tmpDir)) {
      try {
        fs.mkdirSync(tmpDir, { recursive: true });
      } catch {}
    }
    return path.join(tmpDir, "currency_rates.json");
  }
}

function readLocalRates(): CurrencyRateInfo[] {
  try {
    const fp = getRatesFilePath();
    if (fs.existsSync(fp)) {
      const parsed = JSON.parse(fs.readFileSync(fp, "utf-8"));
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed as CurrencyRateInfo[];
      }
    }
  } catch {}
  return DEFAULT_CURRENCY_RATES;
}

function writeLocalRates(rates: CurrencyRateInfo[]): void {
  try {
    fs.writeFileSync(getRatesFilePath(), JSON.stringify(rates, null, 2), "utf-8");
  } catch {}
}

/**
 * Récupère tous les taux de change fixes par pays (Supabase -> fallback local -> défauts)
 */
export async function getAllCurrencyRates(): Promise<CurrencyRateInfo[]> {
  const isConfigured =
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
    !process.env.NEXT_PUBLIC_SUPABASE_URL?.includes("placeholder");

  if (isConfigured) {
    try {
      const adminClient = createAdminClient();
      const { data, error } = await adminClient
        .from("country_currency_rates")
        .select("country_code, country_name, currency_code, currency_symbol, rate_from_fcfa, decimals")
        .order("country_name", { ascending: true });

      if (!error && Array.isArray(data) && data.length > 0) {
        const mapped: CurrencyRateInfo[] = data.map((row) => ({
          countryCode: String(row.country_code),
          countryName: String(row.country_name),
          currencyCode: String(row.currency_code),
          currencySymbol: String(row.currency_symbol),
          rateFromFcfa: Number(row.rate_from_fcfa) || 1,
          decimals: Number(row.decimals) || 0,
        }));
        writeLocalRates(mapped);
        return mapped;
      }
    } catch {}
  }

  return readLocalRates();
}

/**
 * Met à jour un taux de change fixe (réservé à l'administration)
 */
export async function updateCurrencyRateInStore(input: {
  countryCode: string;
  rateFromFcfa: number;
  currencySymbol?: string;
  decimals?: number;
}): Promise<{ ok: boolean; error?: string; rates?: CurrencyRateInfo[] }> {
  const code = input.countryCode.trim().toUpperCase();
  if (!code || !Number.isFinite(input.rateFromFcfa) || input.rateFromFcfa <= 0) {
    return { ok: false, error: "Taux de change invalide (doit être strictement positif)." };
  }

  const currentRates = await getAllCurrencyRates();
  const target =
    currentRates.find((r) => r.countryCode === code) ||
    DEFAULT_CURRENCY_RATES.find((r) => r.countryCode === code);

  if (!target) {
    return { ok: false, error: "Pays introuvable." };
  }

  const updatedItem: CurrencyRateInfo = {
    ...target,
    rateFromFcfa: input.rateFromFcfa,
    currencySymbol: input.currencySymbol?.trim() || target.currencySymbol,
    decimals:
      typeof input.decimals === "number" && input.decimals >= 0 && input.decimals <= 4
        ? Math.floor(input.decimals)
        : target.decimals,
  };

  const nextRates = currentRates.some((r) => r.countryCode === code)
    ? currentRates.map((r) => (r.countryCode === code ? updatedItem : r))
    : [...currentRates, updatedItem];

  writeLocalRates(nextRates);

  const isConfigured =
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
    !process.env.NEXT_PUBLIC_SUPABASE_URL?.includes("placeholder");

  if (isConfigured) {
    try {
      const adminClient = createAdminClient();
      await adminClient.from("country_currency_rates").upsert(
        {
          country_code: updatedItem.countryCode,
          country_name: updatedItem.countryName,
          currency_code: updatedItem.currencyCode,
          currency_symbol: updatedItem.currencySymbol,
          rate_from_fcfa: updatedItem.rateFromFcfa,
          decimals: updatedItem.decimals,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "country_code" }
      );
    } catch {}
  }

  return { ok: true, rates: nextRates };
}

/**
 * Résout la devise d'affichage de l'utilisateur connecté côté serveur.
 * Priorité : profiles.country en base de données -> store local -> cookie -> Togo.
 */
export async function getCurrentUserCurrencyRate(): Promise<CurrencyRateInfo> {
  try {
    const cookieStore = cookies();
    const sessionUserCookie = cookieStore.get("vita_session_user")?.value;
    const testUser = cookieStore.get("vita_test_user")?.value;

    let userId = "";
    let fallbackCountry = "";
    let fallbackPhone = "";
    let identifier = testUser || "";

    if (sessionUserCookie) {
      try {
        const parsed = JSON.parse(sessionUserCookie);
        userId = String(parsed.id || "");
        fallbackCountry = String(parsed.country || "");
        fallbackPhone = String(parsed.phone || "");
        identifier = String(parsed.email || parsed.username || parsed.id || identifier);
      } catch {
        try {
          const parsed = JSON.parse(decodeURIComponent(sessionUserCookie));
          userId = String(parsed.id || "");
          fallbackCountry = String(parsed.country || "");
          fallbackPhone = String(parsed.phone || "");
          identifier = String(parsed.email || parsed.username || parsed.id || identifier);
        } catch {}
      }
    }

    const isConfigured =
      Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
      !process.env.NEXT_PUBLIC_SUPABASE_URL?.includes("placeholder");

    if (isConfigured) {
      try {
        const supabase = createClient();
        const {
          data: { user: authUser },
        } = await supabase.auth.getUser();
        if (authUser?.id) {
          userId = authUser.id;
        }
      } catch {}

      if (userId && userId.includes("-")) {
        try {
          const adminClient = createAdminClient();
          const { data: prof } = await adminClient
            .from("profiles")
            .select("country, phone")
            .eq("id", userId)
            .maybeSingle();

          if (prof) {
            if (prof.country) fallbackCountry = prof.country;
            if (prof.phone) fallbackPhone = prof.phone;
          }
        } catch {}
      }
    }

    // Vérifier aussi le store local (mis à jour par l'admin)
    if (identifier || userId) {
      const localU = findUserByIdentifier(identifier || userId);
      if (localU?.country && (!isConfigured || !userId.includes("-"))) {
        fallbackCountry = localU.country;
      }
      if (localU?.phone && !fallbackPhone) {
        fallbackPhone = localU.phone;
      }
    }

    if (!fallbackCountry && !fallbackPhone) {
      return DEFAULT_TOGO_RATE;
    }

    const countryInfo = resolveUserCountry(fallbackCountry, fallbackPhone);
    const allRates = await getAllCurrencyRates();
    const matched = allRates.find((r) => r.countryCode === countryInfo.code);
    return matched || getDefaultCurrencyRate(countryInfo.code, fallbackPhone);
  } catch {
    return DEFAULT_TOGO_RATE;
  }
}
