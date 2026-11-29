"use client";

import React, { createContext, useContext } from "react";
import {
  DEFAULT_TOGO_RATE,
  formatDisplayCurrency,
  type CurrencyRateInfo,
} from "@/lib/currency";

interface CurrencyContextValue {
  rateInfo: CurrencyRateInfo;
  formatMoney: (amountFcfa: number) => string;
}

const CurrencyContext = createContext<CurrencyContextValue>({
  rateInfo: DEFAULT_TOGO_RATE,
  formatMoney: (amountFcfa: number) => formatDisplayCurrency(amountFcfa, DEFAULT_TOGO_RATE),
});

export function CurrencyProvider({
  initialRateInfo,
  children,
}: {
  initialRateInfo?: CurrencyRateInfo | null;
  children: React.ReactNode;
}) {
  const rateInfo = initialRateInfo || DEFAULT_TOGO_RATE;

  const formatMoney = (amountFcfa: number) => formatDisplayCurrency(amountFcfa, rateInfo);

  return (
    <CurrencyContext.Provider value={{ rateInfo, formatMoney }}>
      {children}
    </CurrencyContext.Provider>
  );
}

export function useCurrency(): CurrencyContextValue {
  return useContext(CurrencyContext);
}
