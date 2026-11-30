import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { checkAdminSession, isAdminUnlocked } from "@/lib/security/admin-lock";
import { verifyAdminOrigin } from "@/lib/security/csrf";
import { createAdminClient } from "@/lib/supabase/admin";
import { updateUserCountry } from "@/lib/auth/local-store";
import { getCountryByCode, resolveUserCountry } from "@/lib/countries";

const updateCountrySchema = z.object({
  country: z.string().trim().min(2).max(80),
  identifier: z.string().trim().optional(),
});

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    if (!verifyAdminOrigin(req)) {
      return NextResponse.json(
        { error: "Origine de requête non autorisée." },
        { status: 403 }
      );
    }
    const { isAdmin, userEmail, userId: adminId } = await checkAdminSession();
    const unlocked = await isAdminUnlocked();
    if (!isAdmin || !unlocked) {
      return NextResponse.json(
        { error: "Accès refusé : privilèges administrateur requis." },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = updateCountrySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Pays invalide." }, { status: 400 });
    }

    const resolvedCountry =
      getCountryByCode(parsed.data.country) || resolveUserCountry(parsed.data.country);
    const countryCode = resolvedCountry.code;
    const targetUserId = params.id;

    const isConfigured =
      Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
      !process.env.NEXT_PUBLIC_SUPABASE_URL?.includes("placeholder");

    if (isConfigured && targetUserId && targetUserId.includes("-")) {
      const adminClient = createAdminClient();
      const { error: updateErr } = await adminClient
        .from("profiles")
        .update({ country: countryCode })
        .eq("id", targetUserId);

      if (updateErr) {
        return NextResponse.json(
          { error: "Impossible de mettre à jour le pays en base de données." },
          { status: 500 }
        );
      }

      await adminClient.from("audit_logs").insert({
        user_id: adminId || null,
        action: "admin_update_user_country",
        entity_type: "profiles",
        entity_id: targetUserId,
        payload: {
          admin_email: userEmail,
          target_user_id: targetUserId,
          new_country: countryCode,
          timestamp: new Date().toISOString(),
        },
      });
    }

    updateUserCountry(targetUserId, countryCode);
    if (parsed.data.identifier) {
      updateUserCountry(parsed.data.identifier, countryCode);
    }

    return NextResponse.json({
      success: true,
      country: countryCode,
      countryName: resolvedCountry.name,
      currency: resolvedCountry.currency,
      message: `Pays mis à jour : ${resolvedCountry.name} (${resolvedCountry.currency}).`,
    });
  } catch (err) {
    console.error("Erreur API admin update country:", err);
    return NextResponse.json({ error: "Erreur serveur." }, { status: 500 });
  }
}
