"use client";

import { Recovery } from "./components/recovery";

export default function ErrorPage({ retry }: { retry: () => void }) {
  return <Recovery retry={retry} />;
}
