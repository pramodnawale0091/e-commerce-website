import type { ProductVisualKey } from "../data/marketplace";

interface ProductVisualProps {
  visualKey: ProductVisualKey;
  className?: string;
}

export function ProductVisual({ visualKey, className = "h-44 w-44" }: ProductVisualProps) {
  switch (visualKey) {
    case "headphones":
      return (
        <svg viewBox="0 0 220 220" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="hp-band" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="55%" stopColor="#E2E8F0" />
              <stop offset="100%" stopColor="#CBD5E1" />
            </linearGradient>
            <linearGradient id="hp-cup" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="100%" stopColor="#DCE3EC" />
            </linearGradient>
            <linearGradient id="hp-cushion" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#334155" />
              <stop offset="100%" stopColor="#0F172A" />
            </linearGradient>
            <radialGradient id="hp-shadow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#0F172A" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#0F172A" stopOpacity="0" />
            </radialGradient>
          </defs>
          <ellipse cx="110" cy="186" rx="64" ry="12" fill="url(#hp-shadow)" />
          <path
            d="M46 116C46 69 73 36 110 36C147 36 174 69 174 116"
            fill="none"
            stroke="url(#hp-band)"
            strokeWidth="16"
            strokeLinecap="round"
          />
          <path
            d="M55 112C55 72 78 44 110 44C142 44 165 72 165 112"
            fill="none"
            stroke="#94A3B8"
            strokeWidth="2.5"
            strokeOpacity="0.45"
          />
          <path
            d="M78 39C88 35 132 35 142 39"
            fill="none"
            stroke="#2563EB"
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeOpacity="0.85"
          />
          {/* Left arm & cup */}
          <rect x="42" y="100" width="8" height="24" rx="4" fill="#94A3B8" />
          <rect x="34" y="114" width="34" height="58" rx="17" fill="url(#hp-cup)" stroke="#CBD5E1" strokeWidth="1.5" />
          <rect x="57" y="119" width="17" height="48" rx="8.5" fill="url(#hp-cushion)" />
          <circle cx="48" cy="143" r="6" fill="#EFF6FF" stroke="#CBD5E1" strokeWidth="1.2" />
          {/* Right arm & cup */}
          <rect x="170" y="100" width="8" height="24" rx="4" fill="#94A3B8" />
          <rect x="152" y="114" width="34" height="58" rx="17" fill="url(#hp-cup)" stroke="#CBD5E1" strokeWidth="1.5" />
          <rect x="146" y="119" width="17" height="48" rx="8.5" fill="url(#hp-cushion)" />
          <circle cx="172" cy="143" r="6" fill="#EFF6FF" stroke="#CBD5E1" strokeWidth="1.2" />
          {/* Subtle highlight */}
          <path d="M44 123v24" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" strokeOpacity="0.9" />
          <path d="M178 123v24" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" strokeOpacity="0.9" />
        </svg>
      );

    case "smartwatch":
      return (
        <svg viewBox="0 0 220 220" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="sw-strap" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#3B82F6" />
              <stop offset="100%" stopColor="#1D4ED8" />
            </linearGradient>
            <linearGradient id="sw-case" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#F8FAFC" />
              <stop offset="50%" stopColor="#CBD5E1" />
              <stop offset="100%" stopColor="#94A3B8" />
            </linearGradient>
            <linearGradient id="sw-screen" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#1E293B" />
              <stop offset="100%" stopColor="#0F172A" />
            </linearGradient>
            <radialGradient id="sw-shadow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#0F172A" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#0F172A" stopOpacity="0" />
            </radialGradient>
          </defs>
          <ellipse cx="110" cy="192" rx="46" ry="10" fill="url(#sw-shadow)" />
          {/* Top & bottom straps */}
          <path d="M84 26h52l5 44H79l5-44Z" fill="url(#sw-strap)" />
          <path d="M79 148h62l-5 44H84l-5-44Z" fill="url(#sw-strap)" />
          <circle cx="110" cy="166" r="2.8" fill="#1E3A8A" opacity="0.45" />
          <circle cx="110" cy="178" r="2.8" fill="#1E3A8A" opacity="0.45" />
          <rect x="86" y="42" width="48" height="4" rx="2" fill="#93C5FD" opacity="0.45" />
          {/* Side crown */}
          <rect x="150" y="92" width="9" height="19" rx="3" fill="#94A3B8" />
          <rect x="150" y="118" width="6" height="13" rx="2" fill="#CBD5E1" />
          {/* Aluminum case */}
          <rect x="66" y="64" width="88" height="92" rx="24" fill="url(#sw-case)" stroke="#94A3B8" strokeWidth="1" />
          <rect x="72" y="70" width="76" height="80" rx="19" fill="url(#sw-screen)" />
          {/* Activity rings UI */}
          <circle cx="110" cy="110" r="24" fill="none" stroke="#1E3A8A" strokeWidth="5" />
          <path d="M110 86a24 24 0 1 1-19.5 38" fill="none" stroke="#3B82F6" strokeWidth="5" strokeLinecap="round" />
          <circle cx="110" cy="110" r="15" fill="none" stroke="#334155" strokeWidth="4" />
          <path d="M110 95a15 15 0 0 1 14 20" fill="none" stroke="#60A5FA" strokeWidth="4" strokeLinecap="round" />
          {/* Hands */}
          <path d="M110 110v-9M110 110l7 4" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="110" cy="110" r="2.5" fill="#93C5FD" />
          {/* Glass sheen */}
          <path d="M84 78c18-3 42-2 54 6" stroke="#FFFFFF" strokeWidth="3" strokeOpacity="0.18" strokeLinecap="round" fill="none" />
        </svg>
      );

    case "handbag":
      return (
        <svg viewBox="0 0 220 220" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="bag-body" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#64748B" />
              <stop offset="100%" stopColor="#334155" />
            </linearGradient>
            <linearGradient id="bag-flap" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#94A3B8" />
              <stop offset="100%" stopColor="#475569" />
            </linearGradient>
            <radialGradient id="bag-shadow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#0F172A" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#0F172A" stopOpacity="0" />
            </radialGradient>
          </defs>
          <ellipse cx="110" cy="184" rx="68" ry="12" fill="url(#bag-shadow)" />
          {/* Top handle */}
          <path
            d="M80 94C80 56 140 56 140 94"
            fill="none"
            stroke="#475569"
            strokeWidth="10"
            strokeLinecap="round"
          />
          <path
            d="M82 91C82 60 138 60 138 91"
            fill="none"
            stroke="#94A3B8"
            strokeWidth="2"
            strokeOpacity="0.6"
          />
          {/* Hardware rings */}
          <circle cx="80" cy="95" r="5" fill="#E2E8F0" stroke="#94A3B8" strokeWidth="1.5" />
          <circle cx="140" cy="95" r="5" fill="#E2E8F0" stroke="#94A3B8" strokeWidth="1.5" />
          {/* Main bag body */}
          <path
            d="M46 102c0-7 6-13 13-13h102c7 0 13 6 13 13l5 64c1 8-6 15-14 15H55c-8 0-15-7-14-15l5-64Z"
            fill="url(#bag-body)"
          />
          {/* Side accent gusset */}
          <path d="M51 102 46 171" stroke="#1E293B" strokeWidth="3" strokeOpacity="0.35" />
          <path d="M169 102 174 171" stroke="#1E293B" strokeWidth="3" strokeOpacity="0.35" />
          {/* Structured front flap */}
          <path
            d="M47 101c0-7 6-12 12-12h102c6 0 12 5 12 12l-2 29c0 12-10 22-22 22H71c-12 0-22-10-22-22l-2-29Z"
            fill="url(#bag-flap)"
          />
          {/* Stitching */}
          <path
            d="M55 104v25c0 9 7 16 16 16h78c9 0 16-7 16-16v-25"
            fill="none"
            stroke="#CBD5E1"
            strokeWidth="1.2"
            strokeDasharray="4 4"
            strokeOpacity="0.6"
          />
          {/* Clasp */}
          <rect x="97" y="131" width="26" height="19" rx="5" fill="#F8FAFC" stroke="#94A3B8" strokeWidth="1.4" />
          <rect x="106" y="137" width="8" height="7" rx="2" fill="#2563EB" />
          {/* Crossbody strap peek */}
          <path d="M46 105c-11 22-12 46-5 66" fill="none" stroke="#64748B" strokeWidth="5" strokeLinecap="round" strokeOpacity="0.55" />
        </svg>
      );

    case "sneaker":
      return (
        <svg viewBox="0 0 220 220" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="sn-upper" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="100%" stopColor="#E2E8F0" />
            </linearGradient>
            <linearGradient id="sn-accent" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#3B82F6" />
              <stop offset="100%" stopColor="#1D4ED8" />
            </linearGradient>
            <radialGradient id="sn-shadow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#0F172A" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#0F172A" stopOpacity="0" />
            </radialGradient>
          </defs>
          <ellipse cx="110" cy="172" rx="78" ry="12" fill="url(#sn-shadow)" />
          <g transform="rotate(-7 110 120)">
            {/* Outsole */}
            <path
              d="M28 148c18 10 130 10 160-3 4-2 6 3 4 8-3 7-14 11-28 12H54c-19 0-32-5-31-13 0-4 2-6 5-4Z"
              fill="#1E293B"
            />
            {/* Sculpted foam midsole */}
            <path
              d="M24 134c18 6 132 5 168-8 5-2 8 6 4 14-3 5-14 10-30 11H52c-20 0-32-5-31-13 0-3 1-5 3-4Z"
              fill="#FFFFFF"
              stroke="#CBD5E1"
              strokeWidth="1.5"
            />
            {/* Midsole blue pod */}
            <path d="M52 141h34c3 0 5 2 4 5h-36c-4 0-5-5-2-5Z" fill="#DBEAFE" />
            {/* Knit upper */}
            <path
              d="M32 134c2-22 10-44 20-52 8 11 22 18 39 14 11-2 17-12 24-18 16 14 38 25 63 32 11 3 18 10 18 18-32 12-136 14-164 6Z"
              fill="url(#sn-upper)"
              stroke="#CBD5E1"
              strokeWidth="1.4"
            />
            {/* Blue dynamic heel & stripe */}
            <path
              d="M36 122c3-14 8-28 14-36 7 8 18 14 31 15l-24 26-21-5Z"
              fill="url(#sn-accent)"
            />
            <path
              d="M84 126c18-13 38-18 63-17l-12 15c-18 0-34 3-51 2Z"
              fill="url(#sn-accent)"
              opacity="0.92"
            />
            {/* Laces */}
            <path d="M108 87l10 6M120 93l10 6M132 99l10 5" stroke="#475569" strokeWidth="3.2" strokeLinecap="round" />
            {/* Collar highlight */}
            <path d="M52 82c10 10 24 14 38 11" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" fill="none" />
          </g>
        </svg>
      );

    case "lamp":
      return (
        <svg viewBox="0 0 220 220" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="lp-shade" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#F5EFE4" />
              <stop offset="48%" stopColor="#FFFDF9" />
              <stop offset="100%" stopColor="#EDE4D3" />
            </linearGradient>
            <linearGradient id="lp-base" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#E2E8F0" />
              <stop offset="45%" stopColor="#FFFFFF" />
              <stop offset="100%" stopColor="#CBD5E1" />
            </linearGradient>
            <radialGradient id="lp-glow" cx="50%" cy="60%" r="55%">
              <stop offset="0%" stopColor="#FEF3C7" stopOpacity="0.55" />
              <stop offset="100%" stopColor="#FEF3C7" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="lp-shadow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#0F172A" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#0F172A" stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle cx="110" cy="96" r="76" fill="url(#lp-glow)" />
          <ellipse cx="110" cy="186" rx="50" ry="10" fill="url(#lp-shadow)" />
          {/* Warm bottom bulb glow */}
          <ellipse cx="110" cy="112" rx="48" ry="10" fill="#FDE68A" opacity="0.4" />
          {/* Linen drum shade */}
          <path
            d="M62 42h96l10 68c0 5-26 9-58 9s-58-4-58-9l10-68Z"
            fill="url(#lp-shade)"
            stroke="#E5DCCB"
            strokeWidth="1.2"
          />
          <ellipse cx="110" cy="42" rx="48" ry="6" fill="#FAF6EE" stroke="#E5DCCB" strokeWidth="1.2" />
          {/* Brass neck */}
          <rect x="103" y="114" width="14" height="12" rx="2" fill="#D4AF37" opacity="0.55" />
          {/* Ribbed ceramic base */}
          <path
            d="M95 124h30c18 14 26 32 22 50-2 8-14 12-37 12s-35-4-37-12c-4-18 4-36 22-50Z"
            fill="url(#lp-base)"
            stroke="#CBD5E1"
            strokeWidth="1.2"
          />
          {/* Subtle vertical ribs */}
          <path d="M96 128c-6 18-7 36-3 54" fill="none" stroke="#CBD5E1" strokeWidth="1.5" strokeOpacity="0.65" />
          <path d="M110 126v58" fill="none" stroke="#E2E8F0" strokeWidth="1.8" />
          <path d="M124 128c6 18 7 36 3 54" fill="none" stroke="#CBD5E1" strokeWidth="1.5" strokeOpacity="0.65" />
          {/* Subtle horizontal highlight */}
          <ellipse cx="110" cy="182" rx="33" ry="3.5" fill="#94A3B8" opacity="0.2" />
        </svg>
      );

    case "skincare":
      return (
        <svg viewBox="0 0 220 220" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="sk-glass1" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#DBEAFE" />
              <stop offset="40%" stopColor="#FFFFFF" />
              <stop offset="100%" stopColor="#BFDBFE" />
            </linearGradient>
            <linearGradient id="sk-glass2" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#FCE7F3" />
              <stop offset="40%" stopColor="#FFFFFF" />
              <stop offset="100%" stopColor="#FBCFE8" />
            </linearGradient>
            <radialGradient id="sk-shadow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#0F172A" stopOpacity="0.15" />
              <stop offset="100%" stopColor="#0F172A" stopOpacity="0" />
            </radialGradient>
          </defs>
          <ellipse cx="112" cy="186" rx="68" ry="11" fill="url(#sk-shadow)" />
          {/* Tall blue serum bottle */}
          <g transform="translate(56, 36)">
            <rect x="20" y="0" width="16" height="22" rx="8" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.4" />
            <rect x="14" y="20" width="28" height="15" rx="4" fill="#F1F5F9" stroke="#CBD5E1" strokeWidth="1.3" />
            <rect x="4" y="35" width="48" height="114" rx="14" fill="url(#sk-glass1)" stroke="#BFDBFE" strokeWidth="1.4" />
            {/* Liquid inside */}
            <path d="M8 70h40v65a10 10 0 0 1-10 10H18a10 10 0 0 1-10-10V70Z" fill="#93C5FD" opacity="0.45" />
            {/* Minimalist label */}
            <rect x="11" y="76" width="34" height="44" rx="4" fill="#FFFFFF" opacity="0.92" />
            <rect x="17" y="88" width="22" height="3" rx="1.5" fill="#2563EB" />
            <rect x="17" y="96" width="16" height="2.5" rx="1.25" fill="#94A3B8" />
            <rect x="17" y="103" width="19" height="2.5" rx="1.25" fill="#CBD5E1" />
            {/* Glass highlight */}
            <rect x="9" y="45" width="4" height="86" rx="2" fill="#FFFFFF" opacity="0.8" />
          </g>
          {/* Shorter rose-ivory bottle */}
          <g transform="translate(114, 66)">
            <rect x="18" y="0" width="14" height="18" rx="7" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.4" />
            <rect x="13" y="16" width="24" height="13" rx="3.5" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.3" />
            <rect x="3" y="29" width="44" height="90" rx="13" fill="url(#sk-glass2)" stroke="#F5D0DC" strokeWidth="1.4" />
            <path d="M7 58h36v48a9 9 0 0 1-9 9H16a9 9 0 0 1-9-9V58Z" fill="#FDA4AF" opacity="0.28" />
            <rect x="10" y="62" width="30" height="36" rx="4" fill="#FFFFFF" opacity="0.94" />
            <rect x="15" y="73" width="20" height="3" rx="1.5" fill="#0F172A" opacity="0.75" />
            <rect x="15" y="81" width="14" height="2.5" rx="1.25" fill="#94A3B8" />
            <rect x="8" y="38" width="3.5" height="68" rx="1.75" fill="#FFFFFF" opacity="0.82" />
          </g>
        </svg>
      );

    case "blocks":
      return (
        <svg viewBox="0 0 220 220" className={className} aria-hidden="true">
          <defs>
            <radialGradient id="bl-shadow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#0F172A" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#0F172A" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="bl-wood" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#F3DEC2" />
              <stop offset="100%" stopColor="#D9B789" />
            </linearGradient>
            <linearGradient id="bl-blue" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#93C5FD" />
              <stop offset="100%" stopColor="#3B82F6" />
            </linearGradient>
            <linearGradient id="bl-sage" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#A7F3D0" />
              <stop offset="100%" stopColor="#34D399" />
            </linearGradient>
          </defs>
          <ellipse cx="110" cy="182" rx="74" ry="12" fill="url(#bl-shadow)" />
          {/* Bottom natural wood beam */}
          <rect x="42" y="138" width="136" height="40" rx="8" fill="url(#bl-wood)" />
          <rect x="42" y="138" width="136" height="8" rx="4" fill="#FBF0DF" opacity="0.6" />
          {/* Left blue cube */}
          <rect x="52" y="90" width="48" height="48" rx="8" fill="url(#bl-blue)" />
          <rect x="58" y="96" width="36" height="6" rx="3" fill="#FFFFFF" opacity="0.32" />
          {/* Middle sage arch */}
          <path d="M104 138v-28a24 24 0 0 1 48 0v28h-15v-22a9 9 0 0 0-18 0v22h-15Z" fill="url(#bl-sage)" />
          {/* Top wood triangle */}
          <path d="M76 48 101 90H51L76 48Z" fill="#E6C9A2" stroke="#D4AF7F" strokeWidth="1" strokeLinejoin="round" />
          {/* Top coral circle resting on arch */}
          <circle cx="128" cy="68" r="19" fill="#FCA5A5" />
          <circle cx="122" cy="62" r="5" fill="#FFFFFF" opacity="0.35" />
          {/* Small navy cylinder */}
          <rect x="155" y="106" width="22" height="32" rx="5" fill="#1E3A8A" />
          <rect x="159" y="110" width="4" height="24" rx="2" fill="#FFFFFF" opacity="0.22" />
        </svg>
      );

    case "sunglasses":
      return (
        <svg viewBox="0 0 220 220" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="sg-lens" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#1E3A8A" />
              <stop offset="55%" stopColor="#0F172A" />
              <stop offset="100%" stopColor="#1E293B" />
            </linearGradient>
            <linearGradient id="sg-frame" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#334155" />
              <stop offset="100%" stopColor="#0F172A" />
            </linearGradient>
            <radialGradient id="sg-shadow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#0F172A" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#0F172A" stopOpacity="0" />
            </radialGradient>
          </defs>
          <ellipse cx="110" cy="158" rx="78" ry="11" fill="url(#sg-shadow)" />
          <g transform="rotate(-6 110 112)">
            {/* Back temples */}
            <path d="M36 96 74 78c4-2 8-1 10 2" fill="none" stroke="#475569" strokeWidth="7" strokeLinecap="round" />
            <path d="M184 96 146 78c-4-2-8-1-10 2" fill="none" stroke="#475569" strokeWidth="7" strokeLinecap="round" />
            {/* Front acetate frame */}
            <path
              d="M28 96c0-9 8-15 20-15h34c11 0 18 7 18 16h20c0-9 7-16 18-16h34c12 0 20 6 20 15l-4 22c-3 17-15 29-33 29h-11c-16 0-26-10-29-26l-3-10h-4l-3 10c-3 16-13 26-29 26H65c-18 0-30-12-33-29l-4-22Z"
              fill="url(#sg-frame)"
            />
            {/* Left lens */}
            <path
              d="M38 97c0-6 5-9 12-9h30c7 0 12 4 12 11l-2 18c-2 13-11 22-24 22h-6c-12 0-19-8-21-20l-1-22Z"
              fill="url(#sg-lens)"
            />
            {/* Right lens */}
            <path
              d="M128 99c0-7 5-11 12-11h30c7 0 12 3 12 9l-1 22c-2 12-9 20-21 20h-6c-13 0-22-9-24-22l-2-18Z"
              fill="url(#sg-lens)"
            />
            {/* Reflections */}
            <path d="M47 93l-3 26" stroke="#93C5FD" strokeWidth="5" strokeOpacity="0.32" strokeLinecap="round" />
            <path d="M57 93l-3 18" stroke="#FFFFFF" strokeWidth="2.5" strokeOpacity="0.38" strokeLinecap="round" />
            <path d="M138 93l-3 26" stroke="#93C5FD" strokeWidth="5" strokeOpacity="0.32" strokeLinecap="round" />
            <path d="M148 93l-3 18" stroke="#FFFFFF" strokeWidth="2.5" strokeOpacity="0.38" strokeLinecap="round" />
            {/* Side metal rivets */}
            <circle cx="34" cy="91" r="2" fill="#E2E8F0" />
            <circle cx="186" cy="91" r="2" fill="#E2E8F0" />
          </g>
        </svg>
      );

    case "speaker":
      return (
        <svg viewBox="0 0 220 220" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="sp-body" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#3B82F6" />
              <stop offset="100%" stopColor="#1E3A8A" />
            </linearGradient>
            <radialGradient id="sp-shadow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#0F172A" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#0F172A" stopOpacity="0" />
            </radialGradient>
          </defs>
          <ellipse cx="110" cy="182" rx="64" ry="11" fill="url(#sp-shadow)" />
          <path d="M150 56c18-10 30-2 26 14" fill="none" stroke="#94A3B8" strokeWidth="6" strokeLinecap="round" />
          <rect x="64" y="42" width="92" height="134" rx="28" fill="url(#sp-body)" />
          <rect x="64" y="42" width="92" height="26" rx="13" fill="#60A5FA" opacity="0.28" />
          <circle cx="110" cy="108" r="30" fill="#1E293B" opacity="0.25" />
          <circle cx="110" cy="108" r="22" fill="#93C5FD" opacity="0.25" />
          <circle cx="110" cy="57" r="4" fill="#FFFFFF" opacity="0.7" />
          <rect x="94" y="156" width="32" height="5" rx="2.5" fill="#93C5FD" opacity="0.55" />
        </svg>
      );

    case "book":
      return (
        <svg viewBox="0 0 220 220" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="bk-cover" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="100%" stopColor="#E2E8F0" />
            </linearGradient>
            <radialGradient id="bk-shadow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#0F172A" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#0F172A" stopOpacity="0" />
            </radialGradient>
          </defs>
          <ellipse cx="112" cy="186" rx="64" ry="11" fill="url(#bk-shadow)" />
          <g transform="rotate(-6 110 110)">
            <rect x="54" y="34" width="112" height="148" rx="8" fill="#1E3A8A" />
            <rect x="62" y="30" width="112" height="148" rx="6" fill="url(#bk-cover)" stroke="#CBD5E1" strokeWidth="1.5" />
            <rect x="62" y="30" width="16" height="148" rx="4" fill="#2563EB" />
            <circle cx="126" cy="94" r="24" fill="#EFF6FF" stroke="#93C5FD" strokeWidth="2" />
            <path d="M114 94h24M126 82v24" stroke="#2563EB" strokeWidth="2.5" strokeLinecap="round" />
            <rect x="98" y="134" width="56" height="5" rx="2.5" fill="#0F172A" opacity="0.75" />
            <rect x="106" y="146" width="40" height="4" rx="2" fill="#94A3B8" />
          </g>
        </svg>
      );

    case "backpack":
      return (
        <svg viewBox="0 0 220 220" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="bp-main" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#475569" />
              <stop offset="100%" stopColor="#1E293B" />
            </linearGradient>
            <radialGradient id="bp-shadow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#0F172A" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#0F172A" stopOpacity="0" />
            </radialGradient>
          </defs>
          <ellipse cx="110" cy="186" rx="64" ry="11" fill="url(#bp-shadow)" />
          <path d="M90 48c0-16 40-16 40 0" fill="none" stroke="#334155" strokeWidth="8" strokeLinecap="round" />
          <rect x="52" y="52" width="116" height="128" rx="30" fill="url(#bp-main)" />
          <rect x="66" y="114" width="88" height="50" rx="14" fill="#334155" stroke="#64748B" strokeWidth="1.2" />
          <path d="M70 86h80" stroke="#93C5FD" strokeWidth="3" strokeLinecap="round" opacity="0.7" />
          <path d="M76 126h68" stroke="#CBD5E1" strokeWidth="2.5" strokeLinecap="round" opacity="0.55" />
          <rect x="104" y="122" width="12" height="8" rx="2" fill="#2563EB" />
        </svg>
      );

    case "bottle":
      return (
        <svg viewBox="0 0 220 220" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="bt-body" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#3B82F6" />
              <stop offset="40%" stopColor="#60A5FA" />
              <stop offset="100%" stopColor="#1D4ED8" />
            </linearGradient>
            <radialGradient id="bt-shadow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#0F172A" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#0F172A" stopOpacity="0" />
            </radialGradient>
          </defs>
          <ellipse cx="110" cy="188" rx="44" ry="9" fill="url(#bt-shadow)" />
          <path d="M92 34c0-10 36-10 36 0" fill="none" stroke="#1E293B" strokeWidth="5" strokeLinecap="round" />
          <rect x="88" y="34" width="44" height="20" rx="6" fill="#1E293B" />
          <rect x="84" y="54" width="52" height="10" rx="4" fill="#E2E8F0" />
          <path d="M78 66c0-4 6-6 32-6s32 2 32 6v106c0 9-8 14-32 14s-32-5-32-14V66Z" fill="url(#bt-body)" />
          <rect x="88" y="76" width="6" height="92" rx="3" fill="#FFFFFF" opacity="0.3" />
        </svg>
      );

    case "candle":
      return (
        <svg viewBox="0 0 220 220" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="cd-jar" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#E2E8F0" />
              <stop offset="45%" stopColor="#FFFFFF" />
              <stop offset="100%" stopColor="#CBD5E1" />
            </linearGradient>
            <radialGradient id="cd-glow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#FDE68A" stopOpacity="0.65" />
              <stop offset="100%" stopColor="#FDE68A" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="cd-shadow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#0F172A" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#0F172A" stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle cx="110" cy="64" r="44" fill="url(#cd-glow)" />
          <ellipse cx="110" cy="182" rx="54" ry="10" fill="url(#cd-shadow)" />
          <path d="M110 42c10 14 12 24 0 32-12-8-10-18 0-32Z" fill="#F59E0B" />
          <path d="M110 52c5 7 6 12 0 16-6-4-5-9 0-16Z" fill="#FEF3C7" />
          <rect x="64" y="84" width="92" height="92" rx="16" fill="url(#cd-jar)" stroke="#CBD5E1" strokeWidth="1.4" />
          <ellipse cx="110" cy="84" rx="46" ry="8" fill="#FAF6EE" stroke="#CBD5E1" strokeWidth="1" />
          <rect x="82" y="114" width="56" height="36" rx="4" fill="#FFFFFF" opacity="0.92" />
          <rect x="94" y="126" width="32" height="3" rx="1.5" fill="#0F172A" opacity="0.7" />
          <rect x="98" y="135" width="24" height="2.5" rx="1.25" fill="#94A3B8" />
        </svg>
      );

    case "wallet":
      return (
        <svg viewBox="0 0 220 220" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="wl-body" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#1E3A8A" />
              <stop offset="100%" stopColor="#0F172A" />
            </linearGradient>
            <radialGradient id="wl-shadow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#0F172A" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#0F172A" stopOpacity="0" />
            </radialGradient>
          </defs>
          <ellipse cx="110" cy="172" rx="70" ry="11" fill="url(#wl-shadow)" />
          <g transform="rotate(-7 110 112)">
            <rect x="38" y="64" width="144" height="94" rx="14" fill="url(#wl-body)" />
            <rect x="46" y="72" width="128" height="78" rx="9" fill="none" stroke="#60A5FA" strokeWidth="1.2" strokeDasharray="4 4" strokeOpacity="0.55" />
            <rect x="132" y="96" width="50" height="30" rx="8" fill="#2563EB" />
            <circle cx="148" cy="111" r="5" fill="#E2E8F0" />
          </g>
        </svg>
      );

    case "cream":
      return (
        <svg viewBox="0 0 220 220" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="cr-jar" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#DBEAFE" />
              <stop offset="45%" stopColor="#FFFFFF" />
              <stop offset="100%" stopColor="#FCE7F3" />
            </linearGradient>
            <radialGradient id="cr-shadow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#0F172A" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#0F172A" stopOpacity="0" />
            </radialGradient>
          </defs>
          <ellipse cx="110" cy="176" rx="64" ry="11" fill="url(#cr-shadow)" />
          <rect x="52" y="74" width="116" height="30" rx="10" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
          <rect x="48" y="102" width="124" height="68" rx="20" fill="url(#cr-jar)" stroke="#CBD5E1" strokeWidth="1.4" />
          <rect x="76" y="122" width="68" height="28" rx="4" fill="#FFFFFF" opacity="0.92" />
          <rect x="88" y="131" width="44" height="3" rx="1.5" fill="#2563EB" />
          <rect x="96" y="139" width="28" height="2.5" rx="1.25" fill="#94A3B8" />
        </svg>
      );

    case "puzzle":
      return (
        <svg viewBox="0 0 220 220" className={className} aria-hidden="true">
          <defs>
            <radialGradient id="pz-shadow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#0F172A" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#0F172A" stopOpacity="0" />
            </radialGradient>
          </defs>
          <ellipse cx="110" cy="182" rx="70" ry="12" fill="url(#pz-shadow)" />
          <rect x="42" y="42" width="136" height="136" rx="14" fill="#E6C9A2" stroke="#D4AF7F" strokeWidth="2" />
          <rect x="54" y="54" width="54" height="54" rx="8" fill="#60A5FA" />
          <path d="M114 54h52v52l-52-52Z" fill="#A7F3D0" />
          <path d="M114 54l52 52h-52V54Z" fill="#FDE68A" />
          <rect x="54" y="114" width="112" height="52" rx="8" fill="#FCA5A5" />
          <circle cx="110" cy="140" r="14" fill="#1E3A8A" />
        </svg>
      );
  }
}
