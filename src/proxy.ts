import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isOutage } from "@/lib/auth/outage";
import { isRefined } from "@/lib/seo";

const publicTables: Record<string, string> = {
  machines: "listings",
  categories: "categories",
  suppliers: "organizations",
  insights: "articles",
};

const entities: Record<string, string> = {
  machines: "listing",
  categories: "category",
  suppliers: "organization",
  insights: "article",
};

// An address that was changed leads to the present one. The database answers only
// when that page is public.
async function movedPage(request: NextRequest, section: string, slug: string) {
  const query = new URLSearchParams({
    entity: entities[section],
    old_slug: slug,
  });
  const response = await fetch(
    `${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/rpc/current_slug?${query}`,
    {
      headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY! },
      cache: "no-store",
      signal: AbortSignal.timeout(2000),
    },
  );
  const current: unknown = response.ok ? await response.json() : null;
  if (typeof current !== "string") return null;
  const target = new URL(request.url);
  target.pathname = target.pathname.replace(
    `/${section}/${slug}`,
    `/${section}/${current}`,
  );
  const moved = NextResponse.redirect(target, 301);
  // Browsers keep a 301 for good otherwise, also after the address is changed back.
  moved.headers.set("Cache-Control", "public, max-age=3600");
  return moved;
}

// Pages start streaming with status 200 before the database answers, so a missing
// or unpublished address gets its 404 here. If the check itself fails, the page
// decides.
async function publicPage(request: NextRequest) {
  const [, section = "", slug = ""] = request.nextUrl.pathname.split("/");
  const notFound = () => {
    const page = new URL("/not-found", request.url);
    // This is the server's own address, never the visitor's. Next.js takes it for
    // another server when it listens on 127.0.0.1, and calls it. Behind an HTTPS proxy
    // the address says https, which this server does not speak.
    page.protocol = "http:";
    return NextResponse.rewrite(page, { status: 404 });
  };
  if (!/^[a-z0-9-]{1,120}$/.test(slug)) return notFound();
  const visible =
    { categories: "is_active=is.true", insights: "status=eq.published" }[
      section
    ] ?? "status=eq.approved";

  try {
    const response = await fetch(
      `${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/${publicTables[section]}?select=id&slug=eq.${slug}&${visible}&limit=1`,
      {
        headers: {
          apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
        },
        cache: "no-store",
        signal: AbortSignal.timeout(2000),
      },
    );
    if (response.ok && (await response.json()).length === 0)
      return (await movedPage(request, section, slug)) ?? notFound();
  } catch (error) {
    console.error("Public address check failed", error);
  }
  return NextResponse.next();
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (/^\/(machines|categories|suppliers|insights)(\/|$)/.test(pathname)) {
    const response = ["/machines", "/suppliers", "/insights"].includes(pathname)
      ? NextResponse.next()
      : await publicPage(request);
    // Also in the page itself, but a header does not depend on how it is read.
    if (isRefined(request.nextUrl.searchParams.keys()))
      response.headers.set("X-Robots-Tag", "noindex, follow");
    // The quote form is on a public address but needs a fresh session. So does a
    // supplier's page for someone who is signed in: it shows their favorites.
    const needsSession =
      pathname.endsWith("/request-quote") ||
      (pathname.startsWith("/suppliers/") &&
        request.cookies.getAll().some(({ name }) => name.startsWith("sb-")));
    if ([301, 404].includes(response.status) || !needsSession) return response;
  }
  return sessionPage(request);
}

// Refreshes the session and sends visitors to sign-in early. This is not the
// permission check: each page, action and database policy decides again.
async function sessionPage(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isAdminArea = /^\/admin(\/|$)/.test(pathname);
  if (isAdminArea && process.env.ADMIN_ENABLED !== "true") {
    return new NextResponse("Not found", { status: 404 });
  }

  let response = NextResponse.next({ request });
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      global: {
        fetch: (input, init) =>
          fetch(input, {
            ...init,
            signal: init?.signal ?? AbortSignal.timeout(5000),
          }),
      },
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(cookiesToSet, headers) {
          for (const { name, value } of cookiesToSet) {
            request.cookies.set(name, value);
          }
          response = NextResponse.next({ request });
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
          for (const [key, value] of Object.entries(headers)) {
            response.headers.set(key, value);
          }
        },
      },
    },
  );

  const { data, error } = await supabase.auth.getUser();
  const isOpen =
    pathname.startsWith("/auth/") ||
    pathname.startsWith("/machines/") ||
    pathname.startsWith("/suppliers/") ||
    pathname === "/supplier/onboarding" ||
    pathname === "/supplier/claim";
  // Every action checks the session itself. Redirecting its request here would lose
  // what the person typed.
  const isAction = request.headers.has("next-action");
  // In an outage nobody can be recognised. The page then shows its error message.
  if (!data.user && !isOpen && !isAction && !isOutage(error)) {
    const signIn = new URL("/auth/sign-in", request.url);
    signIn.searchParams.set("next", isAdminArea ? "/admin" : pathname);
    return NextResponse.redirect(signIn);
  }
  // A supplier's page is public and says itself whether it may be indexed.
  if (!pathname.startsWith("/suppliers/"))
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
}

export const config = {
  matcher: [
    "/admin",
    "/admin/:path*",
    "/account",
    "/account/:path*",
    "/auth/:path*",
    "/buyer/:path*",
    "/checkout/:path*",
    "/supplier/:path*",
    "/machines",
    "/machines/:slug/:rest*",
    "/categories/:slug/:rest*",
    "/suppliers",
    "/suppliers/:slug/:rest*",
    "/insights",
    "/insights/:slug/:rest*",
  ],
};
