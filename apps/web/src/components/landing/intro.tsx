import { Logo } from "@/components/logo";
import { introStyles } from "./intro-styles";

const introScript = `
(() => {
  if (location.pathname !== "/" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const key = "hookflow:landing-intro:v5";
  try {
    if (sessionStorage.getItem(key)) return;
  } catch {
    return;
  }

  const root = document.documentElement;
  root.setAttribute("data-hookflow-splash", "loading");

  const maxWait = setTimeout(dismiss, 4200);
  function dismiss() {
    if (root.getAttribute("data-hookflow-splash") !== "loading") return;
    clearTimeout(maxWait);
    root.setAttribute("data-hookflow-splash", "leaving");
    setTimeout(() => {
      root.removeAttribute("data-hookflow-splash");
      try { sessionStorage.setItem(key, "seen"); } catch {}
    }, 460);
  }

  function waitForPage() {
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const firstPaint = performance.now();
      const onLoad = () => setTimeout(dismiss, Math.max(0, 1250 - (performance.now() - firstPaint)));
      if (document.readyState === "complete") onLoad();
      else addEventListener("load", onLoad, { once: true });
    }));
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", waitForPage, { once: true });
  } else {
    waitForPage();
  }
})();
`;

export function LandingIntroScript() {
  // Deliver the gate and its styles together before the page can paint.
  return (
    <>
      <style>{introStyles}</style>
      <script dangerouslySetInnerHTML={{ __html: introScript }} />
    </>
  );
}

export function LandingIntro() {
  return (
    <div data-landing-intro>
      <div aria-hidden className="landing-intro-glow" />
      <div className="landing-intro-brand">
        <div aria-hidden className="landing-intro-emblem">
          <div className="landing-intro-outer-ring" />
          <div className="landing-intro-inner-ring" />
          <div data-intro-orbit />
          <Logo showName={false} className="landing-intro-logo" />
        </div>
        <p className="landing-intro-wordmark">HookFlow</p>
        <p role="status" className="sr-only">Loading HookFlow…</p>
      </div>
    </div>
  );
}
