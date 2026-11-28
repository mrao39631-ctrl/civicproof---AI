import { AlertCircle, Inbox } from "lucide-react";

export function LoadingState({ lines = 3, label = "Loading" }) {
  return (
    <div className="stack" aria-busy="true" aria-label={label}>
      <div className="skeleton skeleton--block" />
      {Array.from({ length: lines }).map((_, index) => (
        <div className="skeleton skeleton--line" key={index} />
      ))}
    </div>
  );
}

export function ErrorState({ message, onRetry, retryLabel = "Try again" }) {
  return (
    <div className="state" role="alert">
      <span className="state__icon" aria-hidden="true">
        <AlertCircle size={20} />
      </span>
      <p className="state__title">Something went wrong</p>
      <p className="state__text">{message}</p>
      {onRetry ? (
        <button type="button" className="btn btn--secondary" onClick={onRetry}>
          {retryLabel}
        </button>
      ) : null}
    </div>
  );
}

export function EmptyState({ title, text, action, icon }) {
  return (
    <div className="state">
      <span className="state__icon" aria-hidden="true">
        {icon || <Inbox size={20} />}
      </span>
      <p className="state__title">{title}</p>
      {text ? <p className="state__text">{text}</p> : null}
      {action}
    </div>
  );
}
