import type { ReactElement } from "react";

const logoSources = {
  color:
    "/__l5e/assets-v1/d6c00a20-fbbc-49a0-a349-55d20d6fd40b/workana-logo-color.svg",
  white:
    "/__l5e/assets-v1/32aefeff-dba5-4b28-ba9b-531c8efa7afa/workana-logo-white.svg",
};

export function WorkanaLogo({
  inverse = false,
  className = "",
}: {
  inverse?: boolean;
  className?: string;
}): ReactElement {
  return (
    <img
      src={inverse ? logoSources.white : logoSources.color}
      alt="Workana"
      className={className}
    />
  );
}

export function WorkanaRing({ className = "" }: { className?: string }): ReactElement {
  return (
    <img
      src="/__l5e/assets-v1/e7bc284c-94e6-4b29-822d-82251c29b1e2/workana-ring.svg"
      alt=""
      aria-hidden="true"
      className={className}
    />
  );
}
