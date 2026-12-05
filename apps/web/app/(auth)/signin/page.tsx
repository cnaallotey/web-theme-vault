import Link from "next/link";
import { ActionForm } from "../../../components/forms";
import { Field, inputClass } from "../../../components/ui";
import { signInAction } from "../actions";

export default function SignInPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold">Sign in</h1>
      <ActionForm action={signInAction} submit="Email me a sign-in link">
        <Field label="Email">
          <input name="email" type="email" required autoComplete="email" className={inputClass} />
        </Field>
      </ActionForm>
      <p className="text-sm text-slate-600">
        New here?{" "}
        <Link className="font-medium underline" href="/signup">
          Create an account
        </Link>
      </p>
    </>
  );
}
