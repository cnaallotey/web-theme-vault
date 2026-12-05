import Link from "next/link";
import { ActionForm } from "../../../components/forms";
import { Field, inputClass } from "../../../components/ui";
import { signUpAction } from "../actions";

export default function SignUpPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold">Create an account</h1>
      <ActionForm action={signUpAction} submit="Email me a sign-up link">
        <Field label="Agency or shop name">
          <input name="accountName" required maxLength={80} autoComplete="organization" className={inputClass} />
        </Field>
        <Field label="Email">
          <input name="email" type="email" required autoComplete="email" className={inputClass} />
        </Field>
      </ActionForm>
      <p className="text-sm text-slate-600">
        Already have an account?{" "}
        <Link className="font-medium underline" href="/signin">
          Sign in
        </Link>
      </p>
    </>
  );
}
