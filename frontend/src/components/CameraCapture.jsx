import { useEffect, useRef, useState } from "react";
import { ChevronLeft, Image as ImageIcon, MapPin } from "lucide-react";

import { useCamera } from "../hooks/useCamera";
import { useGeoTag } from "../hooks/useGeoTag";
import { formatClock, formatGeo } from "../services/format";

/**
 * Camera screen (PRD §6.2): live preview, shutter, gallery pick, geo-tag pill
 * and the camera-permission-denied state.
 */
export function CameraCapture({ onCaptured, onBack }) {
  const { videoRef, status, start, capture, error: cameraError } = useCamera();
  const { geo, request } = useGeoTag();
  const galleryRef = useRef(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const locationReady = geo.status === "ready";
  const locationBlocked = geo.status === "blocked";
  const cameraBlocked = status === "denied" || status === "unavailable";

  // A recovered location makes the earlier "turn on location" notice stale.
  useEffect(() => {
    if (locationReady) setError(null);
  }, [locationReady]);

  const handoff = async (photo) => {
    if (!locationReady) {
      setError("Turn on location to report an issue — the location is attached to your photo.");
      return;
    }
    setBusy(true);
    setError(null);
    onCaptured({
      photo,
      previewUrl: URL.createObjectURL(photo),
      capturedAt: new Date().toISOString(),
      latitude: geo.latitude,
      longitude: geo.longitude,
      altitude: geo.altitude,
    });
  };

  const shoot = async () => {
    if (status !== "ready" || !locationReady || busy) return;
    try {
      await handoff(await capture());
    } catch (captureError) {
      setError(captureError.message);
      setBusy(false);
    }
  };

  const pickFromGallery = (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) handoff(file);
  };

  const geoPill = locationBlocked ? (
    <button type="button" className="camera__geo camera__geo--warn" onClick={request}>
      <MapPin size={14} aria-hidden="true" />
      {geo.error || "Location is blocked"} · Retry
    </button>
  ) : geo.status === "unavailable" ? (
      <button type="button" className="camera__geo camera__geo--warn" onClick={request}>
        <MapPin size={14} aria-hidden="true" />
        {geo.error || "Location unavailable"} · Retry
      </button>
    ) : (
      <span className="camera__geo">
        <MapPin size={14} aria-hidden="true" />
        {locationReady
          ? `${formatGeo(geo.latitude, geo.longitude)} · ${formatClock(geo.fixedAt)}`
          : "Locating…"}
      </span>
    );

  return (
    <div className="camera">
      <div className="camera__top">
        <button type="button" className="camera__back" onClick={onBack}>
          <ChevronLeft size={20} aria-hidden="true" />
          Back
        </button>
        <span className="camera__title">Take a photo</span>
      </div>

      <div className="camera__stage">
        <video ref={videoRef} className="camera__video" playsInline muted autoPlay aria-label="Camera preview" />

        {status === "starting" ? (
          <p className="camera__loading" aria-live="polite">
            Starting camera…
          </p>
        ) : null}

        {cameraBlocked ? (
          <div className="camera__denied">
            <h2>{status === "denied" ? "Camera permission is off" : "Camera unavailable"}</h2>
            <p>
              {status === "denied"
                ? "Allow camera access to take a photo of the issue, or pick a photo from your gallery."
                : "This browser or device can't open the camera here. You can pick a photo from your gallery instead."}
            </p>
            {cameraError ? <p className="field__hint">{cameraError}</p> : null}
            <div className="camera__denied-actions">
              <button type="button" className="btn btn--primary" onClick={start}>
                Allow camera
              </button>
              <button type="button" className="btn btn--secondary" onClick={() => galleryRef.current?.click()}>
                Use gallery instead
              </button>
            </div>
          </div>
        ) : null}

        {geoPill}
      </div>

      <div className="camera__bar">
        <button
          type="button"
          className="camera__side"
          onClick={() => galleryRef.current?.click()}
          aria-label="Choose a photo from your gallery"
          disabled={busy}
        >
          <ImageIcon size={20} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="shutter"
          onClick={shoot}
          aria-label="Take the photo"
          disabled={status !== "ready" || !locationReady || busy}
        />
        <span className="camera__side camera__side--ghost" aria-hidden="true" />
      </div>

      {error || cameraError ? (
        <p className="camera__error" role="alert">
          {error || cameraError}
        </p>
      ) : null}

      <input
        ref={galleryRef}
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={pickFromGallery}
        tabIndex={-1}
      />
    </div>
  );
}
