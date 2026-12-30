import { notFound, redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function LegacyCancelRedirect({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(token)) notFound();
  redirect(`/manage/${token}`);
}
