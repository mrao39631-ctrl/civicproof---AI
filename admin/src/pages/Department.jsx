import { useCallback, useEffect, useState } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";

import { PriorityChip, StatusChip } from "../components/Chips";
import { EmptyState, ErrorState, LoadingState } from "../components/States";
import { useAdminAuth } from "../hooks/AdminAuthContext";
import { adminListComplaints } from "../services/api";
import { departmentName } from "../services/departments";
import { categoryLabel, confirmationLabel, daysLabel, formatRupees } from "../services/format";

const STATUS_OPTIONS = [
  { value: "all", label: "All statuses" },
  { value: "analysing", label: "Analysing" },
  { value: "pending", label: "Pending" },
  { value: "overdue", label: "Overdue" },
  { value: "completed", label: "Completed" },
];

const PRIORITY_OPTIONS = [
  { value: "all", label: "All priorities" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
];

const METRICS = [
  { key: "received", label: "Received" },
  { key: "pending", label: "Pending" },
  { key: "overdue", label: "Overdue" },
  { key: "completed_today", label: "Completed today" },
  { key: "penalty_amount", label: "Penalty accrued", currency: true },
];

export default function Department() {
  const { slug } = useParams();
  const { accessToken } = useAdminAuth();
  const navigate = useNavigate();

  const [status, setStatus] = useState("all");
  const [priority, setPriority] = useState("all");
  const [sort, setSort] = useState("days_desc");
  const [state, setState] = useState({ status: "loading", data: null, error: null });

  const load = useCallback(async () => {
    if (!accessToken || !slug) return;
    setState((current) => ({ ...current, status: "loading", error: null }));
    try {
      const data = await adminListComplaints(accessToken, { department: slug, status, priority, sort });
      setState({ status: "ready", data, error: null });
    } catch (error) {
      setState({ status: "error", data: null, error: error.message });
    }
  }, [accessToken, slug, status, priority, sort]);

  useEffect(() => {
    load();
  }, [load]);

  const department = state.data?.summary?.departments?.find((item) => item.slug === slug);
  const complaints = state.data?.complaints ?? [];
  const heading = department?.name || departmentName(slug) || "Department";
  const filtersActive = status !== "all" || priority !== "all";

  const clearFilters = () => {
    setStatus("all");
    setPriority("all");
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">{heading}</h1>
          <p className="page-meta">
            {complaints.length} complaint{complaints.length === 1 ? "" : "s"} shown
          </p>
        </div>
      </div>

      {department ? (
        <div className="dept-inline">
          {METRICS.map(({ key, label, currency }) => (
            <div className="dept-metric" key={key}>
              <span className="dept-metric__label">{label}</span>
              <span className={`dept-metric__value${currency && department[key] > 0 ? " penalty-text" : ""}`}>
                {currency ? formatRupees(department[key] ?? 0) : department[key]}
              </span>
            </div>
          ))}
        </div>
      ) : null}

      <div className="filters">
        <div className="field filters__field">
          <label className="field__label" htmlFor="status-filter">
            Status
          </label>
          <select
            id="status-filter"
            className="select"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          >
            {STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        <div className="field filters__field">
          <label className="field__label" htmlFor="priority-filter">
            Priority
          </label>
          <select
            id="priority-filter"
            className="select"
            value={priority}
            onChange={(event) => setPriority(event.target.value)}
          >
            {PRIORITY_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {state.status === "loading" ? <LoadingState lines={5} label="Loading complaints" /> : null}

      {state.status === "error" ? <ErrorState message={state.error} onRetry={load} /> : null}

      {state.status === "ready" && complaints.length === 0 ? (
        <EmptyState
          title="No complaints match these filters."
          text={filtersActive ? "Clear the filters to see every complaint in this department." : undefined}
          action={
            filtersActive ? (
              <button type="button" className="btn btn--secondary" onClick={clearFilters}>
                Clear filters
              </button>
            ) : null
          }
        />
      ) : null}

      {state.status === "ready" && complaints.length > 0 ? (
        <div className="table-card">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Token</th>
                <th scope="col">Photo</th>
                <th scope="col">Category</th>
                <th scope="col">Report</th>
                <th scope="col">Priority</th>
                <th scope="col" className="num" aria-sort={sort === "days_desc" ? "descending" : "ascending"}>
                  <button
                    type="button"
                    className="sort-button"
                    onClick={() => setSort((value) => (value === "days_desc" ? "days_asc" : "days_desc"))}
                  >
                    Days pending
                    {sort === "days_desc" ? (
                      <ArrowDown size={14} aria-hidden="true" />
                    ) : (
                      <ArrowUp size={14} aria-hidden="true" />
                    )}
                  </button>
                </th>
                <th scope="col" className="num">Penalty</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {complaints.map((complaint) => (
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
                  <td>
                    {complaint.photo_url ? (
                      <img className="thumb" src={complaint.photo_url} alt="Complaint photo" />
                    ) : (
                      <span className="thumb thumb--empty" aria-hidden="true" />
                    )}
                  </td>
                  <td>{categoryLabel(complaint.category)}</td>
                  <td className="report-cell" title={complaint.description || ""}>
                    {complaint.description || <span className="muted">—</span>}
                  </td>
                  <td>
                    <PriorityChip priority={complaint.priority} />
                  </td>
                  <td className="num">{daysLabel(complaint.days_pending)}</td>
                  <td className="num">
                    {complaint.penalty_amount > 0 ? (
                      <span className="penalty-cell">
                        <strong>{formatRupees(complaint.penalty_amount)}</strong>
                        <span className="muted">+{formatRupees(complaint.penalty_daily_rate)}/d</span>
                      </span>
                    ) : (
                      <span className="muted">₹0</span>
                    )}
                  </td>
                  <td>
                    <div className="status-stack">
                      <StatusChip status={complaint.status} />
                      {confirmationLabel(complaint.confirmation_status) ? (
                        <span className="muted">{confirmationLabel(complaint.confirmation_status)}</span>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </>
  );
}
