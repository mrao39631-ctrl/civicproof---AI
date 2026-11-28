import { useEffect, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { Brand } from "../components/Brand";
import { useAdminAuth } from "../hooks/AdminAuthContext";

export default function Login() {
  const { configured, session, authorised, signIn, authError } = useAdminAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (session && authorised) navigate("/", { replace: true });
  }, [session, authorised, navigate]);

  const submit = async (event) => {
    event.preventDefault();
    if (!configured || !email.trim() || !password || busy) return;

    setBusy(true);
    setError("");
    try {
      await signIn(email.trim(), password);
    } catch (failure) {
      if (/invalid login credentials/i.test(failure?.message || "")) {
        setError("That email and password don't match. Try again.");
      } else if (/rate|too many/i.test(failure?.message || "")) {
        setError("Too many attempts. Wait a minute and try again.");
      } else {
        setError(failure?.message || "Something went wrong. Try again.");
      }
    } finally {
      setBusy(false);
    }
  };

  const message = error || authError;

  return (
    <div className="admin-login">
      <div className="login-card">
        <Brand />
        <h1 className="login-card__title">Admin sign in</h1>
        <p className="login-card__sub">Municipal Corporation staff only.</p>

        {!configured ? (
          <p className="notice notice--amber">
            Sign-in isn&apos;t configured on this deployment. Add the Supabase URL and anon key to this
            app&apos;s environment variables.
          </p>
        ) : null}

        <form className="login-card__form" onSubmit={submit}>
          <div className="field">
            <label className="field__label" htmlFor="email">
              Email
            </label>
            <input
              id="email"
              className="input"
              type="email"
              autoComplete="username"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              disabled={busy}
            />
          </div>

          <div className="field">
            <label className="field__label" htmlFor="password">
              Password
            </label>
            <div className="password-wrap">
              <input
                id="password"
                className="input"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                disabled={busy}
              />
              <button
                type="button"
                className="password-toggle"
                aria-label={showPassword ? "Hide password" : "Show password"}
                onClick={() => setShowPassword((value) => !value)}
              >
                {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            className="btn btn--primary btn--block"
            disabled={!configured || !email.trim() || !password || busy}
          >
            {busy ? <span className="btn__spinner" aria-hidden="true" /> : null}
            Sign in
          </button>

          {message ? (
            <p className="field__error" role="alert">
              {message}
            </p>
          ) : null}
        </form>
      </div>
    </div>
  );
}
