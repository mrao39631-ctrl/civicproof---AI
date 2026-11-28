import { Mic, Square } from "lucide-react";

import { useSpeech } from "../hooks/useSpeech";

/** Speech-to-text fallback (PRD §6.3). Nothing leaves the browser here. */
export function MicInput({ onTranscript, disabled }) {
  const { supported, listening, error, start, stop } = useSpeech({ onTranscript });

  return (
    <div className="stack stack--tight">
      <button
        type="button"
        className={`mic-button ${listening ? "mic-button--listening" : ""}`}
        onClick={listening ? stop : start}
        disabled={!supported || disabled}
        aria-pressed={listening}
      >
        {listening ? <Square size={18} aria-hidden="true" /> : <Mic size={18} aria-hidden="true" />}
        {listening ? "Stop listening" : "Describe by voice"}
      </button>
      {!supported ? (
        <p className="field__hint">Voice input isn&apos;t available in this browser. Choose an option instead.</p>
      ) : null}
      {error ? <p className="field__error">{error}</p> : null}
    </div>
  );
}
