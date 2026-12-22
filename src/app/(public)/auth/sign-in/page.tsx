import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthCard } from "@/components/account/auth-card";
import { ActionForm } from "@/components/forms/action-form";
import { TextField } from "@/components/forms/fields";
import { linkStyles } from "@/components/ui/panels";
import { signIn } from "@/features/accounts/actions";
import { getSession, homePath } from "@/lib/auth/session";
import { safeNext, withNext } from "@/lib/validation/account";

export const metadata: Metadata = {
  title: "Sign in",
  robots: { index: false },
};

export default function SignInPage({
  searchParams,
}: PageProps<"/auth/sign-in">) {
  return (
    <AuthCard title="Sign in">
      <SignInForm searchParams={searchParams} />
    </AuthCard>
  );
}

async function SignInForm({
  searchParams,
}: Pick<PageProps<"/auth/sign-in">, "searchParams">) {
  const next = safeNext((await searchParams).next);
  const { supabase, user } = await getSession();
  if (user) redirect(next ?? (await homePath(supabase, user)));

  return (
    <>
      <ActionForm
        action={signIn}
        submitLabel="Sign in"
        pendingLabel="Signing in"
      >
        {next && <input type="hidden" name="next" value={next} />}
        <TextField
          name="email"
          label="Email"
          type="email"
          autoComplete="username"
          required
        />
        <TextField
          name="password"
          label="Password"
          type="password"
          autoComplete="current-password"
          required
        />
      </ActionForm>
      <ul className="grid gap-2">
        <li>
          <Link
            href={withNext("/auth/forgot-password", next)}
            className={linkStyles}
          >
            Forgotten your password?
          </Link>
        </li>
        <li>
          <Link href="/auth/confirm" className={linkStyles}>
            Send a new confirmation link
          </Link>
        </li>
        <li>
          New here?{" "}
          <Link href={withNext("/auth/sign-up", next)} className={linkStyles}>
            Create an account
          </Link>
        </li>
      </ul>
    </>
  );
}
