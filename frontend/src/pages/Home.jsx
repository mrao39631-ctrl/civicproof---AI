import { useCallback, useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Camera, Check, CheckCircle2, ChevronRight, ClipboardList, Gift, ShieldCheck, X } from "lucide-react";

import { CitizenFooter } from "../components/CitizenFooter";
import { PriorityChip, StatusChip, TokenChip } from "../components/Chips";
import { ErrorState, LoadingState } from "../components/States";
import { useAuth } from "../hooks/AuthContext";
import { useCapture } from "../hooks/CaptureContext";
import { confirmComplaint, getRewards, listComplaints } from "../services/api";
import { categoryLabel, daysPendingLabel, formatDate } from "../services/format";

export default function Home() {
  const { accessToken, tokenId } = useAuth();
  const { reset } = useCapture();
  const location = useLocation();
  const navigate = useNavigate();
  const [justSubmitted] = useState(() => location.state?.justSubmitted ?? null);
  const [state, setState] = useState({ status: "loading", complaints: [], wallet: null, error: null });
  const [confirmBusyId, setConfirmBusyId] = useState(null);
  const [confirmNotice, setConfirmNotice] = useState(null);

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
      const [data, wallet] = await Promise.all([
        listComplaints(accessToken),
        getRewards(accessToken).catch(() => null),
      ]);
      setState({ status: "ready", complaints: data.complaints ?? [], wallet, error: null });
    } catch (error) {
      setState({ status: "error", complaints: [], wallet: null, error: error.message });
    }
  }, [accessToken]);

  useEffect(() => {
    load();
  }, [load]);

  const handleConfirm = async (complaint, resolved) => {
    if (confirmBusyId) return;
    setConfirmBusyId(complaint.id);
    setConfirmNotice(null);
    try {
      const res = await confirmComplaint(accessToken, complaint.id, {
        resolved,
        reason: resolved ? null : "Issue still needs work.",
      });
      setConfirmNotice(
        resolved
          ? `Confirmed ${res.reference}! +₹${res.reward_earned} added to your rewards.`
          : `Reopened ${res.reference} — sent back to the department.`,
      );
      await load();
    } catch (error) {
      setConfirmNotice(error.message);
    } finally {
      setConfirmBusyId(null);
    }
  };

  const awaiting = state.complaints.filter((item) => item.confirmation_status === "awaiting_confirmation");
  const last = state.complaints[0] ?? null;
  const wallet = state.wallet;

  return (
    <div className="shell shell--with-footer">
      <div className="greeting">
        <h1 className="greeting__title">Hello</h1>
        <TokenChip token={tokenId} />
      </div>

      <div className="wallet-card">
        <div>
          <p className="wallet-card__label">Civic rewards</p>
          <p className="wallet-card__amount">₹{wallet?.available_balance ?? 0}</p>
          <p className="wallet-card__meta">Use on bijli, water &amp; bus bills</p>
        </div>
        <button type="button" className="btn btn--secondary btn--compact" onClick={() => navigate("/rewards")}>
          <Gift size={15} aria-hidden="true" />
          Redeem
        </button>
      </div>

      {confirmNotice ? (
        <div className="submit-banner" role="status">
          <CheckCircle2 size={18} className="submit-banner__icon" aria-hidden="true" />
          <p className="submit-banner__title">{confirmNotice}</p>
        </div>
      ) : null}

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

      {awaiting.length > 0 ? (
        <section className="stack stack--tight" aria-label="Confirm completed work">
          <h2 className="card__title">Confirm work ({awaiting.length})</h2>
          {awaiting.map((item) => {
            const busy = confirmBusyId === item.id;
            return (
              <div className="confirm-card" key={item.id}>
                <div className="card__row">
                  <span className="card__title">
                    {categoryLabel(item.category)} · {item.reference}
                  </span>
                  <span className="chip chip--completed">Work submitted</span>
                </div>
                {item.completion_proof_url ? (
                  <img
                    className="confirm-card__proof"
                    src={item.completion_proof_url}
                    alt="Completion proof from Municipal Corporation"
                  />
                ) : null}
                {item.completion_note ? <p className="muted">{item.completion_note}</p> : null}
                <p className="field__hint">Kya yeh kaam sahi se ho gaya hai?</p>
                <div className="row">
                  <button
                    type="button"
                    className="btn btn--primary grow"
                    disabled={busy}
                    onClick={() => handleConfirm(item, true)}
                  >
                    <Check size={16} aria-hidden="true" />
                    Yes, done (+₹{item.reward_amount})
                  </button>
                  <button
                    type="button"
                    className="btn btn--secondary grow"
                    disabled={busy}
                    onClick={() => handleConfirm(item, false)}
                  >
                    <X size={16} aria-hidden="true" />
                    Not done
                  </button>
                </div>
              </div>
            );
          })}
        </section>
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
              {last.confirmation_status === "confirmed" ? (
                <span className="chip chip--completed">+₹{last.earned_reward} reward</span>
              ) : null}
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
