import { useCallback, useEffect, useState } from "react";
import { Bus, CheckCircle2, ChevronLeft, Droplets, Flame, Gift, Zap } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { CitizenFooter } from "../components/CitizenFooter";
import { EmptyState, ErrorState, LoadingState } from "../components/States";
import { useAuth } from "../hooks/AuthContext";
import { getRewards, redeemReward } from "../services/api";
import { formatDateTime } from "../services/format";

const BILL_TYPES = [
  { id: "electricity", label: "Electricity (Bijli)", icon: Zap, placeholder: "e.g. ELEC-883420" },
  { id: "water", label: "Water (Paani)", icon: Droplets, placeholder: "e.g. WAT-129044" },
  { id: "bus", label: "Bus / Metro Pass", icon: Bus, placeholder: "e.g. BUS-440219" },
  { id: "gas", label: "Gas / Municipal", icon: Flame, placeholder: "e.g. GAS-662011" },
];

export default function Rewards() {
  const { accessToken } = useAuth();
  const navigate = useNavigate();

  const [state, setState] = useState({ status: "loading", wallet: null, error: null });
  const [category, setCategory] = useState("electricity");
  const [billNumber, setBillNumber] = useState("");
  const [billAmount, setBillAmount] = useState("");
  const [redeemAmount, setRedeemAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");
  const [receipt, setReceipt] = useState(null);

  const load = useCallback(async () => {
    if (!accessToken) return;
    setState((current) => ({ ...current, status: "loading", error: null }));
    try {
      const wallet = await getRewards(accessToken);
      setState({ status: "ready", wallet, error: null });
      if (wallet.available_balance > 0) {
        setRedeemAmount((prev) => prev || String(Math.min(50, wallet.available_balance)));
      }
    } catch (error) {
      setState({ status: "error", wallet: null, error: error.message });
    }
  }, [accessToken]);

  useEffect(() => {
    load();
  }, [load]);

  const wallet = state.wallet;
  const available = wallet?.available_balance ?? 0;
  const parsedBill = Math.max(0, Number.parseInt(billAmount, 10) || 0);
  const maxRedeem = parsedBill > 0 ? Math.min(available, parsedBill) : available;
  const parsedRedeem = Math.max(0, Number.parseInt(redeemAmount, 10) || 0);
  const effectiveDiscount = Math.min(parsedRedeem, maxRedeem);
  const finalPayable = Math.max(0, parsedBill - effectiveDiscount);
  const activeType = BILL_TYPES.find((item) => item.id === category) || BILL_TYPES[0];

  const submitRedeem = async (event) => {
    event.preventDefault();
    if (busy || available <= 0) return;
    if (billNumber.trim().length < 3) {
      setFormError("Enter a valid bill or consumer number.");
      return;
    }
    if (parsedBill < 10) {
      setFormError("Bill amount must be at least ₹10.");
      return;
    }
    if (parsedRedeem < 1 || parsedRedeem > maxRedeem) {
      setFormError(`Enter a discount between ₹1 and ₹${maxRedeem}.`);
      return;
    }

    setBusy(true);
    setFormError("");
    setReceipt(null);
    try {
      const result = await redeemReward(accessToken, {
        category,
        bill_number: billNumber.trim(),
        bill_amount: parsedBill,
        redeem_amount: parsedRedeem,
      });
      setState({ status: "ready", wallet: result.wallet, error: null });
      setReceipt(result.redemption);
      setBillNumber("");
      setBillAmount("");
      setRedeemAmount(
        result.wallet.available_balance > 0
          ? String(Math.min(50, result.wallet.available_balance))
          : "",
      );
    } catch (error) {
      setFormError(error.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="shell shell--with-footer">
      <div className="page-header">
        <button type="button" className="page-header__back" onClick={() => navigate("/")}>
          <ChevronLeft size={20} aria-hidden="true" />
          Home
        </button>
      </div>

      <div className="stack stack--tight">
        <h1 className="page-title">Civic Rewards</h1>
        <p className="muted">Confirm resolved work to earn rewards and apply discounts on your bills.</p>
      </div>

      {state.status === "loading" ? <LoadingState lines={3} label="Loading rewards" /> : null}
      {state.status === "error" ? <ErrorState message={state.error} onRetry={load} /> : null}

      {wallet ? (
        <>
          <div className="wallet-card">
            <div>
              <p className="wallet-card__label">Available reward balance</p>
              <p className="wallet-card__amount">₹{wallet.available_balance}</p>
              <p className="wallet-card__meta">
                Earned ₹{wallet.total_earned} · Redeemed ₹{wallet.total_redeemed}
              </p>
            </div>
            <span className="wallet-card__icon" aria-hidden="true">
              <Gift size={22} />
            </span>
          </div>

          {receipt ? (
            <div className="submit-banner" role="status">
              <CheckCircle2 size={18} className="submit-banner__icon" aria-hidden="true" />
              <div className="submit-banner__body">
                <p className="submit-banner__title">
                  ₹{receipt.redeem_amount} off applied · Code {receipt.id}
                </p>
                <p className="muted">
                  {receipt.category_label} ({receipt.bill_number}): Payable ₹{receipt.final_payable} instead
                  of ₹{receipt.bill_amount}.
                </p>
              </div>
            </div>
          ) : null}

          <form className="card stack" onSubmit={submitRedeem}>
            <h2 className="card__title">Redeem on utility or travel bill</h2>

            <div className="bill-grid" role="radiogroup" aria-label="Bill type">
              {BILL_TYPES.map((item) => {
                const Icon = item.icon;
                const active = category === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`bill-cat${active ? " bill-cat--active" : ""}`}
                    onClick={() => setCategory(item.id)}
                  >
                    <Icon size={18} aria-hidden="true" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="field">
              <label className="field__label" htmlFor="bill-number">
                Consumer / Pass number
              </label>
              <input
                id="bill-number"
                className="input"
                type="text"
                placeholder={activeType.placeholder}
                value={billNumber}
                onChange={(event) => setBillNumber(event.target.value)}
                disabled={busy || available <= 0}
              />
            </div>

            <div className="meta-grid">
              <div className="field">
                <label className="field__label" htmlFor="bill-amount">
                  Bill amount (₹)
                </label>
                <input
                  id="bill-amount"
                  className="input"
                  type="number"
                  min={10}
                  max={100000}
                  placeholder="e.g. 850"
                  value={billAmount}
                  onChange={(event) => setBillAmount(event.target.value)}
                  disabled={busy || available <= 0}
                />
              </div>

              <div className="field">
                <label className="field__label" htmlFor="redeem-amount">
                  Reward off (₹)
                </label>
                <input
                  id="redeem-amount"
                  className="input"
                  type="number"
                  min={1}
                  max={Math.max(1, maxRedeem)}
                  placeholder={available > 0 ? `Max ₹${maxRedeem}` : "0"}
                  value={redeemAmount}
                  onChange={(event) => setRedeemAmount(event.target.value)}
                  disabled={busy || available <= 0}
                />
              </div>
            </div>

            {available > 0 ? (
              <div className="chip-row">
                {[25, 50, 100]
                  .filter((preset) => preset <= maxRedeem)
                  .map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      className={`pill-select${parsedRedeem === preset ? " pill-select--active" : ""}`}
                      onClick={() => setRedeemAmount(String(preset))}
                    >
                      ₹{preset} off
                    </button>
                  ))}
                {maxRedeem > 0 ? (
                  <button
                    type="button"
                    className={`pill-select${parsedRedeem === maxRedeem ? " pill-select--active" : ""}`}
                    onClick={() => setRedeemAmount(String(maxRedeem))}
                  >
                    Max (₹{maxRedeem})
                  </button>
                ) : null}
              </div>
            ) : null}

            {parsedBill > 0 ? (
              <div className="payable-row">
                <span className="muted">
                  Bill ₹{parsedBill} − Reward ₹{effectiveDiscount}
                </span>
                <strong>Payable: ₹{finalPayable}</strong>
              </div>
            ) : null}

            {formError ? (
              <p className="field__error" role="alert">
                {formError}
              </p>
            ) : null}

            <button
              type="submit"
              className="btn btn--primary btn--large btn--block"
              disabled={busy || available <= 0}
            >
              {busy ? <span className="btn__spinner" aria-hidden="true" /> : null}
              {available > 0 ? `Apply ₹${effectiveDiscount || 0} off` : "No reward balance yet"}
            </button>

            {available <= 0 ? (
              <p className="field__hint">
                When an admin marks your report complete, confirm it on Home to earn ₹50–₹100.
              </p>
            ) : null}
          </form>

          <section className="stack stack--tight" aria-label="Redemption history">
            <h2 className="card__title">Recent bill discounts</h2>
            {wallet.redemptions.length === 0 ? (
              <EmptyState
                title="No redemptions yet"
                text="Your applied electricity, water, or bus bill discounts will appear here."
                icon={<Gift size={20} />}
              />
            ) : (
              <div className="complaint-list">
                {wallet.redemptions.map((item) => (
                  <div className="card stack stack--tight" key={item.id}>
                    <div className="card__row">
                      <span className="card__title">{item.category_label}</span>
                      <span className="chip chip--completed">-₹{item.redeem_amount} OFF</span>
                    </div>
                    <p className="muted">
                      {item.id} · Bill #{item.bill_number} · Payable ₹{item.final_payable} (of ₹{item.bill_amount})
                    </p>
                    <p className="muted">{formatDateTime(item.redeemed_at)}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      ) : null}

      <CitizenFooter />
    </div>
  );
}
