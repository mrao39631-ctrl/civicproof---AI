import { useCallback, useEffect, useRef, useState } from "react";

// How long getUserMedia may stay pending before the screen admits failure
// instead of spinning on "Starting camera…" forever.
const START_TIMEOUT_MS = 12000;
const RETRY_DELAY_MS = 350;

// Serialize hardware camera access across StrictMode double-mounts and rapid
// retries so two getUserMedia() calls never contend for the Windows camera lock.
let hardwareQueue = Promise.resolve();

function serializeHardware(task) {
  const next = hardwareQueue.then(task, task);
  hardwareQueue = next.catch(() => {});
  return next;
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function openCameraStream() {
  try {
    return await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: "environment" } },
      audio: false,
    });
  } catch (failure) {
    const busy = failure?.name === "NotReadableError" || failure?.name === "TrackStartError";
    if (busy) {
      await wait(RETRY_DELAY_MS);
      return navigator.mediaDevices.getUserMedia({ video: true, audio: false });
    }
    if (failure?.name === "OverconstrainedError" || failure?.name === "ConstraintNotSatisfiedError") {
      return navigator.mediaDevices.getUserMedia({ video: true, audio: false });
    }
    throw failure;
  }
}

/**
 * In-app camera (PRD §6.2). States: idle → starting → ready, or denied /
 * unavailable when the browser refuses or has no camera at all.
 *
 * React StrictMode mounts this effect twice in development. Queuing through a
 * microtask + hardware queue ensures the superseded mount never opens the
 * device at all, preventing Windows/Edge NotReadableError hardware locks.
 */
export function useCamera({ active = true } = {}) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const attemptRef = useRef(0);
  const aliveRef = useRef(true);
  const [status, setStatus] = useState("idle");
  const [error, setError] = useState(null);

  const release = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  const start = useCallback(async () => {
    const attempt = attemptRef.current + 1;
    attemptRef.current = attempt;
    const current = () => aliveRef.current && attemptRef.current === attempt;

    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus("unavailable");
      setError("This browser cannot open a camera here. Pick a photo from your gallery instead.");
      return;
    }

    release();
    setStatus("starting");
    setError(null);

    await serializeHardware(async () => {
      // Yield a microtask so StrictMode's immediate unmount cancels attempt 1
      // before touching the camera hardware.
      await Promise.resolve();
      if (!current()) return;

      let expired = false;
      const timer = setTimeout(() => {
        expired = true;
        if (!current()) return;
        setStatus("unavailable");
        setError("The camera did not start. Close any other app using it, then try again.");
      }, START_TIMEOUT_MS);

      try {
        const stream = await openCameraStream();
        clearTimeout(timer);
        if (!current() || expired) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setStatus("ready");
      } catch (failure) {
        clearTimeout(timer);
        if (!current()) return;
        const denied = failure?.name === "NotAllowedError" || failure?.name === "SecurityError";
        const busy = failure?.name === "NotReadableError" || failure?.name === "TrackStartError";
        setStatus(denied ? "denied" : "unavailable");
        setError(
          denied
            ? "Camera access is blocked for this site. Allow Camera in your browser site settings, then retry."
            : busy
              ? "Another app or browser tab is using the camera. Close it, then click Allow camera."
              : failure?.message || "The camera could not be opened.",
        );
      }
    });
  }, [release]);

  const stop = useCallback(() => {
    attemptRef.current += 1;
    release();
  }, [release]);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!active) return undefined;
    start();
    return () => stop();
  }, [active, start, stop]);

  const capture = useCallback(
    () =>
      new Promise((resolve, reject) => {
        const video = videoRef.current;
        if (!video || !video.videoWidth) {
          reject(new Error("The camera is not ready yet."));
          return;
        }
        const canvas = document.createElement("canvas");
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        canvas.getContext("2d").drawImage(video, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(
          (blob) =>
            blob
              ? resolve(new File([blob], "photo.jpg", { type: "image/jpeg" }))
              : reject(new Error("The photo could not be captured. Try again.")),
          "image/jpeg",
          0.9,
        );
      }),
    [],
  );

  return { videoRef, status, error, start, stop, capture };
}
