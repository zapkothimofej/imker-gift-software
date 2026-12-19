"use client";
import {
  ClerkProvider, ClerkFailed, ClerkLoading, ClerkLoaded, HandleSSOCallback,
  SignIn, SignUp, useAuth, useClerk, useUser,
} from "@clerk/react";
import type { LocalizationResource } from "@clerk/shared/types";
import { useState, useMemo, useEffect, useLayoutEffect, useRef } from "react";
import { preload } from "react-dom";
import JournalApp from "../../components/journal-app";
import { cloudOrigin, legacyOrigin, transferFlag } from "../../lib/guest-import";
import { forgetOffline, offlineIdentity, pendingSignOut } from "../../lib/offline-account";
import { STORAGE_KEY } from "../../lib/hive-state";
import { type AuthOptions } from "../../lib/web-auth";
import type { WebAccount } from "../../lib/web-sync";
import { useLanguage } from "../../hooks/use-language";
import { Access, AccessStatus, type Locale } from "./access";
import { SignInForm } from "./sign-in";

type ExtraStep = "sign-in" | "sign-up";
type Config = { publishableKey?: string; script?: string; methods?: Promise<AuthOptions | null> };
type Identity = { userId: string; email: string };
type ClerkBridgeState = {
  ready: boolean;
  getToken: (() => Promise<string | null>) | null;
  signOut: (() => Promise<void>) | null;
  waiters: Array<() => void>;
};
type AuthState =
  | { status: "loading" }
  | { status: "failed" }
  | { status: "verified"; identity: Identity }
  | { status: "other" };

function AdditionalVerification({ step, locale }: { step: ExtraStep; locale: Locale }) {
  // Invitations, session tasks and additional verification use the provider's
  // full UI only when necessary. The usual email and SSO flows stay light.
  const loading = <p role="status">{locale.t("Загрузка…", "Anmeldung wird geladen …")}</p>;
  return <Access locale={locale}>
    {step === "sign-up" ? <SignUp routing="hash" fallback={loading} forceRedirectUrl="/app/cloud" /> :
      <SignIn routing="hash" fallback={loading} forceRedirectUrl="/app/cloud" />}
  </Access>;
}

function ClerkFailListener({ onFail }: { onFail: () => void }) {
  useLayoutEffect(() => {
    onFail();
  }, [onFail]);
  return null;
}

