import Link from "next/link";
import { ActionForm } from "../../../components/forms";
import { Field, inputClass } from "../../../components/ui";
import { signUpAction } from "../actions";

export default function SignUpPage() {
  return (
    <>
      <h1 className="a-auth-title">Get your own sheet.</h1>
      <p className="a-auth-lede">One account holds all your sites and every season you plan for them.</p>
      <ActionForm action={signUpAction} submit="Email me a sign-up link" className="a-auth-form">
        <Field label="Agency or shop name">
          <input name="accountName" required maxLength={80} autoComplete="organization" className={inputClass} placeholder="Fern & Co" />
        </Field>
        <Field label="Email">
          <input name="email" type="email" required autoComplete="email" className={inputClass} placeholder="you@yourstore.com" />
        </Field>
      </ActionForm>
      <p className="a-auth-switch">
        Already have an account? <Link href="/signin">Sign in</Link>
      </p>
    </>
  );
}
