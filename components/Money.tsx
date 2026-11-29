"use client";

import { useCurrency } from "@/context/CurrencyContext";
import { formatDisplayCurrency, type CurrencyRateInfo } from "@/lib/currency";

interface MoneyProps {
  amount: number;
  rateInfo?: CurrencyRateInfo | null;
}

/**
 * Composant unique d'affichage de montant dans la devise du pays de l'utilisateur.
 * Les valeurs passées en prop restent toujours en FCFA (XOF).
 */
export function Money({ amount, rateInfo }: MoneyProps) {
  const { formatMoney } = useCurrency();
  if (rateInfo) {
    return <>{formatDisplayCurrency(amount, rateInfo)}</>;
  }
  return <>{formatMoney(amount)}</>;
}
