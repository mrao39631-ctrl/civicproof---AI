import { useEffect, useState } from "react";
import { ChevronLeft, MapPin, Send } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { CameraCapture } from "../components/CameraCapture";
import { useCapture } from "../hooks/CaptureContext";
import { formatGeo } from "../services/format";

export default function CameraPage() {
  const navigate = useNavigate();
  const { startCapture, reset } = useCapture();
  const [draft, setDraft] = useState(null);
  const [note, setNote] = useState("");

  useEffect(() => {
    return () => {
      if (draft?.previewUrl) URL.revokeObjectURL(draft.previewUrl);
    };
  }, [draft]);

  const handleCaptured = (capture) => {
    setDraft(capture);
    setNote("");
  };

  const retake = () => {
    setDraft(null);
    setNote("");
  };

  const submitReport = (event) => {
    event.preventDefault();
    if (!draft) return;
    const previewUrl = URL.createObjectURL(draft.photo);
    startCapture({
      ...draft,
      previewUrl,
      description: note.trim() || null,
    });
    navigate("/analysing");
  };

  if (draft) {
    return (
      <div className="shell">
        <div className="page-header">
          <button type="button" className="page-header__back" onClick={retake}>
            <ChevronLeft size={20} aria-hidden="true" />
            Retake photo
          </button>
          <span className="muted">Step 2 of 2</span>
        </div>

        <h1 className="page-title">Describe the issue</h1>

        <form className="stack" onSubmit={submitReport}>
          <div className="review-photo-wrap">
            <img className="detail-photo" src={draft.previewUrl} alt="Captured issue" />
            <span className="review-geo">
              <MapPin size={14} aria-hidden="true" />
              {formatGeo(draft.latitude, draft.longitude)}
            </span>
          </div>

          <div className="field">
            <label className="field__label" htmlFor="issue-note">
              Your problem / extra details (optional)
            </label>
            <textarea
              id="issue-note"
              className="textarea"
              rows={3}
              maxLength={500}
              placeholder="Write what happened, exact landmark, or anything the admin should know..."
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
            <span className="field__hint">{note.length}/500 · Sent to AI & Municipal Admin</span>
          </div>

          <button type="submit" className="btn btn--primary btn--large btn--block">
            <Send size={18} aria-hidden="true" />
            Submit report
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="shell shell--flush">
      <CameraCapture
        onCaptured={handleCaptured}
        onBack={() => {
          reset();
          navigate("/");
        }}
      />
    </div>
  );
}
