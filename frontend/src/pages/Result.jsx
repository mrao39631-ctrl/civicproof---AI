import { Navigate, useNavigate } from "react-router-dom";
import { Check, X } from "lucide-react";

import { PriorityChip } from "../components/Chips";
import { useCapture } from "../hooks/CaptureContext";
import { categoryLabel, formatDateTime } from "../services/format";

const DEPARTMENTS = {
  sanitation: "Sanitation",
  electrical: "Electrical",
  roads: "Roads",
  water: "Water",
};

export default function Result() {
  const { outcome, reset } = useCapture();
  const navigate = useNavigate();

  if (!outcome || outcome.needsFallback) return <Navigate to="/" replace />;

  const registered = outcome.registered === true;
  const complaint = outcome.complaint ?? {};

  return (
    <div className="shell">
      {registered ? (
        <>
          <span className="result-mark result-mark--success" aria-hidden="true">
            <Check size={28} strokeWidth={2.5} />
          </span>
          <h1 className="result-head">Complaint registered</h1>

          <div className="card detail-rows">
            <div className="detail-row">
              <span className="detail-row__label">Category</span>
              <span className="detail-row__value">{categoryLabel(complaint.category)}</span>
            </div>
            <div className="detail-row">
              <span className="detail-row__label">Priority</span>
              <span className="detail-row__value">
                <PriorityChip priority={complaint.priority} />
              </span>
            </div>
            <div className="detail-row">
              <span className="detail-row__label">Token</span>
              <span className="detail-row__value">{complaint.reference}</span>
            </div>
            <div className="detail-row">
              <span className="detail-row__label">Filed</span>
              <span className="detail-row__value">{formatDateTime(complaint.created_at)}</span>
            </div>
          </div>

          <div className="next-steps">
            <p className="next-steps__title">What happens next</p>
            <ol>
              <li>
                Your complaint goes to the {DEPARTMENTS[complaint.category] || "municipal"} department.
              </li>
              <li>If it is still pending after a week, the department is alerted every day.</li>
              <li>When the work is completed you get a written message and a voice message.</li>
            </ol>
          </div>

          <button
            type="button"
            className="btn btn--primary btn--large btn--block"
            onClick={() => {
              reset();
              navigate("/", { replace: true });
            }}
          >
            Back to home
          </button>
          <button
            type="button"
            className="btn btn--text"
            onClick={() => {
              reset();
              navigate("/history", { replace: true });
            }}
          >
            View my complaints
          </button>
        </>
      ) : (
        <>
          <span className="result-mark result-mark--danger" aria-hidden="true">
            <X size={28} strokeWidth={2.5} />
          </span>
          <h1 className="result-head">Complaint not registered</h1>
          <p className="muted">{outcome.reason || "No civic issue was found in this photo."}</p>

          <button
            type="button"
            className="btn btn--primary btn--large btn--block"
            onClick={() => {
              reset();
              navigate("/camera", { replace: true });
            }}
          >
            Retry
          </button>
          <button
            type="button"
            className="btn btn--text"
            onClick={() => {
              reset();
              navigate("/", { replace: true });
            }}
          >
            Back to home
          </button>
        </>
      )}
    </div>
  );
}