function Session({ locale, options, extra, challenge, bridgeRef, onAuth, optimistic }: {
  locale: Locale;
  options: AuthOptions | null | undefined;
  extra?: ExtraStep;
  challenge: (step: ExtraStep) => void;
  bridgeRef: React.MutableRefObject<ClerkBridgeState>;
  onAuth: (state: AuthState) => void;
  optimistic: boolean;
}) {
  const { isLoaded, user } = useUser();
  const { getToken, sessionId } = useAuth();
  const { signOut } = useClerk();
  const [interrupted, setInterrupted] = useState(false);
  const email = user?.primaryEmailAddress?.emailAddress;
  const id = user?.id;
  const verified = Boolean(id && email && sessionId && user?.primaryEmailAddress?.verification.status === "verified");

  const [leaving, setLeaving] = useState(false);
  useLayoutEffect(() => {
    if (!isLoaded) return;
    let pending: string | null;
    try { pending = localStorage.getItem(pendingSignOut); } catch { return; }
    if (!pending) return;
    if (pending !== id) {
      localStorage.removeItem(pendingSignOut);
      setLeaving(false);
      return;
    }
    setLeaving(true);
    void signOut({ redirectUrl: "/app/cloud" }).catch(() => setInterrupted(true));
  }, [isLoaded, id, signOut]);

  useLayoutEffect(() => {
    if (!isLoaded) return;
    if (!verified || offlineIdentity()?.userId !== id) forgetOffline();
    const bridge = bridgeRef.current;
    if (verified && id && email && !leaving) {
      bridge.getToken = getToken;
      bridge.signOut = () => signOut({ redirectUrl: "/app/cloud" });
      bridge.ready = true;
      for (const wake of bridge.waiters.splice(0)) wake();
      onAuth({ status: "verified", identity: { userId: id, email } });
    } else {
      bridge.getToken = null;
      bridge.signOut = null;
      bridge.ready = true;
      for (const wake of bridge.waiters.splice(0)) wake();
      onAuth({ status: "other" });
    }
  }, [isLoaded, verified, id, email, leaving, getToken, signOut, bridgeRef, onAuth]);

  if (leaving && interrupted) return <AccessStatus locale={locale} unavailable />;
  if (!isLoaded) return optimistic ? null : <AccessStatus locale={locale} />;
  if (leaving) return <AccessStatus locale={locale} />;
  if (verified) return null;
  if (user) return <Access locale={locale}>
    <h1>{locale.t("Проверьте почту", "E-Mail-Adresse bestätigen")}</h1>
    <p>{locale.t("Для доступа к дневнику нужен подтверждённый адрес.", "Für dein Journal brauchst du eine bestätigte E-Mail-Adresse.")}</p>
    <button className="primary honey" onClick={() => void signOut({redirectUrl:"/app/cloud"})}>
      {locale.t("Сменить аккаунт", "Konto wechseln")}
    </button>
  </Access>;
  if (extra) return <AdditionalVerification step={extra} locale={locale} />;
  if (!interrupted && new URLSearchParams(location.search).has("sso")) {
    const resume = () => {
      history.replaceState(history.state, "", "/app/cloud");
      setInterrupted(true);
    };
    return <>
      <AccessStatus locale={locale} callback />
      <HandleSSOCallback
        navigateToApp={({ session, decorateUrl }) => {
          if (session?.currentTask) return challenge("sign-in");
          location.replace(decorateUrl("/app/cloud"));
        }}
        navigateToSignIn={resume}
        navigateToSignUp={() => challenge("sign-up")}
      />
    </>;
  }
  if (!options) return <AccessStatus locale={locale} unavailable={options === null} />;
  return <SignInForm locale={locale} options={options} onChallenge={challenge} interrupted={interrupted} />;
}

