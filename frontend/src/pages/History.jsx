import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Camera, ChevronLeft } from "lucide-react";

import { CitizenFooter } from "../components/CitizenFooter";
import { PriorityChip, StatusChip } from "../components/Chips";
import { EmptyState, ErrorState, LoadingState } from "../components/States";
import { useAuth } from "../hooks/AuthContext";
import { listComplaints } from "../services/api";
import { categoryLabel, daysPendingLabel, formatDate } from "../services/format";

export default function History() {
  const { accessToken } = useAuth();
  const navigate = useNavigate();
  const [state, setState] = useState({ status: "loading", complaints: [], error: null });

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

  return (
    <div className="shell shell--with-footer">
      <div className="page-header">
        <button type="button" className="page-header__back" onClick={() => navigate("/")}>
          <ChevronLeft size={20} aria-hidden="true" />
          Home
        </button>
      </div>

      <h1 className="page-title">Track your reports</h1>

      {state.status === "loading" ? <LoadingState lines={4} label="Loading your complaints" /> : null}

      {state.status === "error" ? <ErrorState message={state.error} onRetry={load} /> : null}

      {state.status === "ready" && state.complaints.length === 0 ? (
        <EmptyState
          title="Nothing reported yet"
          text="Your complaints will appear here with their status."
          action={
            <button type="button" className="btn btn--primary" onClick={() => navigate("/camera")}>
              <Camera size={18} aria-hidden="true" />
              Report an issue
            </button>
          }
        />
      ) : null}

      {state.complaints.length > 0 ? (
        <div className="complaint-list">
          {state.complaints.map((complaint) => (
            <button
              type="button"
              key={complaint.id}
              className="complaint-row"
              onClick={() => navigate(`/history/${complaint.id}`)}
            >
              {complaint.photo_url ? (
                <img className="complaint-row__thumb" src={complaint.photo_url} alt="" />
              ) : (
                <span className="complaint-row__thumb" aria-hidden="true" />
              )}
              <span className="complaint-row__body">
                <span className="complaint-row__title">{categoryLabel(complaint.category)}</span>
                <span className="complaint-row__meta">
                  {complaint.reference} · {formatDate(complaint.created_at)}
                </span>
                <span className="complaint-row__meta">
                  {daysPendingLabel(complaint.days_pending, complaint.status)}
                </span>
                {complaint.description ? (
                  <span className="report-snippet">{complaint.description}</span>
                ) : null}
                <span className="chip-row mt-1">
                  <StatusChip status={complaint.status} />
                  <PriorityChip priority={complaint.priority} />
                </span>
              </span>
            </button>
          ))}
        </div>
      ) : null}

      <CitizenFooter />
    </div>
  );
}
