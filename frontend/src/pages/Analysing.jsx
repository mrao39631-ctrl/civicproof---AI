import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

import { ErrorState } from "../components/States";
import { useAuth } from "../hooks/AuthContext";
import { useCapture } from "../hooks/CaptureContext";
import { analyzePhoto, createComplaint } from "../services/api";

/**
 * PRD §6.3: the photo is analysed first. If Gemini is unsure the app moves to
 * the fallback screen; otherwise the complaint is validated and registered and
 * the result screen shows the outcome.
 */
export default function Analysing() {
  const { capture, setOutcome } = useCapture();
  const { accessToken } = useAuth();
  const navigate = useNavigate();
  const started = useRef(false);
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!capture) {
      navigate("/", { replace: true });
    }
  }, [capture, navigate]);

  useEffect(() => {
    if (!capture || !accessToken || started.current) return;
    started.current = true;

    const run = async () => {
      setError(null);
      try {
        const analysis = await analyzePhoto(accessToken, capture);
        if (analysis.needs_fallback) {
          setOutcome({ needsFallback: true, analysis });
          navigate("/fallback", { replace: true });
          return;
        }
        if (analysis.issue_detected === false) {
          const reason =
            analysis.summary && analysis.reason
              ? `${analysis.reason} (${analysis.summary})`
              : analysis.reason || analysis.summary;
          setOutcome({ registered: false, needs_fallback: false, reason, analysis });
          navigate("/result", { replace: true });
          return;
        }

        const result = await createComplaint(accessToken, { ...capture, inputMethod: "photo" });
        if (result.registered === false && result.needs_fallback) {
          setOutcome({ needsFallback: true, analysis });
          navigate("/fallback", { replace: true });
          return;
        }

        setOutcome({ ...result, analysis });
        if (result.registered === true) {
          navigate("/", { replace: true, state: { justSubmitted: result.complaint } });
        } else {
          navigate("/result", { replace: true });
        }
      } catch (failure) {
        setError(failure.message);
      }
    };

    run();
  }, [capture, accessToken, navigate, setOutcome, attempt]);

  const retry = () => {
    started.current = false;
    setError(null);
    setAttempt((value) => value + 1);
  };

  if (!capture) return null;

  return (
    <div className="shell">
      <div className="centre-stack">
        <img className="analyse-thumb" src={capture.previewUrl} alt="The photo you captured" />

        {error ? (
          <div className="center-actions">
            <ErrorState
              message={error}
              onRetry={retry}
              retryLabel="Try again"
            />
            <button type="button" className="btn btn--secondary btn--block" onClick={() => navigate("/camera")}>
              Retake photo
            </button>
          </div>
        ) : (
          <>
            <div className="progress" role="progressbar" aria-label="Checking your photo">
              <div className="progress__bar" />
            </div>
            <p className="card__title">AI is checking your photo</p>
            <p className="muted">This usually takes a few seconds.</p>
          </>
        )}
      </div>
    </div>
  );
}