export default function Cloud({ publishableKey, script, methods }: Config) {
  // Start loading Clerk alongside our own chunks, before React hydrates.
  if (script) preload(script, { as: "script", crossOrigin: "anonymous" });
  const [mounted, setMounted] = useState(false);
  const [cachedIdentity, setCachedIdentity] = useState<Identity | null>(null);
  const [authState, setAuthState] = useState<AuthState>({ status: "loading" });
  const [options, setOptions] = useState<AuthOptions | null>();
  const [extra, setExtra] = useState<ExtraStep>();
  const [localization, setLocalization] = useState<LocalizationResource>();
  const locale = useLanguage(false);
  const bridgeRef = useRef<ClerkBridgeState>({
    ready: false,
    getToken: null,
    signOut: null,
    waiters: [],
  });

  useLayoutEffect(() => {
    const params = new URLSearchParams(location.search);
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
    if (!local && location.origin !== cloudOrigin && (location.origin === legacyOrigin || publishableKey?.startsWith("pk_live_"))) {
      const url = new URL("/app/cloud", cloudOrigin);
      try {
        if (location.origin === legacyOrigin && localStorage.getItem(STORAGE_KEY)) url.searchParams.set("legacy", "1");
      } catch {}
      if (params.get("lang") === "ru") url.searchParams.set("lang", "ru");
      location.replace(url);
      return;
    }
    const hasAuthCallback = params.has("sso") || params.has("__clerk_ticket") || params.has("legacy");
    if (params.has("legacy")) {
      try { sessionStorage.setItem(transferFlag, "1"); } catch {}
      params.delete("legacy");
    }
    if (params.get("lang") === "ru") locale.choose("language", "ru");
    params.delete("lang");
    params.delete("register");
    if (params.has("__clerk_ticket")) setExtra(params.get("__clerk_status") === "sign_in" ? "sign-in" : "sign-up");
    const search = params.toString();
    history.replaceState(history.state, "", "/app/cloud" + (search ? "?" + search : "") + location.hash);

    // Returning verified PWA/web users already have their journal in localStorage.
    // Render JournalApp immediately while Clerk verifies in parallel.
    if (!hasAuthCallback) {
      try {
        const identity = offlineIdentity();
        if (identity && !localStorage.getItem(pendingSignOut) && localStorage.getItem("medova-cloud-v1:" + identity.userId)) {
          setCachedIdentity(identity);
        }
      } catch {}
    }
    setMounted(true);
  }, [publishableKey]);

  useEffect(() => {
    let active = true;
    void methods?.then(result => { if (active) setOptions(result); });
    return () => { active = false; };
  }, [methods]);

  useEffect(() => {
    if (!extra) return;
    let active = true;
    const load = locale.language === "ru"
      ? import("@clerk/localizations/ru-RU").then(m => m.ruRU)
      : import("@clerk/localizations/de-DE").then(m => m.deDE);
    void load.then(resource => { if (active) setLocalization(resource); }).catch(() => {});
    return () => { active = false; };
  }, [extra, locale.language]);

  const handleClerkFail = useMemo(() => () => {
    const bridge = bridgeRef.current;
    bridge.getToken = null;
    bridge.signOut = null;
    bridge.ready = true;
    for (const wake of bridge.waiters.splice(0)) wake();
    setAuthState({ status: "failed" });
  }, []);

  const activeIdentity =
    authState.status === "verified"
      ? authState.identity
      : authState.status === "loading"
        ? cachedIdentity
        : null;

  const activeAccount = useMemo<WebAccount | null>(() => {
    if (!activeIdentity) return null;
    const { userId, email } = activeIdentity;
    return {
      userId,
      email,
      token: async () => {
        if (!bridgeRef.current.ready) {
          await new Promise<void>((resolve) => {
            bridgeRef.current.waiters.push(resolve);
          });
        }
        return bridgeRef.current.getToken ? bridgeRef.current.getToken() : null;
      },
      signOut: async () => {
        forgetOffline(userId);
        if (bridgeRef.current.signOut) {
          await bridgeRef.current.signOut();
        } else {
          try { localStorage.setItem(pendingSignOut, userId); } catch {}
          location.replace("/app/cloud");
        }
      },
    };
  }, [activeIdentity?.userId, activeIdentity?.email]);

  if (!mounted || !publishableKey || !methods) return <AccessStatus locale={locale} unavailable={!publishableKey || !methods} />;
  return (
    <>
      {activeAccount && <JournalApp key={activeAccount.userId} account={activeAccount} />}
      <ClerkProvider publishableKey={publishableKey} prefetchUI={false}
        signInUrl="/app/cloud" signUpUrl="/app/cloud?register=1"
        signInForceRedirectUrl="/app/cloud" signUpForceRedirectUrl="/app/cloud"
        localization={localization}
        appearance={{ variables: { colorPrimary: "#80520c", borderRadius: "16px" } }}>
        <ClerkLoading>{!activeAccount && <AccessStatus locale={locale} />}</ClerkLoading>
        <ClerkFailed>
          <ClerkFailListener onFail={handleClerkFail} />
          <AccessStatus locale={locale} unavailable />
        </ClerkFailed>
        <ClerkLoaded>
          <Session
            locale={locale}
            options={options}
            extra={extra}
            challenge={setExtra}
            bridgeRef={bridgeRef}
            onAuth={setAuthState}
            optimistic={Boolean(activeAccount)}
          />
        </ClerkLoaded>
      </ClerkProvider>
    </>
  );
}
