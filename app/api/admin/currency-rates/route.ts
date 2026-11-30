import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { checkAdminSession, isAdminUnlocked } from "@/lib/security/admin-lock";
import { verifyAdminOrigin } from "@/lib/security/csrf";
import {
  getAllCurrencyRates,
  updateCurrencyRateInStore,
} from "@/lib/data/currency-rates-store";

const updateRateSchema = z.object({
  countryCode: z.string().trim().min(2).max(4),
  rateFromFcfa: z.coerce.number().positive(),
  currencySymbol: z.string().trim().min(1).max(12).optional(),
  decimals: z.coerce.number().int().min(0).max(4).optional(),
});

export async function GET() {
  const { isAdmin } = await checkAdminSession();
  const unlocked = await isAdminUnlocked();
  if (!isAdmin || !unlocked) {
    return NextResponse.json({ error: "Non autorisé." }, { status: 403 });
  }
  const rates = await getAllCurrencyRates();
  return NextResponse.json({ rates });
}

export async function POST(req: NextRequest) {
  if (!verifyAdminOrigin(req)) {
    return NextResponse.json({ error: "Origine non autorisée." }, { status: 403 });
  }
  const { isAdmin } = await checkAdminSession();
  const unlocked = await isAdminUnlocked();
  if (!isAdmin || !unlocked) {
    return NextResponse.json({ error: "Non autorisé." }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const parsed = updateRateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Paramètres de taux invalides." },
      { status: 400 }
    );
  }

  const res = await updateCurrencyRateInStore(parsed.data);
  if (!res.ok) {
    return NextResponse.json({ error: res.error }, { status: 400 });
  }

  return NextResponse.json({ success: true, rates: res.rates });
}
