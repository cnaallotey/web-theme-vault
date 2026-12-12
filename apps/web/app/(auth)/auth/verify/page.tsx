import { ActionForm } from "../../../../components/forms";
import { verifyAction } from "../../actions";

/** Shows a button instead of signing in on page load, so email link scanners cannot use the link up. */
export default async function VerifyPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  return (
    <>
      <h1 className="a-auth-title">One more press.</h1>
      <p className="a-auth-lede">Press the button to finish signing in. It is there so email scanners can&apos;t use your link up.</p>
      <ActionForm action={verifyAction} hidden={{ token: typeof token === "string" ? token : "" }} submit="Sign in" className="a-auth-form" />
    </>
  );
}
