import { useEffect, useRef, useState } from 'react';

function canRun3D() {
  if (navigator.connection?.saveData) return false;
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return Boolean(gl);
  } catch {
    return false;
  }
}

/** Loads the 3D ball once the page is idle. Without WebGL the hero simply has no ball. */
export default function useCricketBall({ hostRef, getLayout, reducedMotion }) {
  const ball = useRef(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const start = async () => {
      if (cancelled || !canRun3D()) return;
      try {
        // The maker's stamp is drawn with the title font.
        const [{ mountCricketBall }] = await Promise.all([
          import('../three/cricketBall.js'),
          document.fonts?.load('700 74px "Bebas Neue"').catch(() => {}),
        ]);
        if (cancelled || !hostRef.current) return;
        ball.current = mountCricketBall(hostRef.current, { getLayout, reducedMotion });
        setReady(true);
      } catch (err) {
        console.warn('3D ball unavailable:', err?.message);
      }
    };
    const idle = window.requestIdleCallback
      ? window.requestIdleCallback(start, { timeout: 1200 })
      : window.setTimeout(start, 300);
    return () => {
      cancelled = true;
      if (window.cancelIdleCallback) window.cancelIdleCallback(idle);
      else window.clearTimeout(idle);
      ball.current?.destroy();
      ball.current = null;
      setReady(false);
    };
  }, [hostRef, getLayout, reducedMotion]);

  return { ball, ready };
}
