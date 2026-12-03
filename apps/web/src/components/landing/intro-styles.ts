export const introStyles = `
[data-landing-intro] {
  position: fixed;
  inset: 0;
  z-index: 100;
  display: none;
  place-items: center;
  overflow: hidden;
  padding: 1.5rem;
  color: var(--foreground);
  background: var(--background);
}

.landing-intro-glow {
  position: absolute;
  width: 20rem;
  aspect-ratio: 1;
  background: radial-gradient(ellipse at center, color-mix(in oklab, var(--primary) 9%, transparent), transparent 69%);
}

.landing-intro-brand {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
}

.landing-intro-emblem {
  position: relative;
  display: grid;
  width: 7.5rem;
  height: 7.5rem;
  place-items: center;
}

.landing-intro-outer-ring,
.landing-intro-inner-ring,
[data-intro-orbit] {
  position: absolute;
  inset: 0;
  border: 1px solid transparent;
  border-radius: 50%;
}

.landing-intro-outer-ring {
  border-color: color-mix(in oklab, var(--primary) 15%, transparent);
}

.landing-intro-inner-ring {
  inset: 0.625rem;
  border-color: color-mix(in oklab, var(--primary) 10%, transparent);
}

[data-intro-orbit] {
  border-top-color: color-mix(in oklab, var(--primary) 60%, transparent);
}

[data-intro-orbit]::after {
  position: absolute;
  top: -2px;
  left: 50%;
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: var(--link);
  content: "";
  translate: -50% 0;
}

.landing-intro-logo > span:first-child {
  width: 3.5rem;
  height: 3.5rem;
  border-radius: var(--radius-xl);
  color: var(--link);
  background: color-mix(in oklab, var(--primary) 10%, transparent);
  box-shadow: inset 0 0 0 1px color-mix(in oklab, var(--primary) 20%, transparent);
}

.landing-intro-logo svg {
  width: 1.75rem;
  height: 1.75rem;
}

.landing-intro-wordmark {
  margin-top: 1.25rem;
  font-size: 1.5rem;
  font-weight: 600;
  letter-spacing: -0.045em;
}

@media (prefers-reduced-motion: no-preference) {
  html[data-hookflow-splash] [data-landing-intro] {
    display: grid;
  }

  html[data-hookflow-splash="loading"] body:has(> [data-landing-intro]) > :not([data-landing-intro]) {
    visibility: hidden;
  }

  html[data-hookflow-splash="loading"]:has([data-landing-intro]) {
    overflow: hidden;
  }

  html[data-hookflow-splash] [data-intro-orbit] {
    animation: landing-intro-turn 2400ms linear infinite;
  }

  html[data-hookflow-splash="leaving"] [data-landing-intro] {
    pointer-events: none;
    animation: landing-intro-exit 440ms ease-out both;
  }

  html[data-hookflow-splash="leaving"] [data-intro-orbit] {
    animation-play-state: paused;
  }
}

@keyframes landing-intro-exit {
  from { opacity: 1; }
  to { opacity: 0; visibility: hidden; }
}

@keyframes landing-intro-turn {
  from { transform: rotate(-45deg); }
  to { transform: rotate(315deg); }
}
`;
