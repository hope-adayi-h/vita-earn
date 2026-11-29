import { formatFCFA } from "@/lib/utils";
import { resolveUserCountry } from "@/lib/countries";

export interface CurrencyRateInfo {
  countryCode: string;
  countryName: string;
  currencyCode: string;
  currencySymbol: string;
  rateFromFcfa: number;
  decimals: number;
}

export const DEFAULT_CURRENCY_RATES: CurrencyRateInfo[] = [
  { countryCode: "TG", countryName: "Togo", currencyCode: "XOF", currencySymbol: "FCFA", rateFromFcfa: 1, decimals: 0 },
  { countryCode: "BJ", countryName: "Bénin", currencyCode: "XOF", currencySymbol: "FCFA", rateFromFcfa: 1, decimals: 0 },
  { countryCode: "BF", countryName: "Burkina Faso", currencyCode: "XOF", currencySymbol: "FCFA", rateFromFcfa: 1, decimals: 0 },
  { countryCode: "CI", countryName: "Côte d'Ivoire", currencyCode: "XOF", currencySymbol: "FCFA", rateFromFcfa: 1, decimals: 0 },
  { countryCode: "ML", countryName: "Mali", currencyCode: "XOF", currencySymbol: "FCFA", rateFromFcfa: 1, decimals: 0 },
  { countryCode: "NE", countryName: "Niger", currencyCode: "XOF", currencySymbol: "FCFA", rateFromFcfa: 1, decimals: 0 },
  { countryCode: "SN", countryName: "Sénégal", currencyCode: "XOF", currencySymbol: "FCFA", rateFromFcfa: 1, decimals: 0 },
  { countryCode: "CM", countryName: "Cameroun", currencyCode: "XAF", currencySymbol: "FCFA", rateFromFcfa: 1, decimals: 0 },
  { countryCode: "CG", countryName: "Congo-Brazzaville", currencyCode: "XAF", currencySymbol: "FCFA", rateFromFcfa: 1, decimals: 0 },
  { countryCode: "GA", countryName: "Gabon", currencyCode: "XAF", currencySymbol: "FCFA", rateFromFcfa: 1, decimals: 0 },
  { countryCode: "TD", countryName: "Tchad", currencyCode: "XAF", currencySymbol: "FCFA", rateFromFcfa: 1, decimals: 0 },
  { countryCode: "CD", countryName: "Congo-Kinshasa (RDC)", currencyCode: "CDF", currencySymbol: "FC", rateFromFcfa: 4.65, decimals: 0 },
  { countryCode: "XC", countryName: "RDC (USD)", currencyCode: "USD", currencySymbol: "$", rateFromFcfa: 0.00165, decimals: 2 },
  { countryCode: "XY", countryName: "Crypto (USDT / Stablecoin)", currencyCode: "USD", currencySymbol: "$", rateFromFcfa: 0.00165, decimals: 2 },
  { countryCode: "XX", countryName: "International (Carte Bancaire)", currencyCode: "USD", currencySymbol: "$", rateFromFcfa: 0.00165, decimals: 2 },
  { countryCode: "GH", countryName: "Ghana", currencyCode: "GHS", currencySymbol: "GH₵", rateFromFcfa: 0.025, decimals: 2 },
  { countryCode: "GN", countryName: "Guinée", currencyCode: "GNF", currencySymbol: "FG", rateFromFcfa: 14.2, decimals: 0 },
  { countryCode: "KE", countryName: "Kenya", currencyCode: "KES", currencySymbol: "KSh", rateFromFcfa: 0.215, decimals: 2 },
  { countryCode: "MW", countryName: "Malawi", currencyCode: "MWK", currencySymbol: "MK", rateFromFcfa: 2.88, decimals: 2 },
  { countryCode: "MZ", countryName: "Mozambique", currencyCode: "MZN", currencySymbol: "MT", rateFromFcfa: 0.105, decimals: 2 },
  { countryCode: "NG", countryName: "Nigéria", currencyCode: "NGN", currencySymbol: "₦", rateFromFcfa: 2.65, decimals: 2 },
  { countryCode: "UG", countryName: "Ouganda", currencyCode: "UGX", currencySymbol: "USh", rateFromFcfa: 6.1, decimals: 0 },
  { countryCode: "RW", countryName: "Rwanda", currencyCode: "RWF", currencySymbol: "FRw", rateFromFcfa: 2.25, decimals: 0 },
  { countryCode: "SL", countryName: "Sierra Leone", currencyCode: "SLE", currencySymbol: "Le", rateFromFcfa: 0.037, decimals: 2 },
  { countryCode: "TZ", countryName: "Tanzanie", currencyCode: "TZS", currencySymbol: "TSh", rateFromFcfa: 4.35, decimals: 0 },
  { countryCode: "ZM", countryName: "Zambie", currencyCode: "ZMW", currencySymbol: "ZK", rateFromFcfa: 0.044, decimals: 2 },
];

