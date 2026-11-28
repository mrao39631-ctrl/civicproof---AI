import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";

const CaptureContext = createContext(null);

/**
 * Holds the photo, geo-tag and analysis outcome while the citizen moves
 * Camera → Analysing → Fallback → Result. In memory only: refreshing the page
 * returns to Home, so nothing sensitive is written to storage.
 */
export function CaptureProvider({ children }) {
  const [capture, setCapture] = useState(null);
  const [outcome, setOutcome] = useState(null);
  const previewRef = useRef(null);

  const startCapture = useCallback((next) => {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    previewRef.current = next.previewUrl;
    setCapture(next);
    setOutcome(null);
  }, []);

  const reset = useCallback(() => {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    previewRef.current = null;
    setCapture(null);
    setOutcome(null);
  }, []);

  const value = useMemo(
    () => ({ capture, outcome, startCapture, setOutcome, reset }),
    [capture, outcome, startCapture, reset],
  );

  return <CaptureContext.Provider value={value}>{children}</CaptureContext.Provider>;
}

export function useCapture() {
  const context = useContext(CaptureContext);
  if (!context) throw new Error("useCapture must be used inside CaptureProvider");
  return context;
}
