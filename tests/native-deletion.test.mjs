import { createClerkClient } from "@clerk/backend";
import { execFileSync, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { test } from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";

// Opt-in integration test. Start a built Next app with a disposable DB, never a remote URL.
test("native deletion with a second Clerk development session", {timeout: 90000}, async t => {
  const { CLERK_PUBLISHABLE_KEY: publishableKey, CLERK_SECRET_KEY: secretKey } = process.env;
  assert.ok(publishableKey?.startsWith("pk_test_") && secretKey?.startsWith("sk_test_"), "Development keys required");
  const clerk = createClerkClient({publishableKey, secretKey, telemetry:{disabled:true}});
  const fixture = randomUUID().replaceAll("-","").slice(0,14);
  const db = "imker_delete_" + fixture;
  const local = ["-h","localhost"];
  const query = sql => execFileSync("psql",[...local,"-d",db,"-At","-c",sql],{encoding:"utf8"}).trim();
  execFileSync("createdb",[...local,db]);
  let server, user;
  t.after(async () => {
    try {
      if (user) await clerk.users.deleteUser(user.id).catch(e => { if (e.status !== 404) throw e; });
    } finally {
      if (server && server.exitCode === null && server.signalCode === null) {
        const exited = once(server,"exit");
        server.kill("SIGTERM");
        await exited;
      }
      execFileSync("dropdb",[...local,db]);
    }
  });
  const premium = process.env.TEST_PREMIUM === "1";
  if (premium) assert.ok(process.env.REVENUECAT_TEST_KEY?.startsWith("test_"));
  const webhookToken = randomUUID();
  for (const file of ["beta","zucht","premium-test"])
    execFileSync("psql",[...local,"-d",db,"-v","ON_ERROR_STOP=1","-f","db/"+file+".sql"]);
  const port = 3983;
  server = spawn(process.execPath, ["node_modules/next/dist/bin/next","start","-H","127.0.0.1","-p",String(port)], {
    env:{ ...process.env, REVENUECAT_TEST_WEBHOOK_TOKEN:webhookToken, BETA_DATABASE_URL:"postgres://localhost/"+db }, stdio:["ignore","pipe","inherit"],
  });
  await new Promise((resolve,reject) => {
    const timeout = setTimeout(()=>reject(new Error("Next startup timeout")),15000);
    server.once("exit",()=>{clearTimeout(timeout);reject(new Error("Next failed to start"));});
    server.stdout.on("data",chunk=>{if(chunk.toString().includes("Ready")){clearTimeout(timeout);resolve();}});
  });
  user = await clerk.users.createUser({emailAddress:[fixture+"+clerk_test@example.com"], skipPasswordRequirement:true, privateMetadata:{fixture}});
  async function session() {
    const s = await clerk.sessions.createSession({userId:user.id});
    return (await clerk.sessions.getToken(s.id)).jwt;
  }
  const first = await session(), second = await session();
  const post = (jwt,body,confirm = false) => fetch("http://127.0.0.1:"+port+"/api/web/journal", {
    method:"POST",redirect:"error",body:JSON.stringify(body),
    headers:{"Content-Type":"application/json","Authorization":"Bearer "+jwt,"X-Medova-User":user.id,
      ...(confirm ? {"X-Confirm-Account-Deletion":user.id} : {})},
  });
  const note = {id:"note-123-abcdef",hiveId:"h",done:"Kontrolle",next:"",createdAt:new Date().toISOString(),photoCount:1};
  const sync = {action:"sync",revision:0,journal:{hives:[{id:"h",name:"Linde"}],notes:[note]}};
  assert.equal((await post(first,sync)).status,200,"first session");
  const premiumStatus = (jwt, account = user.id) => fetch("http://127.0.0.1:"+port+"/api/premium/test", {
    method:"POST", redirect:"error",
    headers:{Authorization:"Bearer "+jwt, "X-Medova-User":account},
  });
  if (premium) {
    assert.equal((await premiumStatus(first, "different-account")).status,403);
    const initial = await premiumStatus(first);
    assert.equal(initial.status,200);
    assert.equal(initial.headers.get("cache-control"),"no-store");
    const {customer,active} = await initial.json();
    assert.equal(active,false);
    assert.equal(customer,query("select customer_id from premium_test"));
    assert.equal((await (await premiumStatus(second)).json()).customer,customer);
    const event = (token, environment) => fetch("http://127.0.0.1:"+port+"/api/premium/webhook", {
      method:"POST", redirect:"error", headers:{Authorization:"Bearer "+token},
      body:JSON.stringify({event:{environment,app_user_id:customer,type:"INITIAL_PURCHASE"}}),
    });
    query("update premium_test set checked_at=null");
    assert.equal((await event("wrong","SANDBOX")).status,401);
    assert.equal((await event(webhookToken,"PRODUCTION")).status,200);
    assert.equal(query("select checked_at is null from premium_test"),"t");
    assert.equal((await event(webhookToken,"SANDBOX")).status,200);
    assert.equal(query("select checked_at is not null and product is null from premium_test"),"t");
  }
  const photo = {action:"photo",noteId:note.id,slot:0};
  const jpeg = (await sharp({create:{width:8,height:8,channels:3,background:"gold"}}).jpeg().toBuffer()).toString("base64");
  assert.equal((await post(first,{...photo,jpeg})).status,200);
  assert.equal((await (await post(second,photo)).json()).jpeg,jpeg);
  query("insert into beta_zucht(account_id,revision,data) select id,1,'{}' from beta_accounts");
  const deletion = {action:"delete-account-permanently"};
  assert.equal((await post(first,deletion)).status,403);
  const counts = () => ["beta_accounts","beta_journals","journal_versions","journal_photos","beta_zucht"].map(table=>query("select count(*) from "+table));
  assert.deepEqual(counts(),["1","1","1","1","1"]);
  assert.deepEqual(await (await post(first,deletion,true)).json(),{deleted:true});
  await assert.rejects(clerk.users.getUser(user.id),e=>e.status===404);
  assert.deepEqual(counts(),["0","0","0","0","0"]);
  if (premium) {
    assert.equal(query("select count(*) from premium_test"),"0");
    assert.equal((await premiumStatus(second)).status,401);
  }
  const stale = await post(second,sync);
  assert.equal(stale.status,401,"revoked session");
  assert.deepEqual(counts(),["0","0","0","0","0"]);
});
