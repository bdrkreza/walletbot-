import { createHmac } from "node:crypto";

/**
 * The account's password for this number and PIN. The secret is PIN_PEPPER; without it the
 * service role key, which only the server has too. Changing the secret makes every PIN fail
 * (each can be set again through the recovery email), so set PIN_PEPPER once and keep it.
 */
export function pinPassword(phone: string, pin: string, secret: string): string {
  return createHmac("sha256", secret).update(`walletbot-pin:v1:${phone}:${pin}`).digest("base64url");
}

export function pinSecret(): string | null {
  return process.env.PIN_PEPPER || process.env.SUPABASE_SERVICE_ROLE_KEY || null;
}
