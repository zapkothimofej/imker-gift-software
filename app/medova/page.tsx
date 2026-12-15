import Landing from "./landing";
import { landingMetadata } from "./metadata";

export const metadata = landingMetadata("de");

export default function MedovaPage() {
  return <Landing language="de" />;
}