export const DEFAULT_TOGO_RATE: CurrencyRateInfo = DEFAULT_CURRENCY_RATES[0];

/**
 * Retourne la configuration de devise par défaut pour un pays donné (code ISO, nom ou téléphone).
 */
export function getDefaultCurrencyRate(country?: string | null, phone?: string | null): CurrencyRateInfo {
  const resolved = resolveUserCountry(country, phone);
  const found = DEFAULT_CURRENCY_RATES.find((r) => r.countryCode === resolved.code);
  if (found) return found;

  if (resolved.currency === "XOF" || resolved.currency === "XAF") {
    return {
      countryCode: resolved.code,
      countryName: resolved.name,
      currencyCode: resolved.currency,
      currencySymbol: "FCFA",
      rateFromFcfa: 1,
      decimals: 0,
    };
  }

  return DEFAULT_TOGO_RATE;
}

/**
 * Formate un montant stocké en FCFA dans la devise d'affichage du pays de l'utilisateur.
 * Pour les pays de la zone FCFA (taux = 1, symbole FCFA), retourne exactement formatFCFA()
 * afin que le Togo et les pays FCFA s'affichent strictement comme aujourd'hui.
 */
export function formatDisplayCurrency(
  amountFcfa: number,
  rateInfo?: CurrencyRateInfo | null
): string {
  const safeAmount = Number.isFinite(amountFcfa) ? amountFcfa : 0;

  if (
    !rateInfo ||
    ((rateInfo.currencyCode === "XOF" || rateInfo.currencyCode === "XAF") &&
      rateInfo.rateFromFcfa === 1)
  ) {
    return formatFCFA(safeAmount);
  }

  const converted = safeAmount * rateInfo.rateFromFcfa;
  const decimals = Math.max(0, Math.min(4, Math.floor(rateInfo.decimals || 0)));
  const factor = Math.pow(10, decimals);
  const rounded = Math.round(converted * factor) / factor;

  const formattedNumber = new Intl.NumberFormat("fr-FR", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(rounded);

  return `${formattedNumber} ${rateInfo.currencySymbol}`;
}

/**
 * Retourne uniquement la valeur numérique convertie et formatée (sans symbole)
 * Utile pour les cartes du tableau de bord qui affichent le code devise séparément.
 */
export function formatConvertedNumber(
  amountFcfa: number,
  rateInfo?: CurrencyRateInfo | null
): string {
  const safeAmount = Number.isFinite(amountFcfa) ? amountFcfa : 0;
  if (
    !rateInfo ||
    ((rateInfo.currencyCode === "XOF" || rateInfo.currencyCode === "XAF") &&
      rateInfo.rateFromFcfa === 1)
  ) {
    return Math.round(safeAmount).toLocaleString("fr-FR");
  }

  const converted = safeAmount * rateInfo.rateFromFcfa;
  const decimals = Math.max(0, Math.min(4, Math.floor(rateInfo.decimals || 0)));
  const factor = Math.pow(10, decimals);
  const rounded = Math.round(converted * factor) / factor;

  return new Intl.NumberFormat("fr-FR", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(rounded);
}
