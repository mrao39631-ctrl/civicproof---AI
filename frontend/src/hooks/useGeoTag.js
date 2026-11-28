import { useCallback, useEffect, useRef, useState } from "react";

const INITIAL = {
  status: "locating",
  latitude: null,
  longitude: null,
  altitude: null,
  fixedAt: null,
  error: null,
};

// A GPS fix is preferred, but a device without a GPS radio usually cannot
// answer a high-accuracy request at all (it ends in TIMEOUT). The second
// attempt drops accuracy and accepts a recent cached/Wi-Fi fix instead.
const HIGH_ACCURACY = { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 };
const FALLBACK = { enableHighAccuracy: false, timeout: 20000, maximumAge: 60000 };

const BLOCKED_MESSAGE =
  "Location is blocked for this site. Allow it in your browser's site settings.";

function messageFor(error) {
  if (error?.code === error?.PERMISSION_DENIED) {
    return BLOCKED_MESSAGE;
  }
  if (error?.code === error?.POSITION_UNAVAILABLE) {
    return "Your location is not available right now.";
  }
  if (error?.code === error?.TIMEOUT) {
    return "Location took too long. Try again near a window or outdoors.";
  }
  return "Your location could not be found.";
}

/**
 * Geo-tag captured with the photo (PRD §6.2): latitude, longitude, altitude.
 * The capture time is recorded by the caller at shutter time.
 *
 * `request()` retries automatically: a high-accuracy fix first, then a
 * low-accuracy one, so a device without GPS still supplies coordinates.
 * The browser's permission state is tracked as well, because once a site is
 * blocked a plain retry can never re-prompt — the pill would stay dead. When
 * the user allows location in site settings, the fix is taken immediately.
 */
export function useGeoTag() {
  const [geo, setGeo] = useState(INITIAL);
  const attemptRef = useRef(0);
  const aliveRef = useRef(true);
  const permissionRef = useRef(null);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  const request = useCallback(() => {
    const attempt = attemptRef.current + 1;
    attemptRef.current = attempt;
    const active = () => aliveRef.current && attemptRef.current === attempt;

    if (!navigator.geolocation) {
      setGeo({ ...INITIAL, status: "unavailable", error: "This browser cannot share your location." });
      return;
    }
    if (window.isSecureContext === false) {
      setGeo({
        ...INITIAL,
        status: "unavailable",
        error: "Location needs HTTPS (or localhost). Open this page over a secure address.",
      });
      return;
    }

    setGeo((current) => ({ ...current, status: "locating", error: null }));

    const succeed = (position) => {
      if (!active()) return;
      setGeo({
        status: "ready",
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        altitude: typeof position.coords.altitude === "number" ? position.coords.altitude : null,
        fixedAt: new Date().toISOString(),
        error: null,
      });
    };

    const fail = (error) => {
      if (!active()) return;
      if (error?.code === error?.PERMISSION_DENIED) {
        setGeo({ ...INITIAL, status: "blocked", error: BLOCKED_MESSAGE });
        return;
      }
      const retryable = error?.code === error?.TIMEOUT || error?.code === error?.POSITION_UNAVAILABLE;
      if (!retryable) {
        setGeo({ ...INITIAL, status: "unavailable", error: messageFor(error) });
        return;
      }
      // Stay in "locating": the low-accuracy pass is still running.
      navigator.geolocation.getCurrentPosition(
        succeed,
        (finalError) => {
          if (!active()) return;
          if (finalError?.code === finalError?.PERMISSION_DENIED) {
            setGeo({ ...INITIAL, status: "blocked", error: BLOCKED_MESSAGE });
            return;
          }
          setGeo({ ...INITIAL, status: "unavailable", error: messageFor(finalError) });
        },
        FALLBACK,
      );
    };

    navigator.geolocation.getCurrentPosition(succeed, fail, HIGH_ACCURACY);
  }, []);

  // Follow the permission state: surface a blocked site immediately and pick
  // up a fix as soon as the user allows location, without a page reload.
  useEffect(() => {
    if (!navigator.permissions?.query) return undefined;
    let cancelled = false;

    navigator.permissions
      .query({ name: "geolocation" })
      .then((permission) => {
        if (cancelled) return;
        permissionRef.current = permission;
        permission.onchange = () => {
          if (!aliveRef.current) return;
          if (permission.state === "denied") {
            setGeo({ ...INITIAL, status: "blocked", error: BLOCKED_MESSAGE });
          } else {
            request();
          }
        };
        // Some browsers answer a blocked site with a generic network error
        // instead of PERMISSION_DENIED, so the state is taken from here too.
        if (permission.state === "denied") {
          setGeo({ ...INITIAL, status: "blocked", error: BLOCKED_MESSAGE });
        }
      })
      .catch(() => {
        // Older browsers expose no permission query; the position callback
        // still reports a denial, so nothing is lost.
      });

    return () => {
      cancelled = true;
      if (permissionRef.current) permissionRef.current.onchange = null;
    };
  }, [request]);

  useEffect(() => {
    request();
  }, [request]);

  return { geo, request };
}
