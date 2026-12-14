export function PixelBatLoader() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-slate-950/60 backdrop-blur-md dark:bg-slate-950/75"
    >
      {/* Ambient pixel night sky speckles */}
      <div className="pointer-events-none absolute inset-0 opacity-60" aria-hidden="true">
        <span className="absolute top-[14%] left-[18%] h-1.5 w-1.5 bg-teal-300/70" />
        <span className="absolute top-[22%] right-[20%] h-1 w-1 bg-amber-200/80" />
        <span className="absolute top-[38%] left-[10%] h-1 w-1 bg-slate-300/60" />
        <span className="absolute bottom-[28%] right-[14%] h-1.5 w-1.5 bg-teal-300/60" />
        <span className="absolute bottom-[18%] left-[26%] h-1 w-1 bg-amber-200/70" />
      </div>

      {/* Full-page swooping realistic pixel bat */}
      <div className="animate-bat-swoop pointer-events-none select-none">
        <svg
          viewBox="0 0 48 28"
          className="h-44 w-72 drop-shadow-[0_12px_28px_rgba(0,0,0,0.55)] sm:h-56 sm:w-96"
          shapeRendering="crispEdges"
          aria-hidden="true"
        >
          {/* Shared realistic bat body: pointed ears, furred head, torso, hind feet */}
          <g fill="#1e1b24">
            {/* Left & Right pointed ears */}
            <rect x="21" y="6" width="1" height="3" />
            <rect x="22" y="7" width="1" height="2" />
            <rect x="26" y="6" width="1" height="3" />
            <rect x="25" y="7" width="1" height="2" />
            {/* Head */}
            <rect x="21" y="9" width="6" height="4" />
            {/* Snout / nose */}
            <rect x="23" y="12" width="2" height="2" fill="#2d2836" />
            {/* Furred chest & torso */}
            <rect x="21" y="13" width="6" height="5" />
            <rect x="22" y="18" width="4" height="2" />
            {/* Subtle chest highlight */}
            <rect x="23" y="14" width="2" height="3" fill="#352f40" />
            {/* Tail membrane & hind feet */}
            <rect x="22" y="20" width="1" height="2" />
            <rect x="25" y="20" width="1" height="2" />
            <rect x="21" y="22" width="1" height="1" fill="#524a63" />
            <rect x="26" y="22" width="1" height="1" fill="#524a63" />
          </g>

          {/* Inner ear + eyes */}
          <rect x="22" y="8" width="1" height="1" fill="#6b4c5e" />
          <rect x="25" y="8" width="1" height="1" fill="#6b4c5e" />
          <rect x="22" y="10" width="1" height="1" fill="#fbbf24" />
          <rect x="25" y="10" width="1" height="1" fill="#fbbf24" />

          {/* FRAME 1: Upstroke (wings arched high with scalloped membrane & finger ribs) */}
          <g className="animate-bat-frame-1">
            {/* Left wing */}
            <path
              fill="#18151d"
              d="M11 3h5v1h2v2h2v3h1v5h-3v-1h-3v1h-3v-1H9v1H7v-3H6V8h2V5h3V3z"
            />
            {/* Left wing bone leading edge + finger ribs */}
            <path fill="#3c3547" d="M11 4h5v1h2v2h2v2h1v1h-2V8h-2V6h-5V4z" />
            <rect x="10" y="6" width="1" height="6" fill="#2f2938" />
            <rect x="14" y="7" width="1" height="6" fill="#2f2938" />
            <rect x="18" y="9" width="1" height="5" fill="#2f2938" />
            {/* Thumb claw */}
            <rect x="16" y="4" width="1" height="1" fill="#a8a29e" />

            {/* Right wing */}
            <path
              fill="#18151d"
              d="M32 3h5v2h3v3h2v5h-1v3h-2v-1h-3v1h-3v-1h-3v1h-3V9h1V6h2V4h2V3z"
            />
            {/* Right wing bone leading edge + finger ribs */}
            <path fill="#3c3547" d="M32 4h5v2h-5v2h-2v2h-2V9h1V7h2V5h1V4z" />
            <rect x="37" y="6" width="1" height="6" fill="#2f2938" />
            <rect x="33" y="7" width="1" height="6" fill="#2f2938" />
            <rect x="29" y="9" width="1" height="5" fill="#2f2938" />
            {/* Thumb claw */}
            <rect x="31" y="4" width="1" height="1" fill="#a8a29e" />
          </g>

          {/* FRAME 2: Full Glide Wingspan (classic realistic bat silhouette) */}
          <g className="animate-bat-frame-2">
            {/* Left wing */}
            <path
              fill="#18151d"
              d="M4 9h6v1h5v1h4v1h2v5h-3v-1h-3v1h-4v-1H7v1H4v-2H2v-3h1v-2h1V9z"
            />
            <path fill="#3c3547" d="M4 10h6v1h5v1h4v1h2v1h-3v-1h-4v-1H9v-1H4v-1z" />
            <rect x="7" y="12" width="1" height="4" fill="#2f2938" />
            <rect x="11" y="12" width="1" height="4" fill="#2f2938" />
            <rect x="15" y="13" width="1" height="4" fill="#2f2938" />
            <rect x="15" y="10" width="1" height="1" fill="#a8a29e" />

            {/* Right wing */}
            <path
              fill="#18151d"
              d="M38 9h6v2h1v2h1v3h-2v2h-3v-1h-4v1h-4v-1h-3v1h-3v-5h2v-1h4v-1h5v-1z"
            />
            <path fill="#3c3547" d="M38 10h6v1h-5v1h-5v1h-4v1h-3v-1h2v-1h4v-1h5v-1z" />
            <rect x="40" y="12" width="1" height="4" fill="#2f2938" />
            <rect x="36" y="12" width="1" height="4" fill="#2f2938" />
            <rect x="32" y="13" width="1" height="4" fill="#2f2938" />
            <rect x="32" y="10" width="1" height="1" fill="#a8a29e" />
          </g>

          {/* FRAME 3: Downstroke (wings swept down for thrust) */}
          <g className="animate-bat-frame-3">
            {/* Left wing */}
            <path
              fill="#18151d"
              d="M16 13h5v4h-2v2h-2v3h-3v2h-3v2H8v-3H7v-3h2v-3h3v-2h4v-2z"
            />
            <path fill="#3c3547" d="M16 14h5v1h-4v2h-3v2h-3v2H9v-2h2v-2h3v-2h2v-1z" />
            <rect x="14" y="17" width="1" height="5" fill="#2f2938" />
            <rect x="11" y="19" width="1" height="5" fill="#2f2938" />
            <rect x="17" y="12" width="1" height="1" fill="#a8a29e" />

            {/* Right wing */}
            <path
              fill="#18151d"
              d="M27 13h5v2h4v2h3v3h2v3h-1v3h-3v-2h-3v-2h-3v-3h-2v-2h-2v-4z"
            />
            <path fill="#3c3547" d="M27 14h5v1h2v2h3v2h2v2h-2v-2h-3v-2h-3v-2h-4v-1z" />
            <rect x="33" y="17" width="1" height="5" fill="#2f2938" />
            <rect x="36" y="19" width="1" height="5" fill="#2f2938" />
            <rect x="30" y="12" width="1" height="1" fill="#a8a29e" />
          </g>
        </svg>
      </div>

      {/* Subtle status pill at bottom */}
      <div className="mt-10 rounded-full border border-slate-700/80 bg-slate-900/90 px-5 py-2.5 text-center shadow-lg">
        <p className="text-sm font-semibold text-white">Analyzing your project request...</p>
        <p className="mt-0.5 text-xs text-slate-300">
          Extracting confirmed facts, vague phrases & prioritized questions
        </p>
      </div>
    </div>
  );
}
