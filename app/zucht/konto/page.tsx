import { connection } from "next/server";
import Account from "./account";

export const metadata = {
  title: "Konto · Imker Zucht",
  robots: { index: false, follow: false },
};

export default async function Page() {
  await connection();
  return <Account publishableKey={process.env.CLERK_PUBLISHABLE_KEY} />;
}
