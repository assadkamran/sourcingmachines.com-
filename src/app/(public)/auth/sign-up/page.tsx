import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthCard } from "@/components/account/auth-card";
import { ActionForm } from "@/components/forms/action-form";
import { TextField } from "@/components/forms/fields";
import { linkStyles } from "@/components/ui/panels";
import { signUp } from "@/features/accounts/actions";
import { getSession, homePath } from "@/lib/auth/session";
import {
  MIN_PASSWORD_LENGTH,
  safeNext,
  withNext,
} from "@/lib/validation/account";

export const metadata: Metadata = {
  title: "Create an account",
  robots: { index: false },
};

const choices = [
  { value: "buyer", label: "Buy machinery" },
  { value: "supplier", label: "Sell machinery" },
];

export default function SignUpPage({
  searchParams,
}: PageProps<"/auth/sign-up">) {
  return (
    <AuthCard title="Create an account">
      <SignUpForm searchParams={searchParams} />
    </AuthCard>
  );
}

async function SignUpForm({
  searchParams,
}: Pick<PageProps<"/auth/sign-up">, "searchParams">) {
  const params = await searchParams;
  const next = safeNext(params.next);
  const intent =
    params.intent ??
    (next && /^\/(machines|buyer)\//.test(next) ? "buyer" : undefined);
  const { supabase, user } = await getSession();
  if (user) redirect(next ?? (await homePath(supabase, user)));
  // Only for wording. Supabase itself refuses new accounts when they are closed.
  if (process.env.NEXT_PUBLIC_SIGN_UP_CLOSED === "true")
    return (
      <p>
        New accounts are closed on this preview site. You can{" "}
        <Link href="/machines" className={linkStyles}>
          browse the machinery
        </Link>
        , or{" "}
        <Link href={withNext("/auth/sign-in", next)} className={linkStyles}>
          sign in
        </Link>{" "}
        if you were given an account.
      </p>
    );

  return (
    <>
      <ActionForm
        action={signUp}
        submitLabel="Create account"
        pendingLabel="Creating your account"
        resetOnSuccess
      >
        {next && <input type="hidden" name="next" value={next} />}
        <fieldset>
          <legend className="font-semibold">I want to</legend>
          <div className="mt-1 flex flex-wrap gap-x-6">
            {choices.map(({ value, label }) => (
              <label
                key={value}
                className="inline-flex min-h-11 items-center gap-2"
              >
                <input
                  type="radio"
                  name="intent"
                  value={value}
                  required
                  defaultChecked={value === intent}
                  className="size-5 accent-machine"
                />
                {label}
              </label>
            ))}
          </div>
          <p className="text-sm text-ink-soft">
            This only sets your first page. One account can do both.
          </p>
        </fieldset>
        <TextField
          name="email"
          label="Email"
          type="email"
          autoComplete="username"
          required
          maxLength={254}
          hint="To sell, use your official company email. We send a link to confirm it."
        />
        <TextField
          name="password"
          label="Password"
          type="password"
          autoComplete="new-password"
          required
          minLength={MIN_PASSWORD_LENGTH}
          hint={`At least ${MIN_PASSWORD_LENGTH} characters`}
        />
      </ActionForm>
      <p>
        Already have an account?{" "}
        <Link href={withNext("/auth/sign-in", next)} className={linkStyles}>
          Sign in
        </Link>
      </p>
    </>
  );
}
