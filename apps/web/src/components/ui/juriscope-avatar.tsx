"use client";

import { useId } from "react";

export type JuriscopeAvatarSize = "sm" | "md" | "lg" | "xl";
export type JuriscopeAvatarShape = "circle" | "square" | "squircle";

export interface JuriscopeAvatarProps {
  blinking?: boolean;
  size?: JuriscopeAvatarSize;
  shape?: JuriscopeAvatarShape;
  className?: string;
}

const MONOCHROME_PRESET = {
  gradient:
    "radial-gradient(circle at 50% 45%, #111211 0%, #2b2d2b 42%, #5c5f5b 72%, #d2d4d0 100%)",
  boxShadow:
    "0 2px 6px -1px rgba(17, 18, 17, 0.28), 0 8px 18px -6px rgba(17, 18, 17, 0.16), inset 0 0 0 1px rgba(255, 255, 255, 0.14)",
  iris: "linear-gradient(135deg, #ffffff 0%, #e5e5e2 100%)",
  shine:
    "radial-gradient(ellipse at 30% 24%, rgba(255, 255, 255, 0.72) 0%, rgba(255, 255, 255, 0.1) 50%, transparent 70%)",
  depthShadow:
    "radial-gradient(circle at 62% 68%, rgba(0, 0, 0, 0.22) 0%, transparent 55%)",
} as const;

const SIZE_MAP: Record<
  JuriscopeAvatarSize,
  { orb: string; eye: string; eyeGap: string; eyeY: string }
> = {
  sm: { orb: "size-8", eye: "w-1 h-1.5", eyeGap: "gap-1.5", eyeY: "-translate-y-0.5" },
  md: { orb: "size-12", eye: "w-1.5 h-2.5", eyeGap: "gap-2.5", eyeY: "-translate-y-0.5" },
  lg: { orb: "size-16", eye: "w-2 h-3", eyeGap: "gap-3.5", eyeY: "-translate-y-1" },
  xl: { orb: "size-20", eye: "w-2.5 h-3.5", eyeGap: "gap-4", eyeY: "-translate-y-1" },
};

const SHAPE_RADIUS: Record<JuriscopeAvatarShape, string> = {
  circle: "rounded-full",
  square: "rounded-none",
  squircle: "rounded-[40%]",
};

function AvatarEye({
  blinking,
  delayMs = 0,
  sizeClass,
}: {
  blinking: boolean;
  delayMs?: number;
  sizeClass: string;
}) {
  return (
    <div
      className={[
        "rounded-full",
        sizeClass,
        blinking ? "juriscope-avatar-eye--blink" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      style={{
        background: MONOCHROME_PRESET.iris,
        ...(blinking && delayMs > 0 ? { animationDelay: `${delayMs}ms` } : {}),
      }}
    />
  );
}

/** Monochrome orb avatar for Asisten Juriscope with subtle texture, shine, and reduced-motion-safe blink. */
export function JuriscopeAvatar({
  blinking = true,
  size = "md",
  shape = "circle",
  className = "",
}: JuriscopeAvatarProps) {
  const uid = useId().replace(/\W/g, "");
  const noiseId = `juriscope-av-noise-${uid}`;
  const grainId = `juriscope-av-grain-${uid}`;
  const dims = SIZE_MAP[size] ?? SIZE_MAP.md;

  return (
    <div
      role="img"
      aria-label="Asisten Juriscope"
      className={[
        "juriscope-avatar relative flex shrink-0 select-none items-center justify-center overflow-hidden",
        dims.orb,
        SHAPE_RADIUS[shape],
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      style={{
        background: MONOCHROME_PRESET.gradient,
        boxShadow: MONOCHROME_PRESET.boxShadow,
      }}
    >
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-20 mix-blend-overlay"
      >
        <filter id={noiseId}>
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.72"
            numOctaves={4}
            stitchTiles="stitch"
          />
          <feColorMatrix type="saturate" values="0" />
        </filter>
        <rect width="100%" height="100%" filter={`url(#${noiseId})`} />
      </svg>

      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-20 mix-blend-overlay"
      >
        <filter id={grainId}>
          <feTurbulence
            type="fractalNoise"
            baseFrequency="3.2"
            numOctaves={1}
            stitchTiles="stitch"
          />
          <feColorMatrix type="saturate" values="0" />
        </filter>
        <rect width="100%" height="100%" filter={`url(#${grainId})`} />
      </svg>

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{ background: MONOCHROME_PRESET.shine }}
      />

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 blur-[2px]"
        style={{ background: MONOCHROME_PRESET.depthShadow }}
      />

      <div
        aria-hidden="true"
        className={["relative z-10 flex items-center", dims.eyeGap, dims.eyeY].join(" ")}
      >
        <AvatarEye blinking={blinking} delayMs={0} sizeClass={dims.eye} />
        <AvatarEye blinking={blinking} delayMs={60} sizeClass={dims.eye} />
      </div>
    </div>
  );
}

export default JuriscopeAvatar;
