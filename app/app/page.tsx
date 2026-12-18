import { StandaloneLaunch } from "../components/standalone-launch";
import JournalApp from "../components/journal-app";

export default function Home() {
  return <>
    <StandaloneLaunch />
    <JournalApp />
    <script dangerouslySetInnerHTML={{ __html: `(function(){
      // Only a new, empty journal has an unambiguous default hive. Existing
      // journals stay read-only until React restores the selection and drafts.
      var field = document.getElementById("done");
      if (!field || !field.readOnly || matchMedia("(min-width: 1024px)").matches) return;
      var key = "imker-drafts:local";
      try {
        var selected = sessionStorage.getItem("imker-selection:local") || localStorage.getItem("imker-selection:local");
        if (localStorage.getItem("imker-pwa-state-v1") !== null ||
            localStorage.getItem(key) !== null || sessionStorage.getItem(key) !== null || (selected && selected !== "hive-1")) return;
      } catch { return; }
      function capture() {
        try {
          sessionStorage.setItem(key, JSON.stringify({"hive-1": {done: field.value, next: ""}}));
        } catch { /* React also reads the field at handover. */ }
      }
      window.__imkerEndEarlyInput = function() {
        field.removeEventListener("input", capture);
        delete window.__imkerEndEarlyInput;
      };
      field.addEventListener("input", capture);
      field.readOnly = false;
    })()` }} />
  </>;
}
