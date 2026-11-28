import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, CheckCircle2, ImagePlus, X } from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";

import { ErrorState, LoadingState } from "../components/States";
import { useAdminAuth } from "../hooks/AdminAuthContext";
import { adminCompleteComplaint, adminGetComplaint } from "../services/api";

export default function CompleteComplaint() {
  const { id } = useParams();
  const { accessToken } = useAdminAuth();
  const navigate = useNavigate();
  const fileRef = useRef(null);

  const [state, setState] = useState({ status: "loading", complaint: null, error: null });
  const [proof, setProof] = useState(null);
  const [preview, setPreview] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");
  const [done, setDone] = useState(false);

  const load = useCallback(async () => {
    if (!accessToken || !id) return;
    setState((current) => ({ ...current, status: "loading", error: null }));
    try {
      const complaint = await adminGetComplaint(accessToken, id);
      setState({ status: "ready", complaint, error: null });
    } catch (error) {
      setState({ status: "error", complaint: null, error: error.message });
    }
  }, [accessToken, id]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!proof) {
      setPreview("");
      return undefined;
    }
    const url = URL.createObjectURL(proof);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [proof]);

  const chooseFile = (event) => {
    const file = event.target.files?.[0] ?? null;
    setFormError("");
    if (file && !["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setProof(null);
      setFormError("Choose a JPEG, PNG or WebP image.");
      return;
    }
    setProof(file);
  };

  const removeFile = () => {
    setProof(null);
    if (fileRef.current) fileRef.current.value = "";
  };

  const submit = async (event) => {
    event.preventDefault();
    if (!proof || !note.trim() || busy) return;

    setBusy(true);
    setFormError("");
    try {
      await adminCompleteComplaint(accessToken, id, { proof, note: note.trim() });
      setDone(true);
    } catch (error) {
      setFormError(error.message);
    } finally {
      setBusy(false);
    }
  };

  const complaint = state.complaint;
  const canSubmit = Boolean(proof) && note.trim().length > 0 && !busy;

  return (
    <>
      <div className="page-head">
        <div>
          <button type="button" className="link-back" onClick={() => navigate(`/complaints/${id}`)}>
            <ArrowLeft size={16} aria-hidden="true" />
            Back to complaint
          </button>
          <h1 className="page-title">Complete complaint</h1>
          <p className="page-meta">{complaint?.reference || id}</p>
        </div>
      </div>

      {state.status === "loading" ? <LoadingState lines={4} label="Loading the complaint" /> : null}
      {state.status === "error" ? <ErrorState message={state.error} onRetry={load} /> : null}

      {done ? (
        <div className="card complete-card">
          <div className="success-panel">
            <span className="success-panel__mark" aria-hidden="true">
              <CheckCircle2 size={28} />
            </span>
            <p className="success-panel__title">
              Completion submitted. Sent to citizen for confirmation.
            </p>
            <button type="button" className="btn btn--secondary" onClick={() => navigate(`/complaints/${id}`)}>
              Return to complaint
            </button>
          </div>
        </div>
      ) : null}

      {!done && state.status === "ready" && complaint ? (
        <form className="card complete-card" onSubmit={submit}>
          {complaint.status === "completed" ? (
            <p className="notice notice--amber">This complaint is already completed.</p>
          ) : null}

          <div className="field">
            <span className="field__label">Completion proof</span>
            {proof ? (
              <div className="preview">
                {preview ? <img className="preview__image" src={preview} alt="Selected completion proof" /> : null}
                <div className="preview__meta">
                  <span className="muted">{proof.name}</span>
                  <button type="button" className="btn btn--danger" onClick={removeFile}>
                    <X size={16} aria-hidden="true" />
                    Remove
                  </button>
                </div>
              </div>
            ) : (
              <label className="dropzone" htmlFor="proof">
                <ImagePlus size={24} aria-hidden="true" />
                <span>Choose a photo of the completed work (JPEG, PNG or WebP)</span>
              </label>
            )}
            <input
              id="proof"
              ref={fileRef}
              className="sr-only"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={chooseFile}
            />
          </div>

          <div className="field">
            <label className="field__label" htmlFor="note">
              Completion note
            </label>
            <textarea
              id="note"
              className="textarea"
              rows={4}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="What was done to resolve this complaint?"
            />
          </div>

          <button type="submit" className="btn btn--primary" disabled={!canSubmit}>
            {busy ? <span className="btn__spinner" aria-hidden="true" /> : null}
            Submit completion
          </button>

          {!proof || !note.trim() ? (
            <p className="field__hint">Add a proof photo and a note to submit.</p>
          ) : null}

          {formError ? (
            <p className="field__error" role="alert">
              {formError}
            </p>
          ) : null}
        </form>
      ) : null}
    </>
  );
}
