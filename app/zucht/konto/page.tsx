import { connection } from "next/server";
import Account from "./account";

export const metadata = {
  title: "Konto · Imker Zucht",
  robots: { index: false, follow: false },
};

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ lang?: string }>;
}) {
  await connection();
  return (
    <Account
      ru={(await searchParams).lang === "ru"}
      publicKey={process.env.ZUCHT_VAPID_PUBLIC_KEY}
      publishableKey={process.env.CLERK_PUBLISHABLE_KEY}
    />
  );
}
