import { useEffect, useRef } from "react";
import { IS_NATIVE_RADIO, nativeRadio } from "../lib/nativeRadio";

const THRESHOLD = 80; // px of pull needed to trigger

export default function PullToRefresh() {
  const startY = useRef(null);
  const pulling = useRef(false);
  const indicator = useRef(null);
  const refreshing = useRef(false);
  const hideTimer = useRef(null);

  useEffect(() => {
    let mounted = true;
    const hideIndicator = () => {
      if (!indicator.current) return;
      indicator.current.style.opacity = 0;
      indicator.current.style.transform = "translate(-50%, 0)";
    };
    const showStatus = text => {
      if (!mounted || !indicator.current) return;
      indicator.current.textContent = text;
      indicator.current.style.opacity = 1;
      indicator.current.style.transform = "translate(-50%, 36px)";
    };
    const onTouchStart = (e) => {
      if (IS_NATIVE_RADIO && (!e.isTrusted || refreshing.current)) return;
      // Only activate when already at top of page
      if (window.scrollY === 0) {
        if (!e.touches[0]) return;
        if (IS_NATIVE_RADIO) {
          clearTimeout(hideTimer.current);
          if (indicator.current) indicator.current.textContent = "↓ Release to refresh";
        }
        startY.current = e.touches[0].clientY;
        pulling.current = true;
      }
    };

    const onTouchMove = (e) => {
      if (!pulling.current || startY.current === null || !e.touches[0]) return;
      const deltaY = e.touches[0].clientY - startY.current;
      if (deltaY <= 0) {
        pulling.current = false;
        if (IS_NATIVE_RADIO) hideIndicator();
        return;
      }
      // Show indicator proportionally
      if (indicator.current) {
        const progress = Math.min(deltaY / THRESHOLD, 1);
        indicator.current.style.opacity = progress;
        const offset = Math.min(deltaY * 0.4, 40);
        indicator.current.style.transform = IS_NATIVE_RADIO ? `translate(-50%, ${offset}px)` : `translateY(${offset}px)`;
      }
    };

    const onTouchEnd = (e) => {
      if (!pulling.current || startY.current === null) return;
      const deltaY = (e.changedTouches[0]?.clientY ?? startY.current) - startY.current;
      pulling.current = false;
      startY.current = null;
      if (indicator.current) {
        indicator.current.style.opacity = 0;
        indicator.current.style.transform = "translateY(0)";
      }
      if (deltaY >= THRESHOLD) {
        if (IS_NATIVE_RADIO) {
          if (!e.isTrusted) return;
          // Do not reload WKWebView or unmount the AVPlayer bridge. Only an
          // explicit pull may request recovery; visibility refresh remains passive.
          refreshing.current = true;
          showStatus("Refreshing…");
          nativeRadio.recover().then(() => {
            if (!mounted) return;
            const state = nativeRadio.getSnapshot();
            showStatus(state.error ? "Still unavailable — tap Play to retry" :
              state.buffering ? "Reconnecting…" : "Station refresh requested");
          }).catch(() => {
            showStatus("Refresh failed — try again");
          }).finally(() => {
            if (!mounted) return;
            refreshing.current = false;
            hideTimer.current = setTimeout(hideIndicator, 1800);
          });
        } else {
          window.location.reload();
        }
      }
    };

    const onTouchCancel = () => {
      pulling.current = false;
      startY.current = null;
      if (IS_NATIVE_RADIO && !refreshing.current) hideIndicator();
    };
    document.addEventListener("touchstart", onTouchStart, { passive: true });
    document.addEventListener("touchmove", onTouchMove, { passive: true });
    document.addEventListener("touchend", onTouchEnd, { passive: true });
    if (IS_NATIVE_RADIO) document.addEventListener("touchcancel", onTouchCancel, { passive: true });

    return () => {
      mounted = false;
      refreshing.current = false;
      clearTimeout(hideTimer.current);
      if (IS_NATIVE_RADIO) document.removeEventListener("touchcancel", onTouchCancel);
      document.removeEventListener("touchstart", onTouchStart);
      document.removeEventListener("touchmove", onTouchMove);
      document.removeEventListener("touchend", onTouchEnd);
    };
  }, []);

  return (
    <div
      ref={indicator}
      role={IS_NATIVE_RADIO ? "status" : undefined}
      aria-live={IS_NATIVE_RADIO ? "polite" : undefined}
      style={{
        position: "fixed",
        top: "calc(8px + env(safe-area-inset-top, 0px))",
        left: "50%",
        transform: "translateX(-50%)",
        opacity: 0,
        transition: "opacity 0.15s, transform 0.15s",
        zIndex: 9999,
        background: "rgba(39,95,219,0.85)",
        color: "#fff",
        borderRadius: 100,
        padding: "6px 18px",
        fontSize: 13,
        fontWeight: 700,
        pointerEvents: "none",
        backdropFilter: "blur(6px)",
        letterSpacing: "0.05em",
      }}
    >
      ↓ Release to refresh
    </div>
  );
}
