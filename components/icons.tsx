type P = { size?: number; color?: string; className?: string };
const base = (size = 22) => ({
  width: size, height: size, viewBox: "0 0 24 24", fill: "none", strokeWidth: 1.8,
  strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true,
});

export const IconHome = ({ size, color = "currentColor" }: P) => (<svg {...base(size)} stroke={color}><path d="M4 11l8-7 8 7v9H4z" /></svg>);
export const IconPlan = ({ size, color = "currentColor" }: P) => (<svg {...base(size)} stroke={color}><rect x="4" y="5" width="16" height="15" rx="2" /><path d="M4 10h16M9 3v4M15 3v4" /></svg>);
export const IconPulse = ({ size, color = "currentColor" }: P) => (<svg {...base(size)} stroke={color}><path d="M3 12h4l3-7 4 14 3-7h4" /></svg>);
export const IconChat = ({ size, color = "currentColor" }: P) => (<svg {...base(size)} stroke={color}><path d="M4 5h16v11H9l-5 4z" /></svg>);
export const IconUser = ({ size = 20, color = "currentColor" }: P) => (<svg {...base(size)} stroke={color}><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></svg>);
export const IconMoon = ({ size = 20, color = "currentColor" }: P) => (<svg {...base(size)} stroke={color}><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" /></svg>);
export const IconSun = ({ size = 20, color = "currentColor" }: P) => (<svg {...base(size)} stroke={color}><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>);
export const IconSync = ({ size = 20, color = "currentColor", className }: P) => (<svg {...base(size)} stroke={color} className={className}><path d="M20 12a8 8 0 0 1-14 5.3M4 12a8 8 0 0 1 14-5.3" /><path d="M18 3v4h-4M6 21v-4h4" /></svg>);
export const IconCheck = ({ size = 14, color = "currentColor" }: P) => (<svg {...base(size)} stroke={color} strokeWidth={3}><path d="M5 12l5 5 9-10" /></svg>);
export const IconX = ({ size = 14, color = "currentColor" }: P) => (<svg {...base(size)} stroke={color} strokeWidth={2.6}><path d="M6 6l12 12M18 6L6 18" /></svg>);
export const IconBack = ({ size = 20, color = "currentColor" }: P) => (<svg {...base(size)} stroke={color} strokeWidth={2}><path d="M15 5l-7 7 7 7" /></svg>);
export const IconNext = ({ size = 18, color = "currentColor" }: P) => (<svg {...base(size)} stroke={color} strokeWidth={2}><path d="M9 5l7 7-7 7" /></svg>);
export const IconSend = ({ size = 18, color = "currentColor" }: P) => (<svg {...base(size)} stroke={color} strokeWidth={2}><path d="M5 12h14M13 6l6 6-6 6" /></svg>);
export const IconRun = ({ size = 20, color = "currentColor" }: P) => (<svg {...base(size)} stroke={color}><circle cx="14" cy="4.5" r="1.8" /><path d="M8 21l3-6 3 2v5M6 12l3-3 4 1 3 4h3" /></svg>);
export const IconHybrid = ({ size = 20, color = "currentColor" }: P) => (<svg {...base(size)} stroke={color}><path d="M3 12h3M18 12h3M6 8v8M18 8v8M9 10v4M15 10v4M9 12h6" /></svg>);
export const IconPadel = ({ size = 20, color = "currentColor" }: P) => (<svg {...base(size)} stroke={color}><ellipse cx="10" cy="9" rx="6" ry="7" /><path d="M14 14l6 6" /></svg>);
export const IconRest = ({ size = 20, color = "currentColor" }: P) => (<svg {...base(size)} stroke={color}><path d="M4 18h16M6 18v-5a6 6 0 0 1 12 0v5" /></svg>);
export const IconHeart = ({ size, color = "currentColor" }: P) => (<svg {...base(size)} stroke={color}><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" /><path d="M6 12h3l1.5-2 2 4 1.5-2H18" /></svg>);
export const IconBall = ({ size = 20, color = "currentColor" }: P) => (<svg {...base(size)} stroke={color}><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5l3.6 2.6-1.4 4.2H9.8l-1.4-4.2zM12 3.5v4M15.6 10.1l4-1.2M14.2 14.3l2.4 3.4M9.8 14.3l-2.4 3.4M8.4 10.1l-4-1.2" /></svg>);
export const IconBike = ({ size = 20, color = "currentColor" }: P) => (<svg {...base(size)} stroke={color}><circle cx="6" cy="16" r="3.5" /><circle cx="18" cy="16" r="3.5" /><path d="M6 16l4-7h5l3 7M10 9l3 7M14 6h2" /></svg>);
export const IconSwim = ({ size = 20, color = "currentColor" }: P) => (<svg {...base(size)} stroke={color}><circle cx="16.5" cy="7" r="1.8" /><path d="M3 18c1.5 1 3 1 4.5 0s3-1 4.5 0 3 1 4.5 0 3-1 4.5 0M6 14l4-4 3 2 3-2" /></svg>);
export const IconStrength = ({ size = 20, color = "currentColor" }: P) => (<svg {...base(size)} stroke={color}><path d="M3 12h18M6 8v8M3.5 10v4M18 8v8M20.5 10v4" /></svg>);
export const IconWalk = ({ size = 20, color = "currentColor" }: P) => (<svg {...base(size)} stroke={color}><circle cx="13" cy="4.5" r="1.8" /><path d="M10 21l2-6 2 2v4M9 11l2-3 3 1 2 3M11 8l-1 5" /></svg>);
export const IconRacket = ({ size = 20, color = "currentColor" }: P) => (<svg {...base(size)} stroke={color}><ellipse cx="9.5" cy="9.5" rx="5.5" ry="6" transform="rotate(-45 9.5 9.5)" /><path d="M13.5 13.5l6 6M7 7l5 5M7 12l5-5" /></svg>);
export const IconDot = ({ size = 20, color = "currentColor" }: P) => (<svg {...base(size)} stroke={color}><circle cx="12" cy="12" r="6" /><path d="M9 12h6" /></svg>);
export const IconMic = ({ size = 20, color = "currentColor" }: P) => (<svg {...base(size)} stroke={color}><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" /></svg>);
