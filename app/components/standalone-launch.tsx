// Home-screen shortcuts from earlier versions can still point to / or /app.
// Do this before the first paint. The offline page must never redirect in a loop.
export function StandaloneLaunch({ landing = false }: { landing?: boolean }) {
  return <script dangerouslySetInnerHTML={{ __html: `(function(){
    if ((navigator.standalone || matchMedia("(display-mode: standalone)").matches) &&
        !new URLSearchParams(location.search).has("local") && navigator.onLine) {
      location.replace("/app/cloud"); return;
    }
    ${landing ? `try {
      if (location.pathname === "/ru") localStorage.setItem("imker-language","ru");
      else if (localStorage.getItem("imker-language") === "ru") location.replace("/ru"+location.hash);
    } catch {}` : ""}
  })()` }} />;
}
