import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import { Brand } from "../components/Brand";
import { useAuth } from "../hooks/AuthContext";
import { supabase } from "../services/supabase";

const COUNTRY_CODE = "+91";

function friendlyError(error) {
  const message = error?.message || "";
  if (error?.status === 429 || /rate|too many/i.test(message)) {
    return "Too many attempts. Wait a minute and try again.";
  }
  if (/invalid login credentials/i.test(message)) {
    return "Incorrect email or password. Try again.";
  }
  if (/invalid|phone/i.test(message) && !/email/i.test(message)) {
    return "That mobile number can't receive a code. Check it and try again.";
  }
  if (/email/i.test(message) && /invalid/i.test(message)) {
    return "That email can't receive a code. Check it and try again.";
  }
  if (/email/i.test(message) && /rate/i.test(message)) {
    return "Email rate limit exceeded. Try again later.";
  }
  if (/token|expired/i.test(message)) {
    return "That code isn't valid any more. Request a new one.";
  }
  return message || "Something went wrong. Try again.";
}

export default function Login() {
  const { configured, session } = useAuth();
  const navigate = useNavigate();

  const [authType, setAuthType] = useState("phone");
  const [step, setStep] = useState("phone");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState("");
  const [seconds, setSeconds] = useState(0);

  const digits = phone.replace(/\D/g, "").slice(0, 10);
  const phoneValid = digits.length === 10;
  const e164 = `${COUNTRY_CODE}${digits}`;
  const emailValid = Boolean(email) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

  useEffect(() => {
    if (session) navigate("/", { replace: true });
  }, [session, navigate]);

  useEffect(() => {
    if (seconds <= 0) return undefined;
    const timer = setTimeout(() => setSeconds((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [seconds]);

  const sendCode = async (event) => {
    event?.preventDefault();
    if (!configured || busy) return;
    if (authType === "phone" && !phoneValid) return;
    if (authType === "email" && !emailValid) return;
    setBusy("send");
    setError("");
    try {
      let sendError;
      if (authType === "phone") {
        ({ error: sendError } = await supabase.auth.signInWithOtp({ phone: e164 }));
      } else {
        ({ error: sendError } = await supabase.auth.signInWithOtp({ email }));
      }
      if (sendError) throw sendError;
      setStep("code");
      setSeconds(30);
    } catch (sendFailure) {
      setError(friendlyError(sendFailure));
    } finally {
      setBusy(null);
    }
  };

  const verifyCode = async (event) => {
    event.preventDefault();
    if (!configured || code.length < 6 || busy) return;
    setBusy("verify");
    setError("");
    try {
      let verifyError;
      if (authType === "phone") {
        ({ error: verifyError } = await supabase.auth.verifyOtp({
          phone: e164,
          token: code,
          type: "sms",
        }));
      } else {
        ({ error: verifyError } = await supabase.auth.verifyOtp({
          email,
          token: code,
          type: "email",
        }));
      }
      if (verifyError) throw verifyError;
    } catch (verifyFailure) {
      setError(friendlyError(verifyFailure));
    } finally {
      setBusy(null);
    }
  };

  const signInWithPassword = async (event) => {
    event?.preventDefault();
    if (!configured || !emailValid || password.length < 1 || busy) return;
    setBusy("signin");
    setError("");
    try {
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (signInError) throw signInError;
    } catch (signInFailure) {
      setError(friendlyError(signInFailure));
    } finally {
      setBusy(null);
    }
  };

  const resetToPhone = () => {
    setAuthType("phone");
    setStep("phone");
    setPhone("");
    setEmail("");
    setCode("");
    setPassword("");
    setError("");
    setSeconds(0);
  };

  const switchToEmail = () => {
    setAuthType("email");
    setStep("email");
    setPhone("");
    setEmail("");
    setCode("");
    setPassword("");
    setError("");
    setSeconds(0);
  };

  const switchToPassword = () => {
    setAuthType("password");
    setStep("password");
    setPhone("");
    setEmail("");
    setCode("");
    setPassword("");
    setError("");
    setSeconds(0);
  };

  const otpSentTo = authType === "phone" ? `${COUNTRY_CODE} ${digits}` : email;

  return (
    <div className="shell shell--centre">
      <div className="login">
        <Brand />
        <div>
          <h1 className="login__headline">Report a civic issue</h1>
          <p className="login__sub">Sign in to file and track complaints.</p>
        </div>

        {!configured ? (
          <p className="notice notice--amber">
            Sign-in isn&apos;t configured on this deployment. Add the Supabase URL and anon key to this
            app&apos;s environment variables.
          </p>
        ) : null}

        <div className="login__tabs" role="tablist">
          <button
            type="button"
            className={`login__tab ${authType === "phone" ? "login__tab--active" : ""}`}
            onClick={resetToPhone}
          >
            Mobile number
          </button>
          <button
            type="button"
            className={`login__tab ${authType === "email" ? "login__tab--active" : ""}`}
            onClick={switchToEmail}
          >
            Email OTP
          </button>
          <button
            type="button"
            className={`login__tab ${authType === "password" ? "login__tab--active" : ""}`}
            onClick={switchToPassword}
          >
            Email + password
          </button>
        </div>

        <form
          className="login__form"
          onSubmit={step === "code" ? verifyCode : authType === "password" ? signInWithPassword : sendCode}
        >
          {authType === "phone" ? (
            <div className="field">
              <label className="field__label" htmlFor="phone">
                Mobile number
              </label>
              <div className="input-group">
                <span className="input-group__prefix">{COUNTRY_CODE}</span>
                <input
                  id="phone"
                  className={`input ${phone && !phoneValid ? "input--invalid" : ""}`}
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  placeholder="10-digit number"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  disabled={step === "code" || busy === "send"}
                />
              </div>
              {phone && !phoneValid ? (
                <p className="field__error">Enter your 10-digit mobile number.</p>
              ) : null}
            </div>
          ) : authType === "email" ? (
            <div className="field">
              <label className="field__label" htmlFor="email">
                Email address
              </label>
              <input
                id="email"
                className={`input ${email && !emailValid ? "input--invalid" : ""}`}
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                disabled={step === "code" || busy === "send"}
              />
              {email && !emailValid ? (
                <p className="field__error">Enter a valid email address.</p>
              ) : null}
            </div>
          ) : (
            <>
              <div className="field">
                <label className="field__label" htmlFor="pwd-email">
                  Email address
                </label>
                <input
                  id="pwd-email"
                  className={`input ${email && !emailValid ? "input--invalid" : ""}`}
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  disabled={busy === "signin"}
                />
                {email && !emailValid ? (
                  <p className="field__error">Enter a valid email address.</p>
                ) : null}
              </div>

              <div className="field">
                <label className="field__label" htmlFor="pwd">
                  Password
                </label>
                <input
                  id="pwd"
                  className="input"
                  type="password"
                  autoComplete="current-password"
                  placeholder="Your password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  disabled={busy === "signin"}
                />
              </div>
            </>
          )}

          {step === "code" ? (
            <>
              <div className="field">
                <label className="field__label" htmlFor="otp">
                  Enter the OTP sent to {otpSentTo}
                </label>
                <input
                  id="otp"
                  className="input input--otp"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={code}
                  onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))}
                />
                {code.length > 0 && code.length < 6 ? (
                  <p className="field__hint">Enter the 6-digit code.</p>
                ) : null}
              </div>

              <button
                type="submit"
                className="btn btn--primary btn--large btn--block"
                disabled={!configured || code.length < 6 || busy === "verify"}
              >
                {busy === "verify" ? <span className="btn__spinner" aria-hidden="true" /> : null}
                Verify and continue
              </button>

              <div className="login__resend">
                {seconds > 0 ? (
                  <span>
                    Resend in 0:{String(seconds).padStart(2, "0")}
                  </span>
                ) : (
                  <button type="button" className="btn btn--text" onClick={sendCode} disabled={busy === "send"}>
                    Resend OTP
                  </button>
                )}
              </div>

              <button
                type="button"
                className="btn btn--text"
                onClick={() => {
                  setStep("phone");
                  setCode("");
                  setError("");
                }}
              >
                Change contact
              </button>
            </>
          ) : authType === "password" ? (
            <button
              type="submit"
              className="btn btn--primary btn--large btn--block"
              disabled={!configured || !emailValid || password.length < 1 || busy === "signin"}
            >
              {busy === "signin" ? <span className="btn__spinner" aria-hidden="true" /> : null}
              Sign in
            </button>
          ) : (
            <button
              type="submit"
              className="btn btn--primary btn--large btn--block"
              disabled={!configured || (authType === "phone" && !phoneValid) || (authType === "email" && !emailValid) || busy === "send"}
            >
              {busy === "send" ? <span className="btn__spinner" aria-hidden="true" /> : null}
              Send OTP
            </button>
          )}

          {error ? (
            <p className="field__error" role="alert">
              {error}
            </p>
          ) : null}
        </form>
      </div>
    </div>
  );
}
