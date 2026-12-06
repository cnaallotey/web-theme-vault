"use client";

import { useEffect, useRef } from "react";
import type { Vista } from "./three/scenes";

/**
 * A three.js scene on a canvas. three.js is loaded only when the canvas comes
 * near the screen, and the scene fades in once its first frame is drawn. If
 * WebGL is unavailable the canvas stays empty and the page reads the same.
 */
export function WinterCanvas({ kind, anchorId, className = "" }: { kind: Vista; anchorId?: string; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current!;
    let stop: (() => void) | undefined;
    let cancelled = false;
    const start = () => {
      import("./three/scenes")
        .then(({ mount }) => {
          if (cancelled) return;
          const scene = mount(kind, canvas, anchorId ? document.getElementById(anchorId) : null);
          stop = scene.dispose;
          return scene.ready.then(() => {
            if (!cancelled) requestAnimationFrame(() => canvas.setAttribute("data-ready", ""));
          });
        })
        .catch(() => canvas.setAttribute("data-failed", ""));
    };
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e?.isIntersecting) return;
        io.disconnect();
        start();
      },
      { rootMargin: "600px 0px" },
    );
    io.observe(canvas);
    return () => {
      cancelled = true;
      io.disconnect();
      stop?.();
    };
  }, [kind, anchorId]);

  return <canvas ref={ref} className={`l-gl l-gl-${kind} ${className}`} aria-hidden />;
}
