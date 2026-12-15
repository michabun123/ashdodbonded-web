/* Drawings of the package types: inline SVG, sharp on phones and available offline. */
const WOOD = '#c89b62', WOOD_D = '#9c6f3c', CARD = '#d9a866', CARD_D = '#b98445', STEEL = '#8a97a8', STEEL_D = '#5f6b7b';
export const GUIDE_ART: Record<string, string> = {
    CTN: `<svg viewBox="0 0 160 110" aria-hidden="true">
        <ellipse cx="80" cy="100" rx="58" ry="6" fill="#0001"/>
        <polygon points="30,38 80,22 130,38 80,54" fill="${CARD}"/>
        <polygon points="30,38 80,54 80,100 30,84" fill="${CARD_D}"/>
        <polygon points="80,54 130,38 130,84 80,100" fill="#c8924f"/>
        <polygon points="52,31 60,28 110,44 102,47" fill="#e9cf9f"/>
        <text x="92" y="80" transform="rotate(-17 104 76)" font-size="12" font-weight="800" fill="#5b3b16" font-family="sans-serif">CTN</text>
        <path d="M42 66 l0 -10 m-4 4 l4 -4 l4 4 M54 70 l0 -10 m-4 4 l4 -4 l4 4" stroke="#5b3b16" stroke-width="2" fill="none" stroke-linecap="round"/>
    </svg>`,
    CASE: `<svg viewBox="0 0 160 110" aria-hidden="true">
        <ellipse cx="80" cy="100" rx="60" ry="6" fill="#0001"/>
        <rect x="24" y="26" width="112" height="70" rx="3" fill="${WOOD}"/>
        <g stroke="${WOOD_D}" stroke-width="2.5">
            <line x1="24" y1="44" x2="136" y2="44"/><line x1="24" y1="61" x2="136" y2="61"/><line x1="24" y1="78" x2="136" y2="78"/>
        </g>
        <rect x="24" y="26" width="112" height="70" rx="3" fill="none" stroke="${WOOD_D}" stroke-width="6"/>
        <line x1="30" y1="90" x2="130" y2="32" stroke="${WOOD_D}" stroke-width="7" stroke-linecap="round"/>
        <g fill="#5a3d1d"><circle cx="30" cy="32" r="2"/><circle cx="130" cy="32" r="2"/><circle cx="30" cy="90" r="2"/><circle cx="130" cy="90" r="2"/></g>
        <text x="64" y="72" font-size="11" font-weight="800" fill="#4a2f12" font-family="sans-serif">CASE</text>
    </svg>`,
    PAL: `<svg viewBox="0 0 160 110" aria-hidden="true">
        <ellipse cx="80" cy="102" rx="66" ry="5" fill="#0001"/>
        <g fill="${CARD}" stroke="${CARD_D}" stroke-width="2">
            <rect x="26" y="52" width="36" height="28"/><rect x="62" y="52" width="36" height="28"/><rect x="98" y="52" width="36" height="28"/>
            <rect x="26" y="24" width="36" height="28"/><rect x="62" y="24" width="36" height="28"/><rect x="98" y="24" width="36" height="28"/>
        </g>
        <g stroke="#9fc3e6" stroke-width="1.5" opacity=".9"><line x1="24" y1="34" x2="136" y2="30"/><line x1="24" y1="50" x2="136" y2="46"/><line x1="24" y1="66" x2="136" y2="62"/></g>
        <line x1="80" y1="22" x2="80" y2="80" stroke="#2c5aa0" stroke-width="3"/>
        <rect x="18" y="80" width="124" height="6" fill="${WOOD}"/>
        <g fill="${WOOD_D}"><rect x="22" y="86" width="14" height="10"/><rect x="73" y="86" width="14" height="10"/><rect x="124" y="86" width="14" height="10"/></g>
        <rect x="18" y="96" width="124" height="5" fill="${WOOD}"/>
    </svg>`,
    CRADLE: `<svg viewBox="0 0 160 110" aria-hidden="true">
        <ellipse cx="80" cy="102" rx="64" ry="5" fill="#0001"/>
        <rect x="16" y="88" width="128" height="10" rx="2" fill="${WOOD_D}"/>
        <path d="M30 88 L30 66 Q48 82 66 66 L66 88 Z" fill="${WOOD}" stroke="${WOOD_D}" stroke-width="2"/>
        <path d="M94 88 L94 66 Q112 82 130 66 L130 88 Z" fill="${WOOD}" stroke="${WOOD_D}" stroke-width="2"/>
        <rect x="26" y="30" width="108" height="44" rx="22" fill="${STEEL}"/>
        <ellipse cx="134" cy="52" rx="10" ry="22" fill="${STEEL_D}"/>
        <ellipse cx="134" cy="52" rx="4" ry="9" fill="#2d3540"/>
        <g stroke="#b7c2d0" stroke-width="1.5" opacity=".8"><line x1="40" y1="34" x2="40" y2="70"/><line x1="60" y1="31" x2="60" y2="73"/><line x1="80" y1="31" x2="80" y2="73"/><line x1="100" y1="31" x2="100" y2="73"/></g>
        <line x1="48" y1="30" x2="48" y2="88" stroke="#2c5aa0" stroke-width="3"/>
        <line x1="112" y1="30" x2="112" y2="88" stroke="#2c5aa0" stroke-width="3"/>
    </svg>`
};
