import { NextResponse } from "next/server";
import { z } from "zod";
import { recordProductEngagement } from "@/lib/data/products-store";

const engageSchema = z.object({
  productId: z.string().trim().min(1).max(120),
  action: z.enum(["view", "like", "unlike"]),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = engageSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: "Paramètres invalides." },
        { status: 400 }
      );
    }

    const result = await recordProductEngagement(
      parsed.data.productId,
      parsed.data.action
    );

    if (!result.success) {
      return NextResponse.json(
        { ok: false, error: result.error || "Produit introuvable." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      ok: true,
      viewsCount: result.viewsCount,
      likesCount: result.likesCount,
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Erreur serveur." },
      { status: 500 }
    );
  }
}
