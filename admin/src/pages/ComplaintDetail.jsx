import { useCallback, useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";

import { PriorityChip, StatusChip } from "../components/Chips";
import { ErrorState, LoadingState } from "../components/States";
import { useAdminAuth } from "../hooks/AdminAuthContext";
import { adminGetComplaint } from "../services/api";
import { departmentSlug } from "../services/departments";
import { categoryLabel, confirmationLabel, daysLabel, formatDateTime, formatRupees, geoLabel } from "../services/format";

export default function ComplaintDetail() {
  const { id } = useParams();
  const { accessToken } = useAdminAuth();
  const navigate = useNavigate();
  const [state, setState] = useState({ status: "loading", complaint: null, error: null });

  const load = useCallback(async () => {
    if (!accessToken || !id) return;
    setState((current) => ({ ...current, status: "loading", error: null }));
    try {
      const complaint = await adminGetComplaint(accessToken, id);
      setState({ status: "ready", complaint, error: null });
    } catch (error) {
      setState({ status: "error", complaint: null, error: error.message });
    }
  }, [accessToken, id]);

  useEffect(() => {
    load();
  }, [load]);

  const complaint = state.complaint;
  const slug = complaint ? departmentSlug(complaint.department) : null;
  const backTo = slug ? `/department/${slug}` : "/";

  return (
    <>
      <div className="page-head">
        <div>
          <button type="button" className="link-back" onClick={() => navigate(backTo)}>
            <ArrowLeft size={16} aria-hidden="true" />
            {complaint?.department || "Back"}
          </button>
          <h1 className="page-title">{complaint?.reference || "Complaint"}</h1>
          <p className="page-meta">
            {complaint ? `${categoryLabel(complaint.category)} · ${daysLabel(complaint.days_pending)} pending` : " "}
          </p>
        </div>

        {complaint && complaint.status !== "completed" ? (
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => navigate(`/complaints/${complaint.id}/complete`)}
          >
            Mark complete
          </button>
        ) : null}

        {complaint && complaint.status === "completed" ? (
          <span className="completed-label">Completed {formatDateTime(complaint.completed_at)}</span>
        ) : null}
      </div>

      {state.status === "loading" ? <LoadingState lines={5} label="Loading the complaint" /> : null}

      {state.status === "error" ? <ErrorState message={state.error} onRetry={load} /> : null}

      {state.status === "ready" && complaint ? (
        <div className="stack stack--wide">
          <div className="detail-grid">
            <div className="card card--pad">
              {complaint.photo_url ? (
                <img className="photo-large" src={complaint.photo_url} alt="Complaint photo" />
              ) : (
                <p className="muted">No photo on file.</p>
              )}
              {complaint.description ? (
                <div className="detail-report">
                  <span className="meta-label">Citizen report</span>
                  <p className="detail-description">{complaint.description}</p>
                </div>
              ) : null}
            </div>

            <div className="card card--pad">
              <dl className="meta-list">
                <div className="meta-item">
                  <dt className="meta-label">Token</dt>
                  <dd className="meta-value token-cell">{complaint.reference}</dd>
                </div>
                <div className="meta-item">
                  <dt className="meta-label">Department</dt>
                  <dd className="meta-value">{complaint.department || "—"}</dd>
                </div>
                <div className="meta-item">
                  <dt className="meta-label">Category</dt>
                  <dd className="meta-value">{categoryLabel(complaint.category)}</dd>
                </div>
                <div className="meta-item">
                  <dt className="meta-label">Priority</dt>
                  <dd className="meta-value">
                    <PriorityChip priority={complaint.priority} />
                  </dd>
                </div>
                <div className="meta-item">
                  <dt className="meta-label">Status</dt>
                  <dd className="meta-value">
                    <StatusChip status={complaint.status} />
                  </dd>
                </div>
                <div className="meta-item">
                  <dt className="meta-label">Days pending</dt>
                  <dd className="meta-value">{daysLabel(complaint.days_pending)}</dd>
                </div>
                <div className="meta-item">
                  <dt className="meta-label">Penalty accrued</dt>
                  <dd className={`meta-value${complaint.penalty_amount > 0 ? " penalty-text" : ""}`}>
                    {complaint.penalty_amount > 0
                      ? `${formatRupees(complaint.penalty_amount)} (+${formatRupees(complaint.penalty_daily_rate)}/day)`
                      : "₹0 (Cleared)"}
                  </dd>
                </div>
                {confirmationLabel(complaint.confirmation_status) ? (
                  <div className="meta-item">
                    <dt className="meta-label">Citizen confirmation</dt>
                    <dd className="meta-value">
                      {confirmationLabel(complaint.confirmation_status)}
                      {complaint.rejection_reason ? ` — ${complaint.rejection_reason}` : ""}
                    </dd>
                  </div>
                ) : null}
                <div className="meta-item">
                  <dt className="meta-label">Location</dt>
                  <dd className="meta-value">
                    {geoLabel(complaint.latitude, complaint.longitude, complaint.altitude)}
                  </dd>
                </div>
                <div className="meta-item">
                  <dt className="meta-label">Captured</dt>
                  <dd className="meta-value">{formatDateTime(complaint.captured_at)}</dd>
                </div>
                <div className="meta-item">
                  <dt className="meta-label">Received</dt>
                  <dd className="meta-value">{formatDateTime(complaint.created_at)}</dd>
                </div>
              </dl>
            </div>
          </div>

          <section className="card card--pad" aria-labelledby="timeline-title">
            <h2 id="timeline-title" className="card__title">
              Timeline
            </h2>
            <ol className="timeline">
              {(complaint.timeline ?? []).map((event, index) => (
                <li className="timeline__item" key={`${event.kind}-${index}`}>
                  <span className="timeline__dot" aria-hidden="true" />
                  <p className="timeline__label">{event.label}</p>
                  <p className="timeline__time">{formatDateTime(event.at)}</p>
                  {event.detail ? <p className="timeline__detail">{event.detail}</p> : null}
                  {typeof event.confidence === "number" ? (
                    <p className="timeline__detail">Confidence {Math.round(event.confidence * 100)}%</p>
                  ) : null}
                </li>
              ))}
            </ol>
          </section>

          {complaint.status === "completed" ? (
            <section className="card card--pad" aria-labelledby="completion-title">
              <h2 id="completion-title" className="card__title">
                Completion
              </h2>
              <p className="meta-label">Completed</p>
              <p className="meta-value">{formatDateTime(complaint.completed_at)}</p>
              {complaint.completion_note ? (
                <p className="detail-description">{complaint.completion_note}</p>
              ) : null}
              {complaint.completion_proof_url ? (
                <img className="proof-image" src={complaint.completion_proof_url} alt="Completion proof" />
              ) : null}
            </section>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
