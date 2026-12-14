export function PixelBatLoader() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-col items-center justify-center rounded-xl border border-teal-200 bg-white px-6 py-10 text-center shadow-xs dark:border-teal-800/70 dark:bg-slate-900"
    >
      <div className="relative flex h-24 w-36 items-center justify-center">
        {/* Subtle pixel stars */}
        <span className="absolute top-2 left-4 h-1.5 w-1.5 bg-teal-400/70 dark:bg-teal-400" />
        <span className="absolute top-4 right-5 h-1.5 w-1.5 bg-amber-400/80" />
        <span className="absolute bottom-3 left-8 h-1 w-1 bg-slate-400/60 dark:bg-slate-500" />

        <svg
          viewBox="0 0 24 16"
          className="h-20 w-28 animate-bat-bob"
          shapeRendering="crispEdges"
          aria-hidden="true"
        >
          {/* Bat body & ears (shared) */}
          <g className="fill-slate-800 dark:fill-slate-100">
            {/* Ears */}
            <rect x="9" y="3" width="1" height="2" />
            <rect x="14" y="3" width="1" height="2" />
            {/* Head */}
            <rect x="9" y="5" width="6" height="3" />
            {/* Torso */}
            <rect x="10" y="8" width="4" height="3" />
            {/* Feet */}
            <rect x="10" y="11" width="1" height="1" />
            <rect x="13" y="11" width="1" height="1" />
          </g>

          {/* Glowing eyes */}
          <g className="fill-teal-400 dark:fill-teal-400">
            <rect x="10" y="6" width="1" height="1" />
            <rect x="13" y="6" width="1" height="1" />
          </g>

          {/* Frame 1: Wings Up */}
          <g className="animate-bat-wing-up fill-slate-700 dark:fill-slate-300">
            {/* Left wing up */}
            <rect x="2" y="2" width="3" height="1" />
            <rect x="1" y="3" width="5" height="2" />
            <rect x="2" y="5" width="6" height="2" />
            <rect x="4" y="7" width="5" height="2" />
            <rect x="6" y="9" width="4" height="1" />
            {/* Right wing up */}
            <rect x="19" y="2" width="3" height="1" />
            <rect x="18" y="3" width="5" height="2" />
            <rect x="16" y="5" width="6" height="2" />
            <rect x="15" y="7" width="5" height="2" />
            <rect x="14" y="9" width="4" height="1" />
          </g>

          {/* Frame 2: Wings Down */}
          <g className="animate-bat-wing-down fill-slate-700 dark:fill-slate-300">
            {/* Left wing down */}
            <rect x="5" y="7" width="4" height="1" />
            <rect x="3" y="8" width="6" height="2" />
            <rect x="2" y="10" width="6" height="2" />
            <rect x="1" y="12" width="4" height="2" />
            <rect x="6" y="12" width="2" height="1" />
            {/* Right wing down */}
            <rect x="15" y="7" width="4" height="1" />
            <rect x="15" y="8" width="6" height="2" />
            <rect x="16" y="10" width="6" height="2" />
            <rect x="19" y="12" width="4" height="2" />
            <rect x="16" y="12" width="2" height="1" />
          </g>
        </svg>
      </div>

      <p className="mt-2 text-sm font-semibold text-slate-800 dark:text-slate-100">
        Analyzing your project request...
      </p>
      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
        Extracting confirmed facts, vague phrases, missing scope, and prioritized questions.
      </p>
    </div>
  );
}
