import { useId } from "react";

/**
 * The app's mark: a wallet with a sound wave in it, as on the app icon (scripts/make-icons.mjs,
 * same drawing). White, with the wave cut out so the tile it sits on shows through.
 */
export default function AppLogo({ size }: { size: number }) {
  const mask = useId();
  return (
    <svg width={size} height={size} viewBox="18 22 64 60" aria-hidden="true">
      <defs>
        <mask id={mask} maskUnits="userSpaceOnUse" x="18" y="22" width="64" height="60">
          <path d="M24 38l34-9v9" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="22" y="38" width="56" height="38" rx="9" fill="#fff" />
          <g stroke="#000" strokeWidth="4.5" strokeLinecap="round">
            <path d="M36 52v10" />
            <path d="M44 47v20" />
            <path d="M52 50v14" />
            <path d="M60 54v6" />
          </g>
        </mask>
      </defs>
      <rect x="18" y="22" width="64" height="60" fill="#fff" mask={`url(#${mask})`} />
    </svg>
  );
}
