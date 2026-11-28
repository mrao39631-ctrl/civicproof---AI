import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

import { authInit } from "../services/api";
import { isAuthConfigured, supabase } from "../services/supabase";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [status, setStatus] = useState(isAuthConfigured ? "loading" : "unconfigured");
  const [tokenId, setTokenId] = useState(null);
  const [tokenError, setTokenError] = useState(null);

  useEffect(() => {
    if (!supabase) return undefined;

    let alive = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!alive) return;
      setSession(data.session ?? null);
      setStatus("ready");
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setStatus("ready");
    });

    return () => {
      alive = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const accessToken = session?.access_token ?? null;
  const phone = session?.user?.phone ?? null;

  useEffect(() => {
    if (!accessToken) {
      setTokenId(null);
      return undefined;
    }

    let alive = true;
    setTokenError(null);
    authInit(accessToken, phone ? { phone } : {})
      .then((data) => {
        if (alive) setTokenId(data.token_id);
      })
      .catch((error) => {
        if (alive) setTokenError(error.message);
      });

    return () => {
      alive = false;
    };
  }, [accessToken, phone]);

  const signOut = useCallback(async () => {
    await supabase?.auth.signOut();
    setTokenId(null);
  }, []);

  const value = useMemo(
    () => ({
      session,
      status,
      accessToken,
      tokenId,
      tokenError,
      signOut,
      configured: isAuthConfigured,
    }),
    [session, status, accessToken, tokenId, tokenError, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}
