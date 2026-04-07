const DotRobotIcon = ({ isDark }) => (
  <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <line x1="10" y1="1.5" x2="10" y2="4" stroke={isDark ? '#7DD3FC' : '#38BDF8'} strokeWidth="1.5" strokeLinecap="round"/>
    <circle cx="10" cy="1" r="1" fill={isDark ? '#22D3EE' : '#0891B2'} />
    <rect x="4" y="4" width="12" height="9" rx="2" fill={isDark ? '#1E4D72' : '#BAE6FD'} stroke={isDark ? '#7DD3FC' : '#38BDF8'} strokeWidth="1.2"/>
    <rect x="6.5" y="6.5" width="3" height="3" rx="0.8" fill={isDark ? '#22D3EE' : '#0891B2'} />
    <rect x="10.5" y="6.5" width="3" height="3" rx="0.8" fill={isDark ? '#22D3EE' : '#0891B2'} />
    <rect x="7" y="11" width="6" height="1" rx="0.5" fill={isDark ? '#7DD3FC' : '#0369A1'} opacity="0.7"/>
    <rect x="6" y="13" width="8" height="5" rx="1.5" fill={isDark ? '#163a56' : '#D1EDFB'} stroke={isDark ? '#7DD3FC' : '#38BDF8'} strokeWidth="1"/>
    <circle cx="10" cy="15.5" r="1.2" fill={isDark ? '#22D3EE' : '#0891B2'} />
    <rect x="2.5" y="13.5" width="3" height="2" rx="1" fill={isDark ? '#163a56' : '#D1EDFB'} stroke={isDark ? '#7DD3FC' : '#38BDF8'} strokeWidth="1"/>
    <rect x="14.5" y="13.5" width="3" height="2" rx="1" fill={isDark ? '#163a56' : '#D1EDFB'} stroke={isDark ? '#7DD3FC' : '#38BDF8'} strokeWidth="1"/>
  </svg>
);

export default DotRobotIcon;
