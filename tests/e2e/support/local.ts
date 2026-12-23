import { execFileSync } from "node:child_process";
import { createHmac, randomBytes } from "node:crypto";
import type { BrowserContext, Page } from "@playwright/test";
import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

process.loadEnvFile(".env.local");
export const API = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(API))
  throw new Error(
    "These tests write records. They only run on a local database.",
  );

export const NO_DATABASE = "http://127.0.0.1:3411";
const INBOX = "http://127.0.0.1:54324";
export const PASSWORD = `Probe-${randomBytes(9).toString("hex")}`;

// Everything the tests create carries one of these marks, and only that is removed.
export const unique = () => randomBytes(4).toString("hex");
export const testEmail = (name: string) => `e2e-${name}-${unique()}@probe.test`;
export const testTitle = (name: string) => `E2E Probe ${name} ${unique()}`;
export const slugOf = (title: string) => title.toLowerCase().replace(/ /g, "-");

export function sql(query: string): string {
  return execFileSync(
    "docker",
    [
      "exec",
      "-i",
      "supabase_db_sourcingmachines",
      "psql",
      "-U",
      "postgres",
    ].concat(["-qAt", "-v", "ON_ERROR_STOP=1"]),
    { input: query, encoding: "utf8" },
  ).trim();
}

export function totp(secret: string): string {
  const bits = [...secret.replace(/=+$/, "")]
    .map((c) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(c))
    .map((n) => n.toString(2).padStart(5, "0"))
    .join("");
  const key = Buffer.from(
    (bits.match(/.{8}/g) ?? []).map((byte) => parseInt(byte, 2)),
  );
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const hash = createHmac("sha1", key).update(counter).digest();
  const offset = hash[19] & 15;
  return String((hash.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(
    6,
    "0",
  );
}

type PersonOptions = {
  name?: string;
  country?: string;
  admin?: "with code" | "password only";
};

export type Person = {
  id: string;
  email: string;
  api: SupabaseClient<Database>;
  signIn: (context: BrowserContext) => Promise<void>;
};

// A confirmed account with a real session. Sign-up through the pages has its own test.
export async function person(
  label: string,
  { name, country = "DE", admin }: PersonOptions = {},
): Promise<Person> {
  const email = testEmail(label);
  let jar: { name: string; value: string }[] = [];
  const api = createServerClient<Database>(API, KEY, {
    cookies: {
      getAll: () => jar,
      setAll(changes) {
        for (const { name, value } of changes) {
          jar = jar.filter((cookie) => cookie.name !== name);
          if (value) jar.push({ name, value });
        }
      },
    },
  });
  const signUp = await api.auth.signUp({ email, password: PASSWORD });
  if (signUp.error) throw signUp.error;
  const id = signUp.data.user!.id;
  sql(`update auth.users set email_confirmed_at = now() where id = '${id}'`);
  if (name)
    sql(
      `update public.profiles set full_name = '${name}', country_code = '${country}' where id = '${id}'`,
    );
  if (admin) execFileSync("bash", ["scripts/grant-admin.sh", email]);
  const signIn = await api.auth.signInWithPassword({
    email,
    password: PASSWORD,
  });
  if (signIn.error) throw signIn.error;
  if (admin === "with code") {
    const factor = await api.auth.mfa.enroll({ factorType: "totp" });
    if (factor.error) throw factor.error;
    const check = await api.auth.mfa.challengeAndVerify({
      factorId: factor.data.id,
      code: totp(factor.data.totp.secret),
    });
    if (check.error) throw check.error;
  }
  // The client stores its cookies just after the call returns.
  await new Promise((resolve) => setTimeout(resolve, 200));
  return {
    id,
    email,
    api,
    signIn: (context) =>
      context.addCookies(
        jar.map(({ name, value }) => ({
          name,
          value: encodeURIComponent(value),
          domain: "127.0.0.1",
          path: "/",
        })),
      ),
  };
}

// An approved company with its people, made directly in the database.
export function company(name: string, members: Person[], status = "approved") {
  const title = testTitle(name);
  const id = sql(
    `insert into public.organizations (slug, name, status) values ('${slugOf(title)}', '${title}', '${status}') returning id`,
  );
  for (const { id: user } of members)
    sql(
      `insert into public.organization_members (organization_id, user_id, role) values ('${id}', '${user}', 'owner')`,
    );
  return { id, name: title };
}

export function listing(
  organizationId: string,
  name: string,
  status = "approved",
) {
  const title = testTitle(name);
  const id = sql(
    `insert into public.listings (organization_id, category_id, slug, title, condition, description, country_code, status, published_at)
     select '${organizationId}', c.id, '${slugOf(title)}', '${title}', 'new', 'A machine for tests.', 'CN', '${status}', now()
     from public.categories c where c.slug = 'cnc-metalworking' returning id`,
  );
  return { id, title, slug: slugOf(title) };
}

export function article(name: string, supplierId?: string) {
  const title = testTitle(name);
  const id = sql(
    `insert into public.articles (slug, title, excerpt, body, organization_id, status, published_at)
     values ('${slugOf(title)}', '${title}', 'A summary for tests.', '[
       {"type":"h2","text":[{"text":"Before you ask"}]},
       {"type":"p","text":[{"text":"See the "},{"text":"machines","href":"/machines"},{"text":"."}]},
       {"type":"ul","items":[[{"text":"Voltage"}],[{"text":"Weight"}]]},
       {"type":"table","hasHeader":true,"rows":[[[{"text":"Part"}],[{"text":"Size"}]],[[{"text":"Bed"}],[{"text":"2 m"}]]]}
     ]', ${supplierId ? `'${supplierId}'` : "null"}, 'published', now()) returning id`,
  );
  return { id, title, slug: slugOf(title) };
}

// Puts a listing on sale: 1,000.50 and 99.50 shipping, to Germany and France.
export const sell = (listingId: string, stock = 3) =>
  sql(`insert into public.listing_offers (listing_id, is_active, price, shipping_cost, currency, stock, countries, delivery_time, returns_policy, tax_note)
    values ('${listingId}', true, 1000.50, 99.50, 'EUR', ${stock}, '{DE,FR}', '4 weeks', 'Return it within 14 days.', 'Import duty is not included.')`);

export async function order(buyer: Person, listingId: string): Promise<string> {
  const { data, error } = await buyer.api.rpc("start_order", {
    listing: listingId,
    input: {
      request_key: crypto.randomUUID(),
      quantity: 1,
      expected_total: 1100,
      expected_currency: "EUR",
      ship_name: "Bo Buyer",
      ship_address: "Street 1",
      ship_city: "Berlin",
      ship_country: "DE",
      ship_phone: "+49 30 1234",
    },
  });
  if (error) throw error;
  return data;
}

type Mail = { subject: string; text: string; html: string };

export async function mailTo(address: string, subject: RegExp): Promise<Mail> {
  for (let attempt = 0; attempt < 40; attempt++) {
    for (const mail of await allMailTo(address))
      if (subject.test(mail.subject)) return mail;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`No email with subject ${subject}`);
}

export async function allMailTo(address: string): Promise<Mail[]> {
  const query = encodeURIComponent(`to:"${address}"`);
  const list = await (
    await fetch(`${INBOX}/api/v1/search?query=${query}`)
  ).json();
  return Promise.all(
    list.messages.map(async ({ ID }: { ID: string }) => {
      const mail = await (await fetch(`${INBOX}/api/v1/message/${ID}`)).json();
      return { subject: mail.Subject, text: mail.Text, html: mail.HTML };
    }),
  );
}

export const deliverMail = () =>
  execFileSync("node", ["scripts/send-local-mail.mjs", "--once"], {
    encoding: "utf8",
  });

// The path of the link in a sign-up or password email. Its host is the normal
// local address, not the test server.
export function linkIn({ html }: Mail): string {
  const link = /href="([^"]+)"/.exec(html)![1].replaceAll("&amp;", "&");
  return link.replace(/^https?:\/\/[^/]+/, "");
}

// Sends a captured form request again as somebody else, optionally changed.
export async function replay(
  page: Page,
  request: import("@playwright/test").Request,
  change: (body: string) => string = (body) => body,
): Promise<string> {
  const headers = await request.allHeaders();
  for (const key of Object.keys(headers))
    if (
      key.startsWith(":") ||
      ["content-length", "host", "cookie"].includes(key)
    )
      delete headers[key];
  const body = change(request.postDataBuffer()!.toString("latin1"));
  const response = await page.context().request.post(request.url(), {
    headers,
    data: Buffer.from(body, "latin1"),
    maxRedirects: 0,
  });
  return response.text();
}
