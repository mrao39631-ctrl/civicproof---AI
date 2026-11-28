import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, ChevronRight } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";

import { ErrorState, LoadingState } from "../components/States";
import { useAdminAuth } from "../hooks/AdminAuthContext";
import { adminListComplaints } from "../services/api";
import { formatDateTime, formatRupees } from "../services/format";

const METRICS = [
  { key: "received", label: "Received" },
  { key: "pending", label: "Pending" },
  { key: "overdue", label: "Overdue" },
  { key: "completed_today", label: "Completed today" },
  { key: "penalty_amount", label: "Penalty accrued", currency: true },
];

function MetricRow({ values }) {
  return (
    <div className="metric-strip metric-strip--5">
      {METRICS.map(({ key, label, currency }) => (
        <div className="metric" key={key}>
          <span className="metric__label">{label}</span>
          <span className="metric__value">
            {currency ? formatRupees(values?.[key] ?? 0) : (values?.[key] ?? 0)}
          </span>
        </div>
      ))}
    </div>
  );
}

export default function Overview() {
  const { accessToken } = useAdminAuth();
  const navigate = useNavigate();
  const [state, setState] = useState({ status: "loading", summary: null, error: null, updatedAt: null });

  const load = useCallback(async () => {
    if (!accessToken) return;
    setState((current) => ({ ...current, status: "loading", error: null }));
    try {
      const data = await adminListComplaints(accessToken, {});
      setState({
        status: "ready",
        summary: data.summary,
        error: null,
        updatedAt: new Date().toISOString(),
      });
    } catch (error) {
      setState({ status: "error", summary: null, error: error.message, updatedAt: null });
    }
  }, [accessToken]);

  useEffect(() => {
    load();
  }, [load]);

  const summary = state.summary;
  const totals = summary?.total;
  const departments = summary?.departments ?? [];
  const overdueAcross = departments.filter((department) => department.overdue > 0).length;

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">Overview</h1>
          {state.updatedAt ? <p className="page-meta">Updated {formatDateTime(state.updatedAt)}</p> : null}
        </div>
        <button type="button" className="btn btn--secondary" onClick={load} disabled={state.status === "loading"}>
          Refresh
        </button>
      </div>

      {state.status === "loading" ? <LoadingState lines={4} label="Loading the overview" /> : null}

      {state.status === "error" ? <ErrorState message={state.error} onRetry={load} /> : null}

      {state.status === "ready" && summary ? (
        <div className="stack stack--wide">
          {totals.overdue > 0 ? (
            <Link to="/alerts" className="banner">
              <span className="banner__body">
                <AlertTriangle size={20} aria-hidden="true" />
                <span>
                  {totals.overdue} complaint{totals.overdue === 1 ? "" : "s"} overdue across {overdueAcross}{" "}
                  department{overdueAcross === 1 ? "" : "s"}
                </span>
              </span>
              <span className="banner__link">
                View alerts
                <ChevronRight size={18} aria-hidden="true" />
              </span>
            </Link>
          ) : null}

          <MetricRow values={totals} />

          {totals.received === 0 ? (
            <p className="notice notice--neutral">No complaints yet.</p>
          ) : null}

          <div className="dept-grid">
            {departments.map((department) => (
              <button
                key={department.slug}
                type="button"
                className="dept-card"
                onClick={() => navigate(`/department/${department.slug}`)}
              >
                <span className="dept-card__head">
                  <span className="dept-card__name">{department.name}</span>
                  <ChevronRight size={20} aria-hidden="true" />
                </span>
                <span className="dept-card__metrics">
                  {METRICS.map(({ key, label, currency }) => (
                    <span className="dept-metric" key={key}>
                      <span className="dept-metric__label">{label}</span>
                      <span className={`dept-metric__value${currency && department[key] > 0 ? " penalty-text" : ""}`}>
                        {currency ? formatRupees(department[key] ?? 0) : department[key]}
                      </span>
                    </span>
                  ))}
                </span>
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </>
  );
}
