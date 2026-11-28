import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

import { adminAlerts } from "../services/api";
import { isAuthConfigured, supabase } from "../services/supabase";

const AdminAuthContext = createContext(null);

const NOT_AUTHORISED = "This email is not authorised for the admin dashboard.";

function messageFor(error) {
  if (error?.status === 403) return NOT_AUTHORISED;
  if (error?.status === 401) return "Your session has expired. Sign in again.";
  return error?.message || "Something went wrong. Try again.";
}

export function AdminAuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [status, setStatus] = useState(isAuthConfigured ? "loading" : "unconfigured");
  const [authorised, setAuthorised] = useState(null);
  const [authError, setAuthError] = useState("");

  // The single-admin rule is enforced by the backend; this call proves it.
  const verify = useCallback(async (nextSession) => {
    if (!nextSession?.access_token) return "Authentication required.";
    try {
      await adminAlerts(nextSession.access_token);
      setAuthorised(true);
      setAuthError("");
      return "";
    } catch (error) {
      const message = messageFor(error);
      setAuthorised(false);
      setAuthError(message);
      return message;
    }
  }, []);

  useEffect(() => {
    if (!supabase) return undefined;

    let alive = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!alive) return;
      const restored = data.session ?? null;
      setSession(restored);
      setStatus("ready");
      if (restored) {
        const problem = await verify(restored);
        if (problem && alive) await supabase.auth.signOut();
      }
    });

    const { data: listener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession);
      setStatus("ready");
      if (event === "SIGNED_OUT" || !nextSession) {
        setAuthorised(null);
      }
    });

    return () => {
      alive = false;
      listener.subscription.unsubscribe();
    };
  }, [verify]);

  const signIn = useCallback(
    async (email, password) => {
      if (!supabase) throw new Error("Sign-in isn't configured on this deployment.");

      setAuthError("");
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;

      setSession(data.session);
      const problem = await verify(data.session);
      if (problem) {
        await supabase.auth.signOut();
        setSession(null);
        throw new Error(problem);
      }
    },
    [verify],
  );

  const signOut = useCallback(async () => {
    await supabase?.auth.signOut();
    setSession(null);
    setAuthorised(null);
    setAuthError("");
  }, []);

  const value = useMemo(
    () => ({
      session,
      status,
      authorised,
      accessToken: session?.access_token ?? null,
      adminEmail: session?.user?.email ?? null,
      authError,
      signIn,
      signOut,
      configured: isAuthConfigured,
    }),
    [session, status, authorised, authError, signIn, signOut],
  );

  return <AdminAuthContext.Provider value={value}>{children}</AdminAuthContext.Provider>;
}

export function useAdminAuth() {
  const context = useContext(AdminAuthContext);
  if (!context) throw new Error("useAdminAuth must be used inside AdminAuthProvider");
  return context;
}
