import { ActionForm } from "../../../../components/forms";
import { Field, inputClass } from "../../../../components/ui";
import { clientSignInAction } from "../../actions";

export default function ClientSignInPage() {
  return (
    <>
      <h1 className="a-auth-title">See your holiday themes.</h1>
      <p className="a-auth-lede">For people an agency invited. Enter the email the invitation went to and we send you a link that signs you in.</p>
      <ActionForm action={clientSignInAction} submit="Email me a sign-in link" className="a-auth-form">
        <Field label="Email">
          <input name="email" type="email" required autoComplete="email" className={inputClass} placeholder="you@yourstore.com" />
        </Field>
      </ActionForm>
      <p className="a-auth-switch">
        Run an agency or a shop? <a href="/signin">Sign in to the dashboard</a>
      </p>
    </>
  );
}
