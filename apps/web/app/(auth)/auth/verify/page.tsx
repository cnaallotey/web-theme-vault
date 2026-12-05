import { ActionForm } from "../../../../components/forms";
import { verifyAction } from "../../actions";

/** Shows a button instead of signing in on page load, so email link scanners cannot use the link up. */
export default async function VerifyPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  return (
    <>
      <h1 className="text-2xl font-semibold">Finish signing in</h1>
      <ActionForm action={verifyAction} hidden={{ token: typeof token === "string" ? token : "" }} submit="Sign in" />
    </>
  );
}
