import "server-only";
import { headers } from "next/headers";

// Counts attempts in this server's memory. That is enough for one server; several
// servers would each count on their own, so they need a shared store. A restart
// clears the counts. Limits on quote requests, messages and listings are in the
// database instead.

type Entry = { count: number; resetAt: number };

const MAX_KEYS = 20_000;
const holder = globalThis as unknown as { rateLimits?: Map<string, Entry> };
const entries = (holder.rateLimits ??= new Map());

const MINUTE = 60_000;

export const limits = {
  signInPerPerson: { max: 10, windowMs: 15 * MINUTE },
  signInPerVisitor: { max: 60, windowMs: 15 * MINUTE },
  signUpPerVisitor: { max: 20, windowMs: 60 * MINUTE },
  emailPerVisitor: { max: 20, windowMs: 60 * MINUTE },
  emailPerAddress: { max: 5, windowMs: 60 * MINUTE },
  adminCode: { max: 10, windowMs: 15 * MINUTE },
  visits: { max: 600, windowMs: 10 * MINUTE },
};

// Records one attempt and says whether it is allowed.
export function allow(name: keyof typeof limits, who: string): boolean {
  const { max, windowMs } = limits[name];
  const key = `${name}:${who.toLowerCase()}`;
  const now = Date.now();
  let entry = entries.get(key);
  if (!entry || entry.resetAt <= now) {
    if (entries.size >= MAX_KEYS) makeRoom(now);
    entry = { count: 0, resetAt: now + windowMs };
    entries.set(key, entry);
  }
  entry.count += 1;
  return entry.count <= max;
}

export function forgive(name: keyof typeof limits, who: string) {
  entries.delete(`${name}:${who.toLowerCase()}`);
}

function makeRoom(now: number) {
  for (const [key, { resetAt }] of entries)
    if (resetAt <= now) entries.delete(key);
  // Still full, so this is a flood: drop the oldest tenth.
  if (entries.size >= MAX_KEYS)
    for (const key of [...entries.keys()].slice(0, MAX_KEYS / 10))
      entries.delete(key);
}

// The last address is the one our own proxy added or passed on. Earlier ones can be
// made up by the visitor. Check this again if another proxy is put in front.
export async function visitorAddress(): Promise<string> {
  const forwarded = (await headers()).get("x-forwarded-for");
  return forwarded?.split(",").at(-1)?.trim() || "unknown";
}
