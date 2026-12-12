import Link from "next/link";
import { ActionForm } from "../../../components/forms";
import { Field, inputClass } from "../../../components/ui";
import { signInAction } from "../actions";

export default function SignInPage() {
  return (
    <>
      <h1 className="a-auth-title">Welcome back.</h1>
      <p className="a-auth-lede">No password to remember. We email you a link that signs you in.</p>
      <ActionForm action={signInAction} submit="Email me a sign-in link" className="a-auth-form">
        <Field label="Email">
          <input name="email" type="email" required autoComplete="email" className={inputClass} placeholder="you@yourstore.com" />
        </Field>
      </ActionForm>
      <p className="a-auth-switch">
        New here? <Link href="/signup">Create an account</Link>
      </p>
    </>
  );
}
