import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { spawn, execFileSync } from "node:child_process";
import { once } from "node:events";
import { createClerkClient } from "@clerk/backend";
import { chromium } from "@playwright/test";

// Explicit integration test: real Clerk development sessions and a throwaway
// local PostgreSQL database. Never reuse a person, inbox, or production secret.
test("email verification, account isolation, offline saves and cross-device sync", { timeout: 125000 }, async t => {
  const publishableKey = process.env.CLERK_PUBLISHABLE_KEY;
  const secretKey = process.env.CLERK_SECRET_KEY;
  assert.ok(publishableKey?.startsWith("pk_test_") && secretKey?.startsWith("sk_test_"),
    "Only run with development Clerk keys");
  const clerk = createClerkClient({ publishableKey, secretKey, telemetry: {disabled:true} });
  const id = randomUUID().replaceAll("-","").slice(0,12);
  const db = "imker_login_" + id;
  const sql = query => execFileSync("psql", ["-h","localhost","-d",db,"-At","-c",query], {encoding:"utf8"}).trim();
  execFileSync("createdb", ["-h","localhost",db]);
  const users = [];
  let server, browser;
  t.after(async () => {
    await browser?.close();
    if (server && server.exitCode === null && server.signalCode === null) {
      const exited = once(server, "exit");
      server.kill("SIGTERM");
      await exited;
    }
    execFileSync("dropdb", ["-h","localhost",db]);
    for (const user of users) await clerk.users.deleteUser(user.id);
  });
  execFileSync("psql", ["-h","localhost","-d",db,"-v","ON_ERROR_STOP=1","-f","db/beta.sql"]);
  for (const label of ["first","second"]) {
    const email = label + "-" + id + "+clerk_test@example.com";
    users.push(await clerk.users.createUser({
      emailAddress:[email], skipPasswordRequirement:true, privateMetadata:{fixture:id},
    }));
  }
  const port = 3982;
  const base = "http://localhost:" + port;
  server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H","127.0.0.1","-p",String(port)], {
    env: { ...process.env, BETA_DATABASE_URL: "postgres://localhost/" + db, ELEVENLABS_API_KEY: "", AI_GATEWAY_API_KEY:"" },
    stdio:["ignore","pipe","pipe"],
  });
  await new Promise((resolve,reject) => {
    const timer=setTimeout(()=>reject(new Error("Local server not ready")),15000);
    server.once("exit",()=>{clearTimeout(timer);reject(new Error("Server failed to start"));});
    server.stdout.on("data",chunk=>{if(chunk.toString().includes("Ready")){clearTimeout(timer);resolve();}});
  });
  browser = await chromium.launch();
  const errors = [];
  async function openEmail(page) {
    const useEmail = page.getByRole("button", { name: "Mit E-Mail fortfahren" });
    const address = page.locator('input[name=email]');
    await address.or(useEmail).first().waitFor();
    if (await useEmail.isVisible()) await useEmail.click();
    await address.waitFor();
  }
  async function visit() {
    const page = await browser.newPage({ viewport:{width:393,height:852}, isMobile:true, hasTouch:true });
    page.setDefaultTimeout(16000);
    page.on("pageerror",error=>errors.push(error.message));
    await page.goto(base + "/app/cloud");
    await openEmail(page);
    return page;
  }
  async function enter(page,index,checkErrors=false) {
    const email=page.locator("input[name=email]");
    const code=page.locator("input[name=code]");
    if (checkErrors) {
      await email.fill("not-an-address");
      await email.press("Enter");
      await page.getByText(/vollständige E-Mail/).waitFor();
    }
    await email.fill(users[index].primaryEmailAddress.emailAddress);
    await email.press("Enter");
    await code.waitFor();
    assert.equal(await code.getAttribute("autocomplete"),"one-time-code");
    assert.equal(await page.getByRole("button",{name:/Neuer Code in/}).isDisabled(),true);
    if(checkErrors) {
      // The OS may reload the tab while the user is in their email app.
      await page.reload();
      await code.waitFor();
      assert.equal(await code.inputValue(),"");
      assert.equal(await page.getByRole("button",{name:/Neuer Code in/}).isDisabled(),true);
      await code.fill("123");
      await code.press("Enter");
      await page.getByText(/alle sechs/).waitFor();
      await code.fill("111111");
      await code.press("Enter");
      await page.getByText(/stimmt nicht/).waitFor();
    }
    await code.fill("424 242");
    await code.press("Enter");
    await page.locator("#done").waitFor();
    await synced(page);
  }
  const synced=async page=>page.waitForFunction(()=>document.querySelector(".account-status")?.textContent==="Synchronisiert");
  const click=(page,name)=>page.getByRole("button",{name,exact:true}).click();
  const first=await visit();
  await enter(first,0,true);
  assert.equal(await first.locator(".picker option").count(),1);
  await click(first,"Völker");
  assert.equal(await first.getByText("Volk 1",{exact:true}).count(),1);
  assert.equal(await first.locator("[data-hive-id]").count(),0);
  assert.equal(await first.getByRole("button",{name:"Archivieren"}).count(),0);
  await click(first,"Umbenennen");
  await first.locator("dialog input").fill("Apfelbaum");
  await click(first,"Speichern");
  await click(first,"Neues Volk");
  await first.locator("dialog input").fill("Wiese");
  await click(first,"Hinzufügen");
  await click(first,"Durchsicht");
  await synced(first);
  await first.fill("#done","Honigraum aufgesetzt");
  await first.reload();
  await first.locator("#done").waitFor();
  assert.equal(await first.locator("#done").inputValue(),"Honigraum aufgesetzt");
  assert.equal(await first.locator(".picker span").innerText(),"Volk Wiese");
  await first.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await first.waitForFunction(() => !!navigator.serviceWorker.controller);
  await first.context().setOffline(true);
  await first.reload();
  await first.waitForURL("**/app/offline");
  await first.locator("#done").waitFor();
  assert.equal(await first.inputValue("#done"), "Honigraum aufgesetzt");
  await click(first,"Eintrag speichern");
  await first.getByText("Honigraum aufgesetzt").waitFor();
  assert.equal(await first.locator(".account-status").getAttribute("data-issue"),"true");
  await first.context().setOffline(false);
  await first.waitForURL("**/app/cloud");
  await synced(first);
  assert.equal(sql("select jsonb_array_length(journal->'notes') from beta_journals"),"1");

  const second=await visit();
  await enter(second,0);
  assert.equal(await second.locator(".picker span").innerText(),"Volk Apfelbaum");
  await second.locator(".picker select").selectOption({label:"Volk Wiese"});
  await click(second,"Journal");
  await second.getByText("Honigraum aufgesetzt").waitFor();
  const list = second.locator(".note-history");
  await list.evaluate(el => {
    window.scrollTo(0,0);
    for (const [type, y] of [["touchstart", 120], ["touchmove", 240]]) {
      const touch = new Touch({identifier:1, target:el, clientX:120, clientY:y});
      el.dispatchEvent(new TouchEvent(type, {touches:[touch],bubbles:true}));
    }
  });
  await second.getByText("Zum Aktualisieren loslassen").waitFor();
  const refresh = second.waitForRequest("**/api/web/journal", {timeout: 4000});
  await list.dispatchEvent("touchend");
  await refresh;
  await click(second,"Völker");
  await second.getByRole("button",{name:/^Volk Wiese, /}).click();
  await second.getByRole("dialog",{name:"Wiese",exact:true}).waitFor();
  await click(second,"Archivieren");
  await second.getByRole("dialog").getByRole("button",{name:"Archivieren"}).click();
  await second.getByText("Archiv (1)").waitFor();
  await click(second,"Einstellungen");
  await second.getByRole("button",{name:/Daten und Sicherungen/}).click();
  await second.locator(".sync-label[data-synced=true]").waitFor();
  // The other device stays open. A reload would hide a broken foreground refresh.
  await first.waitForFunction(() => document.querySelectorAll(".picker option").length === 1,
    undefined, {timeout: 26000});
  await synced(first);
  assert.equal(await first.locator(".picker option").count(),1);
  await click(first,"Völker");
  await first.getByText("Archiv (1)").click();
  await click(first,"Wiederherstellen");
  await click(first,"Einstellungen");
  await first.getByRole("button",{name:/Daten und Sicherungen/}).click();
  await first.locator(".sync-label[data-synced=true]").waitFor();
  await click(first,"Zurück");
  await click(first,"Zurück");
  await click(first,"Journal");
  await first.getByText("Honigraum aufgesetzt").waitFor();
  await first.locator(".account-status").click();
  await click(first,"Gesicherte Versionen");
  await first.locator(".version").first().waitFor();
  // A retry or a change in network state must not reveal a journal after
  // the server explicitly denied access.
  await first.route("**/api/web/journal", route => route.fulfill({ status:403, json:{} }));
  await click(first,"Jetzt synchronisieren");
  await first.getByText(/Melde dich für den Abgleich erneut an/).waitFor();
  assert.equal(await first.evaluate(() => localStorage.getItem("imker-verified-account")), null);
  let release;
  const slowReply = new Promise(resolve => { release = resolve; });
  await first.route("**/api/web/journal", async route => {
    await slowReply;
    await route.fulfill({status:503, json:{}});
  });
  const retry=first.waitForRequest("**/api/web/journal");
  await click(first,"Erneut versuchen");
  await retry;
  assert.equal(await first.locator(".journal-shell").count(),0);
  release();
  await first.getByText(/Konto ist gerade nicht erreichbar/).waitFor();
  assert.equal(await first.locator(".journal-shell").count(),0);
  await first.unroute("**/api/web/journal");
  await click(first,"Erneut versuchen");
  await first.locator(".sync-label[data-synced=true]").waitFor();
  await click(first,"Abmelden");
  await openEmail(first);
  assert.equal(await first.evaluate(() => localStorage.getItem("imker-verified-account")), null);
  await enter(first,1);
  assert.equal(await first.locator(".picker option").count(),1);
  assert.equal(await first.locator("#done").inputValue(),"");
  await click(first,"Journal");
  await first.getByText("Noch keine Einträge").waitFor();
  assert.equal(await first.locator("article").count(),0);
  assert.equal(sql("select count(*) from beta_accounts"),"2");
  assert.equal(sql("select count(*) from beta_journals"),"1");
  // An offline sign-out locks the local copy immediately and completes with Clerk on reconnect.
  await first.context().setOffline(true);
  await first.reload();
  await first.waitForURL("**/app/offline");
  await first.locator(".account-status").click();
  await click(first,"Abmelden");
  await first.waitForURL("**/offline.html");
  assert.equal(await first.evaluate(() => localStorage.getItem("imker-verified-account")), null);
  await first.context().setOffline(false);
  await first.goto(base + "/app/cloud");
  await openEmail(first);
  assert.equal(await first.locator(".journal-shell").count(),0);
  assert.deepEqual(errors,[]);
});
