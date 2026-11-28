import { useCallback, useEffect, useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { PriorityChip, StatusChip } from "../components/Chips";
import { EmptyState, ErrorState, LoadingState } from "../components/States";
import { useAdminAuth } from "../hooks/AdminAuthContext";
import { adminAlerts } from "../services/api";
import { categoryLabel, daysLabel, formatDateTime, formatRupees } from "../services/format";

export default function Alerts() {
  const { accessToken } = useAdminAuth();
  const navigate = useNavigate();
  const [state, setState] = useState({ status: "loading", data: null, error: null });
  const [collapsed, setCollapsed] = useState({});

  const load = useCallback(async () => {
    if (!accessToken) return;
    setState((current) => ({ ...current, status: "loading", error: null }));
    try {
      const data = await adminAlerts(accessToken);
      setState({ status: "ready", data, error: null });
    } catch (error) {
      setState({ status: "error", data: null, error: error.message });
    }
  }, [accessToken]);

  useEffect(() => {
    load();
  }, [load]);

  const groups = state.data?.departments ?? [];

  const toggle = (slug) => {
    setCollapsed((current) => ({ ...current, [slug]: !current[slug] }));
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">Alerts</h1>
          <p className="page-meta">
            {state.status === "ready"
              ? `${state.data.overdue_total} overdue complaint${state.data.overdue_total === 1 ? "" : "s"}`
              : "Overdue complaints by department"}
          </p>
        </div>
        <button type="button" className="btn btn--secondary" onClick={load} disabled={state.status === "loading"}>
          Refresh
        </button>
      </div>

      {state.status === "loading" ? <LoadingState lines={4} label="Loading alerts" /> : null}
      {state.status === "error" ? <ErrorState message={state.error} onRetry={load} /> : null}

      {state.status === "ready" && groups.length === 0 ? (
        <EmptyState title="No overdue complaints." text="Every pending complaint is still within 7 days." />
      ) : null}

      {state.status === "ready" && groups.length > 0 ? (
        <div className="stack stack--wide">
          {groups.map((group) => {
            const isCollapsed = Boolean(collapsed[group.slug]);
            return (
              <section className="card card--flush" key={group.slug} aria-labelledby={`group-${group.slug}`}>
                <button
                  type="button"
                  className="alert-group__head"
                  aria-expanded={!isCollapsed}
                  onClick={() => toggle(group.slug)}
                >
                  <span className="alert-group__title">
                    {isCollapsed ? <ChevronRight size={18} aria-hidden="true" /> : <ChevronDown size={18} aria-hidden="true" />}
                    <span id={`group-${group.slug}`} className="card__title">
                      {group.department}
                    </span>
                  </span>
                  <span className="muted">
                    {group.count} overdue
                  </span>
                </button>

                {!isCollapsed ? (
                  <div className="table-card table-card--flush">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th scope="col">Token</th>
                          <th scope="col">Category</th>
                          <th scope="col">Priority</th>
                          <th scope="col">Days pending</th>
                          <th scope="col">Penalty</th>
                          <th scope="col">Alerts</th>
                          <th scope="col">Last alert</th>
                          <th scope="col">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {group.complaints.map((complaint) => (
                          <tr
                            key={complaint.id}
                            className="row-click"
                            tabIndex={0}
                            onClick={() => navigate(`/complaints/${complaint.id}`)}
                            onKeyDown={(event) => {
                              if (event.key === "Enter" || event.key === " ") {
                                event.preventDefault();
                                navigate(`/complaints/${complaint.id}`);
                              }
                            }}
                          >
                            <td className="token-cell">{complaint.reference}</td>
                            <td>{categoryLabel(complaint.category)}</td>
                            <td>
                              <PriorityChip priority={complaint.priority} />
                            </td>
                            <td>{daysLabel(complaint.days_pending)}</td>
                            <td className="penalty-text">
                              <strong>{formatRupees(complaint.penalty_amount)}</strong>
                            </td>
                            <td>{complaint.alert_count}</td>
                            <td>{complaint.last_alert_at ? formatDateTime(complaint.last_alert_at) : "—"}</td>
                            <td>
                              <StatusChip status={complaint.status} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}
              </section>
            );
          })}
        </div>
      ) : null}
    </>
  );
}
