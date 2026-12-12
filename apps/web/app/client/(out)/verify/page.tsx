import { ActionForm } from "../../../../components/forms";
import { clientVerifyAction } from "../../actions";

/** A button instead of signing in on page load, so email link scanners cannot use the link up. */
export default async function ClientVerifyPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  return (
    <>
      <h1 className="a-auth-title">One more press.</h1>
      <p className="a-auth-lede">Press the button to see your sites. It is there so email scanners can&apos;t use your link up.</p>
      <ActionForm action={clientVerifyAction} hidden={{ token: typeof token === "string" ? token : "" }} submit="Show my sites" className="a-auth-form" />
    </>
  );
}
