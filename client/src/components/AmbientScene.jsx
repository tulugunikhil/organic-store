import { Suspense, lazy, useEffect, useState } from "react";
import { useReducedMotion } from "framer-motion";
import ErrorBoundary from "./ErrorBoundary";

const SceneCanvas = lazy(() => import("./SceneCanvas"));

function isLowPowerDevice() {
  return Boolean(
    navigator.connection?.saveData ||
      (navigator.deviceMemory && navigator.deviceMemory <= 4) ||
      window.matchMedia("(max-width: 640px)").matches,
  );
}

export default function AmbientScene({ variant = "produce", className = "", progress = 0 }) {
  const reduceMotion = useReducedMotion();
  const [visible, setVisible] = useState(false);
  const [lowPower, setLowPower] = useState(false);

  useEffect(() => {
    setLowPower(isLowPowerDevice());
    const element = document.querySelector(`[data-scene="${variant}"]`);
    if (!element || !("IntersectionObserver" in window)) {
      setVisible(true);
      return undefined;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "160px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [variant]);

  const allowCanvas = visible && !reduceMotion && !lowPower;

  return (
    <div
      className={`ambient-scene ${className}`}
      data-scene={variant}
      style={{
        "--scene-progress": progress / 100,
        "--scene-opacity": 0.55 + (progress / 100) * 0.35,
      }}
      aria-hidden="true"
    >
      <div className={`ambient-scene-fallback ambient-scene-fallback-${variant}`}>
        <span />
        <span />
        <span />
      </div>
      {allowCanvas && (
        <ErrorBoundary>
          <Suspense fallback={null}>
            <SceneCanvas variant={variant} progress={progress} />
          </Suspense>
        </ErrorBoundary>
      )}
    </div>
  );
}
