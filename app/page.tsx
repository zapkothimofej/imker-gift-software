import { StandaloneLaunch } from "./components/standalone-launch";
import Landing from "./medova/landing";

export { metadata } from "./medova/page";

export default function Home() {
  return <>
    <StandaloneLaunch landing />
    <Landing language="de" />
  </>;
}
