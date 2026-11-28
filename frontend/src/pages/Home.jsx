import { useCallback, useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Camera, CheckCircle2, ChevronRight, ClipboardList, ShieldCheck } from "lucide-react";

import { CitizenFooter } from "../components/CitizenFooter";
import { PriorityChip, StatusChip, TokenChip } from "../components/Chips";
import { ErrorState, LoadingState } from "../components/States";
import { useAuth } from "../hooks/AuthContext";
import { useCapture } from "../hooks/CaptureContext";
import { listComplaints } from "../services/api";
import { categoryLabel, daysPendingLabel, formatDate } from "../services/format";

export default function Home() {
  const { accessToken, tokenId } = useAuth();
  const { reset } = useCapture();
  const location = useLocation();
  const navigate = useNavigate();
  const [justSubmitted] = useState(() => location.state?.justSubmitted ?? null);
  const [state, setState] = useState({ status: "loading", complaints: [], error: null });

  useEffect(() => {
    if (location.state?.justSubmitted) {
      reset();
      window.history.replaceState({}, document.title);
    }
  }, [location.state, reset]);

  const load = useCallback(async () => {
    if (!accessToken) return;
    setState((current) => ({ ...current, status: "loading", error: null }));
    try {
      const data = await listComplaints(accessToken);
      setState({ status: "ready", complaints: data.complaints ?? [], error: null });
    } catch (error) {
      setState({ status: "error", complaints: [], error: error.message });
    }
  }, [accessToken]);

  useEffect(() => {
    load();
  }, [load]);

  const last = state.complaints[0] ?? null;

  return (
    <div className="shell shell--with-footer">
      <div className="greeting">
        <h1 className="greeting__title">Hello</h1>
        <TokenChip token={tokenId} />
      </div>

      {justSubmitted ? (
        <div className="submit-banner" role="status">
          <CheckCircle2 size={18} className="submit-banner__icon" aria-hidden="true" />
          <div className="submit-banner__body">
            <p className="submit-banner__title">Report submitted · {justSubmitted.reference}</p>
            <p className="muted">
              Sent to {categoryLabel(justSubmitted.category)} department. Track status below.
            </p>
          </div>
        </div>
      ) : null}

      <button type="button" className="cta-camera" onClick={() => navigate("/camera")}>
        <span className="cta-camera__icon" aria-hidden="true">
          <Camera size={28} strokeWidth={2} />
        </span>
        Report an issue
      </button>

      <section className="stack stack--tight" aria-label="Recent report">
        <div className="card__row">
          <h2 className="card__title">Recent report</h2>
          {last ? (
            <button type="button" className="btn btn--text btn--compact" onClick={() => navigate(`/history/${last.id}`)}>
              Track report
            </button>
          ) : null}
        </div>

        {state.status === "loading" ? <LoadingState lines={2} label="Loading your recent report" /> : null}

        {state.status === "error" ? (
          <ErrorState message={state.error} onRetry={load} />
        ) : null}

        {state.status === "ready" && !last ? (
          <div className="card">
            <p className="muted">No reports yet. Take a photo to report the first one.</p>
          </div>
        ) : null}

        {last ? (
          <button
            type="button"
            className="card card--button"
            onClick={() => navigate(`/history/${last.id}`)}
          >
            <div className="card__row">
              <span className="card__title">{categoryLabel(last.category)}</span>
              <StatusChip status={last.status} />
            </div>
            <div className="chip-row mt-1">
              <PriorityChip priority={last.priority} />
              <span className="muted">{last.reference}</span>
            </div>
            {last.description ? <p className="report-snippet mt-1">{last.description}</p> : null}
            <p className="muted mt-1">
              {formatDate(last.created_at)} · {daysPendingLabel(last.days_pending, last.status)}
            </p>
          </button>
        ) : null}
      </section>

      <div className="stack stack--tight">
        <button type="button" className="link-row" onClick={() => navigate("/history")}>
          <span className="row">
            <ClipboardList size={18} aria-hidden="true" />
            <span>Track your reports</span>
          </span>
          <ChevronRight size={20} aria-hidden="true" />
        </button>

        <button type="button" className="link-row" onClick={() => navigate("/verify")}>
          <span className="row">
            <ShieldCheck size={18} aria-hidden="true" />
            <span>Verify your report</span>
          </span>
          <ChevronRight size={20} aria-hidden="true" />
        </button>
      </div>

      <CitizenFooter />
    </div>
  );
}
