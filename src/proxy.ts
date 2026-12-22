import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isOutage } from "@/lib/auth/outage";

const publicTables: Record<string, string> = {
  machines: "listings",
  categories: "categories",
  suppliers: "organizations",
};

// Pages start streaming with status 200 before the database answers, so a missing
// or unpublished address gets its 404 here. If the check itself fails, the page
// decides.
async function publicPage(request: NextRequest) {
  const [, section = "", slug = ""] = request.nextUrl.pathname.split("/");
  const missing = () =>
    NextResponse.rewrite(new URL("/not-found", request.url), { status: 404 });
  if (!/^[a-z0-9-]{1,120}$/.test(slug)) return missing();
  const visible =
    section === "categories" ? "is_active=is.true" : "status=eq.approved";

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
    if (response.ok && (await response.json()).length === 0) return missing();
  } catch (error) {
    console.error("Public address check failed", error);
  }
  return NextResponse.next();
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (/^\/(machines|categories|suppliers)\//.test(pathname)) {
    const response = await publicPage(request);
    // The quote form is on a public address but needs a fresh session.
    if (response.status === 404 || !pathname.endsWith("/request-quote"))
      return response;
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
    pathname === "/supplier/onboarding";
  // Every action checks the session itself. Redirecting its request here would lose
  // what the person typed.
  const isAction = request.headers.has("next-action");
  // In an outage nobody can be recognised. The page then shows its error message.
  if (!data.user && !isOpen && !isAction && !isOutage(error)) {
    const signIn = new URL("/auth/sign-in", request.url);
    signIn.searchParams.set("next", isAdminArea ? "/admin" : pathname);
    return NextResponse.redirect(signIn);
  }
  response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
}

export const config = {
  matcher: [
    "/admin",
    "/admin/:path*",
    "/account",
    "/auth/:path*",
    "/buyer/:path*",
    "/supplier/:path*",
    "/machines/:slug/:rest*",
    "/categories/:slug/:rest*",
    "/suppliers/:slug/:rest*",
  ],
};
