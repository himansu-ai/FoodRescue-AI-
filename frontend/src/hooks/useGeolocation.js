import { useEffect, useRef, useState } from "react";

/**
 * Option B: Continuous real-time browser GPS tracking hook.
 * Gracefully handles permission denial, unsupported browsers, and offline errors.
 */
export function useGeolocation({ enabled, onPosition }) {
  const [coords, setCoords] = useState(null);
  const [error, setError] = useState("");
  const [tracking, setTracking] = useState(false);
  const watchIdRef = useRef(null);
  const callbackRef = useRef(onPosition);
  callbackRef.current = onPosition;

  useEffect(() => {
    if (!enabled) {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      setTracking(false);
      return;
    }

    if (!navigator.geolocation) {
      setError("Geolocation is not supported by this browser.");
      return;
    }

    setError("");
    setTracking(true);

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const next = {
          latitude: Number(pos.coords.latitude.toFixed(6)),
          longitude: Number(pos.coords.longitude.toFixed(6)),
          accuracy_meters: pos.coords.accuracy ? Number(pos.coords.accuracy.toFixed(1)) : null,
          timestamp: Date.now(),
        };
        setCoords(next);
        setError("");
        callbackRef.current?.(next);
      },
      (err) => {
        setTracking(false);
        if (err.code === err.PERMISSION_DENIED) {
          setError("Location permission denied. Allow GPS in Chrome or use the demo location button.");
        } else {
          setError("Unable to read live GPS signal. Try again or use the demo pin.");
        }
      },
      {
        enableHighAccuracy: true,
        maximumAge: 5000,
        timeout: 10000,
      }
    );

    return () => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, [enabled]);

  return { coords, error, tracking };
}
