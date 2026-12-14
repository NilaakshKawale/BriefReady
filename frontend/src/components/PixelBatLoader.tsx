export function PixelBatLoader() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black"
    >
      {/* Centered medium-sized realistic pixel bat (wings flap in place) */}
      <svg
        viewBox="0 0 48 28"
        className="h-32 w-52 select-none"
        shapeRendering="crispEdges"
        aria-hidden="true"
      >
        {/* Shared realistic bat body: pointed ears, furred head, torso, hind feet */}
        <g fill="#2e2938">
          <rect x="21" y="6" width="1" height="3" />
          <rect x="22" y="7" width="1" height="2" />
          <rect x="26" y="6" width="1" height="3" />
          <rect x="25" y="7" width="1" height="2" />
          <rect x="21" y="9" width="6" height="4" />
          <rect x="23" y="12" width="2" height="2" fill="#3f394d" />
          <rect x="21" y="13" width="6" height="5" />
          <rect x="22" y="18" width="4" height="2" />
          <rect x="23" y="14" width="2" height="3" fill="#474056" />
          <rect x="22" y="20" width="1" height="2" />
          <rect x="25" y="20" width="1" height="2" />
          <rect x="21" y="22" width="1" height="1" fill="#78716c" />
          <rect x="26" y="22" width="1" height="1" fill="#78716c" />
        </g>

        {/* Inner ear + glowing eyes */}
        <rect x="22" y="8" width="1" height="1" fill="#7c5368" />
        <rect x="25" y="8" width="1" height="1" fill="#7c5368" />
        <rect x="22" y="10" width="1" height="1" fill="#fbbf24" />
        <rect x="25" y="10" width="1" height="1" fill="#fbbf24" />

        {/* FRAME 1: Upstroke */}
        <g className="animate-bat-frame-1">
          <path
            fill="#262230"
            d="M11 3h5v1h2v2h2v3h1v5h-3v-1h-3v1h-3v-1H9v1H7v-3H6V8h2V5h3V3z"
          />
          <path fill="#524b63" d="M11 4h5v1h2v2h2v2h1v1h-2V8h-2V6h-5V4z" />
          <rect x="10" y="6" width="1" height="6" fill="#413b4f" />
          <rect x="14" y="7" width="1" height="6" fill="#413b4f" />
          <rect x="18" y="9" width="1" height="5" fill="#413b4f" />
          <rect x="16" y="4" width="1" height="1" fill="#d6d3d1" />

          <path
            fill="#262230"
            d="M32 3h5v2h3v3h2v5h-1v3h-2v-1h-3v1h-3v-1h-3v1h-3V9h1V6h2V4h2V3z"
          />
          <path fill="#524b63" d="M32 4h5v2h-5v2h-2v2h-2V9h1V7h2V5h1V4z" />
          <rect x="37" y="6" width="1" height="6" fill="#413b4f" />
          <rect x="33" y="7" width="1" height="6" fill="#413b4f" />
          <rect x="29" y="9" width="1" height="5" fill="#413b4f" />
          <rect x="31" y="4" width="1" height="1" fill="#d6d3d1" />
        </g>

        {/* FRAME 2: Full Glide Wingspan */}
        <g className="animate-bat-frame-2">
          <path
            fill="#262230"
            d="M4 9h6v1h5v1h4v1h2v5h-3v-1h-3v1h-4v-1H7v1H4v-2H2v-3h1v-2h1V9z"
          />
          <path fill="#524b63" d="M4 10h6v1h5v1h4v1h2v1h-3v-1h-4v-1H9v-1H4v-1z" />
          <rect x="7" y="12" width="1" height="4" fill="#413b4f" />
          <rect x="11" y="12" width="1" height="4" fill="#413b4f" />
          <rect x="15" y="13" width="1" height="4" fill="#413b4f" />
          <rect x="15" y="10" width="1" height="1" fill="#d6d3d1" />

          <path
            fill="#262230"
            d="M38 9h6v2h1v2h1v3h-2v2h-3v-1h-4v1h-4v-1h-3v1h-3v-5h2v-1h4v-1h5v-1z"
          />
          <path fill="#524b63" d="M38 10h6v1h-5v1h-5v1h-4v1h-3v-1h2v-1h4v-1h5v-1z" />
          <rect x="40" y="12" width="1" height="4" fill="#413b4f" />
          <rect x="36" y="12" width="1" height="4" fill="#413b4f" />
          <rect x="32" y="13" width="1" height="4" fill="#413b4f" />
          <rect x="32" y="10" width="1" height="1" fill="#d6d3d1" />
        </g>

        {/* FRAME 3: Downstroke */}
        <g className="animate-bat-frame-3">
          <path
            fill="#262230"
            d="M16 13h5v4h-2v2h-2v3h-3v2h-3v2H8v-3H7v-3h2v-3h3v-2h4v-2z"
          />
          <path fill="#524b63" d="M16 14h5v1h-4v2h-3v2h-3v2H9v-2h2v-2h3v-2h2v-1z" />
          <rect x="14" y="17" width="1" height="5" fill="#413b4f" />
          <rect x="11" y="19" width="1" height="5" fill="#413b4f" />
          <rect x="17" y="12" width="1" height="1" fill="#d6d3d1" />

          <path
            fill="#262230"
            d="M27 13h5v2h4v2h3v3h2v3h-1v3h-3v-2h-3v-2h-3v-3h-2v-2h-2v-4z"
          />
          <path fill="#524b63" d="M27 14h5v1h2v2h3v2h2v2h-2v-2h-3v-2h-3v-2h-4v-1z" />
          <rect x="33" y="17" width="1" height="5" fill="#413b4f" />
          <rect x="36" y="19" width="1" height="5" fill="#413b4f" />
          <rect x="30" y="12" width="1" height="1" fill="#d6d3d1" />
        </g>
      </svg>

      <p className="mt-4 text-sm font-medium tracking-wide text-slate-300">
        Analyzing your project request...
      </p>
    </div>
  );
}
