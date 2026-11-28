import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronRight, MapPin, Search, ShieldCheck } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { CitizenFooter } from "../components/CitizenFooter";
import { PriorityChip, StatusChip } from "../components/Chips";
import { EmptyState, ErrorState, LoadingState } from "../components/States";
import { useAuth } from "../hooks/AuthContext";
import { listComplaints } from "../services/api";
import { categoryLabel, formatDateTime, formatGeo } from "../services/format";

export default function VerifyReport() {
  const { accessToken } = useAuth();
  const navigate = useNavigate();
  const [state, setState] = useState({ status: "loading", complaints: [], error: null });
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState(null);

  const load = useCallback(async () => {
    if (!accessToken) return;
    setState((current) => ({ ...current, status: "loading", error: null }));
    try {
      const data = await listComplaints(accessToken);
      const list = data.complaints ?? [];
      setState({ status: "ready", complaints: list, error: null });
      if (list.length > 0) {
        setSelectedId((prev) => prev || list[0].id);
      }
    } catch (error) {
      setState({ status: "error", complaints: [], error: error.message });
    }
  }, [accessToken]);

  useEffect(() => {
    load();
  }, [load]);

  const normalized = query.trim().toUpperCase();
  const matched = useMemo(() => {
    if (!normalized) return state.complaints.find((item) => item.id === selectedId) ?? state.complaints[0] ?? null;
    return (
      state.complaints.find(
        (item) =>
          item.reference?.toUpperCase() === normalized ||
          item.reference?.toUpperCase().includes(normalized),
      ) ?? null
    );
  }, [state.complaints, selectedId, normalized]);

  return (
    <div className="shell shell--with-footer">
      <div className="stack stack--tight">
        <h1 className="page-title">Verify your report</h1>
        <p className="muted">Check AI verification, geo-tag, and live status using your report token.</p>
      </div>

      <div className="field">
        <label className="field__label" htmlFor="verify-token">
          Report token
        </label>
        <div className="input-search">
          <Search size={16} className="input-search__icon" aria-hidden="true" />
          <input
            id="verify-token"
            className="input input--search"
            type="text"
            placeholder="e.g. CMP-4F3K29QD"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
      </div>

      {state.status === "loading" ? <LoadingState lines={3} label="Loading your reports" /> : null}

      {state.status === "error" ? <ErrorState message={state.error} onRetry={load} /> : null}

      {state.status === "ready" && state.complaints.length === 0 ? (
        <EmptyState
          title="No reports to verify"
          text="Submit an issue first and your verified report record will appear here."
          icon={<ShieldCheck size={20} />}
        />
      ) : null}

      {state.status === "ready" && state.complaints.length > 0 && !matched ? (
        <div className="notice notice--amber">
          No report found matching <strong>{query.trim()}</strong>. Check the token and try again.
        </div>
      ) : null}

      {matched ? (
        <div className="card stack">
          <div className="card__row">
            <span className="verify-badge">
              <ShieldCheck size={16} aria-hidden="true" />
              AI Verified Report
            </span>
            <StatusChip status={matched.status} />
          </div>

          <div className="card__row">
            <div>
              <p className="card__title">{categoryLabel(matched.category)}</p>
              <p className="muted">{matched.reference}</p>
            </div>
            <PriorityChip priority={matched.priority} />
          </div>

          {matched.description ? (
            <div className="verify-note">
              <span className="detail-row__label">Your report</span>
              <p>{matched.description}</p>
            </div>
          ) : null}

          {matched.ai_summary ? (
            <div className="verify-note">
              <span className="detail-row__label">
                AI check
                {typeof matched.ai_confidence === "number"
                  ? ` · ${Math.round(matched.ai_confidence * 100)}% confidence`
                  : ""}
              </span>
              <p className="muted">{matched.ai_summary}</p>
            </div>
          ) : null}

          <div className="meta-grid">
            <div className="detail-row">
              <span className="detail-row__label">Geo-tag</span>
              <span className="detail-row__value verify-geo">
                <MapPin size={14} aria-hidden="true" />
                {formatGeo(matched.latitude, matched.longitude)}
              </span>
            </div>
            <div className="detail-row">
              <span className="detail-row__label">Captured</span>
              <span className="detail-row__value">{formatDateTime(matched.captured_at)}</span>
            </div>
          </div>

          <button
            type="button"
            className="btn btn--secondary btn--block"
            onClick={() => navigate(`/history/${matched.id}`)}
          >
            Track full timeline
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {state.complaints.length > 1 ? (
        <section className="stack stack--tight" aria-label="Your recent reports">
          <h2 className="field__label">Recent reports</h2>
          <div className="chip-row">
            {state.complaints.slice(0, 6).map((item) => {
              const active = matched?.id === item.id && !normalized;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`pill-select${active ? " pill-select--active" : ""}`}
                  onClick={() => {
                    setQuery("");
                    setSelectedId(item.id);
                  }}
                >
                  {item.reference}
                </button>
              );
            })}
          </div>
        </section>
      ) : null}

      <CitizenFooter />
    </div>
  );
}
