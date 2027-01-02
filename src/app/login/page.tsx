export { privateMetadata as metadata } from "@/lib/shared/search";
import { safeReturnTo } from "@/lib/shared/returnTo";
import Login from "@/features/auth/Login";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const q = await searchParams;
  return (
    <Login
      next={safeReturnTo(q.returnTo)}
      googleSetup={q.setup === "google"}
      initialError={
        q.error === "link"
          ? "Sign in with your password and link Google in Account."
          : q.error
            ? "Google sign-in did not finish. Please try again."
            : ""
      }
    />
  );
}
