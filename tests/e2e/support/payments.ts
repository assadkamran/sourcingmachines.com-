import { sql } from "./local";

// The tests always use pretend payments. Afterwards the setting is as it was, for
// someone who tries Stripe's test cards in the local copy.
export default function usePretendPayments() {
  const secret = process.env.PAYMENTS_PRETEND_SECRET;
  if (!secret) throw new Error("First run: pnpm payments pretend");
  const set = (provider: string, value: string) =>
    sql(
      `update private.payment_settings set provider = '${provider}', secret = nullif('${value}', '')`,
    );
  const [provider, before] = sql(
    "select provider || '|' || coalesce(secret, '') from private.payment_settings",
  ).split("|") as [string, string];
  set("pretend", secret);
  return () => void set(provider, before);
}
