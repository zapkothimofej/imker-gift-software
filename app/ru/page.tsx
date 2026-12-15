import Landing from "../medova/landing";
import { landingMetadata } from "../medova/metadata";
import { StandaloneLaunch } from "../components/standalone-launch";

export const metadata = landingMetadata("ru");

export default function HomeRu() {
  return <>
    <StandaloneLaunch landing />
    <Landing language="ru" />
  </>;
}
