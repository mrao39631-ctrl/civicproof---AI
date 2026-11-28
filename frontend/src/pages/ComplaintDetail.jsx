import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ChevronLeft } from "lucide-react";

import { CitizenFooter } from "../components/CitizenFooter";
import { PriorityChip, StatusChip } from "../components/Chips";
import { ErrorState, LoadingState } from "../components/States";
import { useAuth } from "../hooks/AuthContext";
import { getComplaint } from "../services/api";
import { categoryLabel, daysPendingLabel, formatDateTime, formatGeo } from "../services/format";

export default function ComplaintDetail() {
  const { id } = useParams();
  const { accessToken } = useAuth();
  const navigate = useNavigate();
  const [state, setState] = useState({ status: "loading", complaint: null, error: null });

  const load = useCallback(async () => {
    if (!accessToken) return;
    setState((current) => ({ ...current, status: "loading", error: null }));
    try {
      const complaint = await getComplaint(accessToken, id);
      setState({ status: "ready", complaint, error: null });
    } catch (error) {
      setState({ status: "error", complaint: null, error: error.message });
    }
  }, [accessToken, id]);

  useEffect(() => {
    load();
  }, [load]);

  const complaint = state.complaint;

  return (
    <div className="shell shell--with-footer">
      <div className="page-header">
        <button type="button" className="page-header__back" onClick={() => navigate("/history")}>
          <ChevronLeft size={20} aria-hidden="true" />
          My complaints
        </button>
        {complaint ? <StatusChip status={complaint.status} /> : null}
      </div>

      {state.status === "loading" ? <LoadingState lines={5} label="Loading the complaint" /> : null}

      {state.status === "error" ? (
        <>
          <ErrorState message={state.error} onRetry={load} />
          <button type="button" className="btn btn--secondary btn--block" onClick={() => navigate("/history")}>
            Back to my complaints
          </button>
        </>
      ) : null}

      {complaint ? (
        <>
          {complaint.photo_url ? (
            <img className="detail-photo" src={complaint.photo_url} alt="The photo you submitted" />
          ) : null}

          <div className="stack stack--tight">
            <h1 className="page-title">{categoryLabel(complaint.category)}</h1>
            <p className="muted">
              {complaint.reference} · {formatDateTime(complaint.created_at)}
            </p>
            <div className="chip-row">
              <PriorityChip priority={complaint.priority} />
            </div>
          </div>

          <div className="card meta-grid">
            <div className="detail-row">
              <span className="detail-row__label">Status</span>
              <span className="detail-row__value">
                {daysPendingLabel(complaint.days_pending, complaint.status)}
              </span>
            </div>
            <div className="detail-row">
              <span className="detail-row__label">Captured</span>
              <span className="detail-row__value">{formatDateTime(complaint.captured_at)}</span>
            </div>
            <div className="detail-row">
              <span className="detail-row__label">Location</span>
              <span className="detail-row__value">{formatGeo(complaint.latitude, complaint.longitude)}</span>
            </div>
            <div className="detail-row">
              <span className="detail-row__label">Completed</span>
              <span className="detail-row__value">
                {complaint.completed_at ? formatDateTime(complaint.completed_at) : "—"}
              </span>
            </div>
          </div>

          {complaint.description ? (
            <div className="card">
              <p className="detail-row__label">Your description</p>
              <p>{complaint.description}</p>
            </div>
          ) : null}

          <section className="stack stack--tight">
            <h2 className="card__title">Timeline</h2>
            <div className="timeline">
              {(complaint.timeline ?? []).map((event, index) => (
                <div className="timeline__item" key={`${event.kind}-${index}`}>
                  <span className="timeline__dot" aria-hidden="true" />
                  <p className="timeline__label">{event.label}</p>
                  <p className="timeline__time">{formatDateTime(event.at)}</p>
                  {event.detail ? <p className="timeline__detail">{event.detail}</p> : null}
                </div>
              ))}
            </div>
          </section>

          {complaint.status === "completed" ? (
            <div className="card stack stack--tight">
              <p className="card__title">Completion</p>
              <p className="muted">{complaint.completion_note}</p>
              {complaint.completion_proof_url ? (
                <img
                  className="detail-photo"
                  src={complaint.completion_proof_url}
                  alt="Proof of the completed work"
                />
              ) : null}
            </div>
          ) : null}

          <button type="button" className="btn btn--secondary btn--block" onClick={() => navigate("/history")}>
            Back to my complaints
          </button>
        </>
      ) : null}

      <CitizenFooter />
    </div>
  );
}
