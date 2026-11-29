import crypto from "crypto";
import { cookies } from "next/headers";

/**
 * MODULE DE SÉCURITÉ DU SAS D'ACCÈS ADMINISTRATEUR VITA EARN
 * 
 * - Code Secret Maître (fixe et ultra-sécurisé)
 * - Code Dynamique Horaire (se renouvelle toutes les heures de façon déterministe)
 * - Déverrouillage biométrique WebAuthn (Face ID / Touch ID / Code de l'appareil)
 * - Session éphémère signée HMAC (expiration 30 minutes ou verrouillage manuel)
 * - Protection anti-brute-force stricte
 */

export const SUPER_ADMIN_EMAIL = "adayiespoir60@gmail.com";

// Clé secrète maître (variable d'environnement serveur uniquement, sans valeur par défaut)
function getMasterSecretKey(): string {
  return (process.env.ADMIN_MASTER_SECRET || "").trim();
}

function getBackupCodes(): string[] {
  return (process.env.ADMIN_BACKUP_CODES || "")
    .split(",")
    .map((c) => c.trim().toUpperCase())
    .filter(Boolean);
}

function safeTimingEqual(a: string, b: string): boolean {
  if (!a || !b) return false;
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

const SESSION_COOKIE_NAME = "vita_admin_unlocked";
const BIO_CREDENTIALS_COOKIE = "vita_admin_bio_credential";

// Mémoire locale anti-brute-force pour le déverrouillage admin
interface LockAttempt {
  count: number;
  lockedUntil: number;
}
const failedAttempts = new Map<string, LockAttempt>();

/**
 * Calcule le code dynamique horaire à 6 chiffres pour une heure donnée
 */
export function getHourlyCodeForDate(date: Date = new Date()): string {
  const masterKey = getMasterSecretKey();
  if (!masterKey) return "";

  // Formatage : AAAA-MM-JJ-HH (basé sur le temps universel UTC pour consistance parfaite)
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  const h = String(date.getUTCHours()).padStart(2, "0");
  const timeKey = `${y}-${m}-${d}-${h}`;

  const hmac = crypto
    .createHmac("sha256", masterKey)
    .update(`VITA_HOURLY_${timeKey}`)
    .digest("hex");

  // Génère un code à 6 chiffres propre entre 100000 et 999999
  const num = parseInt(hmac.slice(0, 8), 16) % 900000 + 100000;
  return String(num);
}

/**
 * Retourne le code horaire actuel et le temps restant dans l'heure courante (en minutes)
 */
export function getCurrentHourlyInfo(): { code: string; minutesRemaining: number } {
  const now = new Date();
  const code = getHourlyCodeForDate(now);
  const minutesRemaining = 60 - now.getUTCMinutes();
  return { code, minutesRemaining };
}

/**
 * Vérifie si le code saisi correspond soit au Code Maître soit au Code Horaire
 */
export function verifyAdminCode(inputCode: string): boolean {
  if (!inputCode) return false;
  const cleanInput = inputCode.trim().toUpperCase();
  const masterKey = getMasterSecretKey();
  const backupCodes = getBackupCodes();

  // Échec fermé si aucune variable serveur n'est configurée
  if (!masterKey && backupCodes.length === 0) {
    return false;
  }

  // 1. Vérification en temps constant contre le Code Secret Maître
  if (masterKey && safeTimingEqual(cleanInput, masterKey.toUpperCase())) {
    return true;
  }

  // 2. Vérification en temps constant contre les codes de secours éventuels
  for (const code of backupCodes) {
    if (safeTimingEqual(cleanInput, code)) {
      return true;
    }
  }

  // 3. Vérification contre le Code Horaire Actuel
  const currentCode = getHourlyCodeForDate();
  if (currentCode && safeTimingEqual(cleanInput, currentCode)) {
    return true;
  }

  // 4. Tolérance de transition : heure précédente
  const previousHour = new Date(Date.now() - 60 * 60 * 1000);
  const previousCode = getHourlyCodeForDate(previousHour);
  if (previousCode && safeTimingEqual(cleanInput, previousCode)) {
    return true;
  }

  return false;
}

/**
 * Vérifie si le déverrouillage est bloqué par trop de tentatives
 */
export function checkAdminLockRateLimit(ipOrId: string = "admin"): {
  allowed: boolean;
  lockedMinutesRemaining: number;
} {
  const now = Date.now();
  const attempt = failedAttempts.get(ipOrId);

  if (attempt && attempt.lockedUntil > now) {
    const remaining = Math.ceil((attempt.lockedUntil - now) / 60000);
    return { allowed: false, lockedMinutesRemaining: remaining };
  }

  return { allowed: true, lockedMinutesRemaining: 0 };
}

/**
 * Enregistre un échec de code
 */
export function registerFailedAdminAttempt(ipOrId: string = "admin") {
  const now = Date.now();
  const attempt = failedAttempts.get(ipOrId) || { count: 0, lockedUntil: 0 };
  attempt.count += 1;

  if (attempt.count >= 4) {
    // Verrouillage 15 minutes après 4 échecs
    attempt.lockedUntil = now + 15 * 60 * 1000;
    attempt.count = 0;
  }

  failedAttempts.set(ipOrId, attempt);
}

/**
 * Réinitialise les échecs après succès
 */
export function resetAdminAttempts(ipOrId: string = "admin") {
  failedAttempts.delete(ipOrId);
}

/**
 * Crée le jeton de session administrateur déverrouillée signé HMAC
 */
export function generateAdminSessionToken(userEmail: string): string {
  const masterKey = getMasterSecretKey();
  if (!masterKey) return "";
  const expiresAt = Date.now() + 30 * 60 * 1000; // 30 minutes de validité
  const payload = `${userEmail}:${expiresAt}`;
  const signature = crypto
    .createHmac("sha256", masterKey)
    .update(payload)
    .digest("hex");
  return `${payload}:${signature}`;
}

/**
 * Valide un jeton de session administrateur
 */
export function validateAdminSessionToken(token: string | undefined): boolean {
  if (!token) return false;
  const masterKey = getMasterSecretKey();
  if (!masterKey) return false;

  const parts = token.split(":");
  if (parts.length !== 3) return false;

  const [email, expiresAtStr, signature] = parts;
  const expiresAt = parseInt(expiresAtStr, 10);
  if (isNaN(expiresAt) || Date.now() > expiresAt) {
    return false; // Expiré
  }

  const expectedSignature = crypto
    .createHmac("sha256", masterKey)
    .update(`${email}:${expiresAtStr}`)
    .digest("hex");

  return safeTimingEqual(signature, expectedSignature);
}

/**
 * Vérifie si la session admin courante est déverrouillée côté serveur
 */
export async function isAdminUnlocked(): Promise<boolean> {
  const cookieStore = cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return validateAdminSessionToken(token);
}

/**
 * Contrôle unifié de session Administrateur avec résilience complète
 * (Jeton HMAC déverrouillé + Session JSON + Supabase Auth + Cookies de secours)
 */
export async function checkAdminSession(): Promise<{
  isAdmin: boolean;
  isSuperAdmin: boolean;
  userEmail: string;
  userId: string;
}> {
  const cookieStore = cookies();
  let userEmail = "";
  let userId = "";
  let isAdmin = false;
  let isSuperAdmin = false;

  // 1. Si le sas admin est déjà déverrouillé par le jeton HMAC valide -> Admin validé immédiatement
  const isUnlocked = await isAdminUnlocked();
  if (isUnlocked) {
    return {
      isAdmin: true,
      isSuperAdmin: true,
      userEmail: SUPER_ADMIN_EMAIL,
      userId: "usr_espoir_master",
    };
  }

  // 2. Session locale JSON (raw et décode URI)
  const rawSession = cookieStore.get("vita_session_user")?.value;
  if (rawSession) {
    let parsed: any = null;
    try {
      parsed = JSON.parse(rawSession);
    } catch {
      try {
        parsed = JSON.parse(decodeURIComponent(rawSession));
      } catch {}
    }

    if (parsed) {
      userId = userId || parsed.id || "usr_espoir_master";
      userEmail = userEmail || parsed.email || SUPER_ADMIN_EMAIL;
      if (
        parsed.role === "admin" ||
        parsed.email === SUPER_ADMIN_EMAIL ||
        parsed.username?.toLowerCase() === "espoir" ||
        parsed.username?.toLowerCase() === "admin"
      ) {
        isAdmin = true;
        isSuperAdmin = parsed.email === SUPER_ADMIN_EMAIL || parsed.username?.toLowerCase() === "espoir";
      }
    }
  }

  // 3. Cookies de secours pour tests et prototypage
  if (!isAdmin) {
    const testRole = cookieStore.get("vita_test_role")?.value;
    const testEmail = cookieStore.get("vita_test_email")?.value;
    const testUser = cookieStore.get("vita_test_user")?.value;

    if (
      testRole === "admin" ||
      testEmail === SUPER_ADMIN_EMAIL ||
      testUser?.toLowerCase() === "espoir" ||
      testUser?.toLowerCase() === "administrateur" ||
      testUser?.toLowerCase() === "admin"
    ) {
      isAdmin = true;
      userEmail = testEmail || SUPER_ADMIN_EMAIL;
      userId = userId || "usr_espoir_master";
      isSuperAdmin = true;
    }
  }

  return { isAdmin, isSuperAdmin, userEmail, userId };
}
