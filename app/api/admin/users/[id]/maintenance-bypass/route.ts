import { NextRequest, NextResponse } from "next/server";
import { checkAdminSession, isAdminUnlocked } from "@/lib/security/admin-lock";
import { verifyAdminOrigin } from "@/lib/security/csrf";
import {
  addMaintenanceBypass,
  removeMaintenanceBypass,
} from "@/lib/data/maintenance-store";

async function requireAdmin() {
  const { isAdmin } = await checkAdminSession();
  const unlocked = await isAdminUnlocked();
  return isAdmin && unlocked;
}

// POST /api/admin/users/[id]/maintenance-bypass
// body: { action: "add" | "remove" }
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!verifyAdminOrigin(request)) {
    return NextResponse.json({ error: "Origine non autorisée" }, { status: 403 });
  }
  const isAdmin = await requireAdmin();
  if (!isAdmin) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 403 });
  }

  const { id: userId } = await params;
  if (!userId) {
    return NextResponse.json(
      { error: "Identifiant utilisateur manquant" },
      { status: 400 }
    );
  }

  let body: { action?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Corps invalide" }, { status: 400 });
  }

  const action = body.action;
  if (action !== "add" && action !== "remove") {
    return NextResponse.json(
      { error: "Action invalide (add | remove)" },
      { status: 400 }
    );
  }

  try {
    if (action === "add") {
      await addMaintenanceBypass(userId);
    } else {
      await removeMaintenanceBypass(userId);
    }
    return NextResponse.json({ ok: true, action, userId });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erreur inconnue";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
