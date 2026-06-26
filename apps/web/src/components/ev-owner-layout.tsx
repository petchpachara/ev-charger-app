import { NavLink, Outlet } from 'react-router-dom';
import type { SVGProps } from 'react';
import { useAuth } from '../context/auth-context';

type IconProps = SVGProps<SVGSVGElement>;

const iconBase = {
  width: 24,
  height: 24,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};

function MapIcon(props: IconProps) {
  return (
    <svg {...iconBase} {...props}>
      <polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21 3 6" />
      <line x1="9" y1="3" x2="9" y2="18" />
      <line x1="15" y1="6" x2="15" y2="21" />
    </svg>
  );
}

function CalendarIcon(props: IconProps) {
  return (
    <svg {...iconBase} {...props}>
      <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
      <line x1="16" y1="2" x2="16" y2="6" />
      <line x1="8" y1="2" x2="8" y2="6" />
      <line x1="3" y1="10" x2="21" y2="10" />
    </svg>
  );
}

function BoltIcon(props: IconProps) {
  return (
    <svg {...iconBase} {...props}>
      <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
    </svg>
  );
}

function WalletIcon(props: IconProps) {
  return (
    <svg {...iconBase} {...props}>
      <path d="M21 12V7H5a2 2 0 0 1 0-4h14v4" />
      <path d="M3 5v14a2 2 0 0 0 2 2h16v-5" />
      <path d="M18 12a2 2 0 0 0 0 4h4v-4Z" />
    </svg>
  );
}

const navItems = [
  { to: '/map', label: 'Map', Icon: MapIcon },
  { to: '/bookings', label: 'Bookings', Icon: CalendarIcon },
  { to: '/sessions', label: 'Charging', Icon: BoltIcon },
  { to: '/payments', label: 'Payments', Icon: WalletIcon },
];

export function EvOwnerLayout() {
  const { logout } = useAuth();

  return (
    <div className="flex flex-col h-screen bg-gray-50">
      {/* Desktop / tablet top nav bar (hidden on mobile) */}
      <header className="hidden md:block bg-white border-b border-gray-200 shadow-sm">
        <div className="flex items-center justify-between px-6 h-14">
          <div className="flex items-center gap-6">
            <h1 className="text-lg font-bold text-gray-900">EV Charging</h1>
            <nav className="flex items-center gap-1">
              {navItems.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-blue-50 text-blue-700'
                        : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
                    }`
                  }
                >
                  <item.Icon className="w-4 h-4" />
                  {item.label}
                </NavLink>
              ))}
            </nav>
          </div>
          <button
            onClick={logout}
            className="px-3 py-1.5 text-sm text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors"
          >
            Logout
          </button>
        </div>
      </header>

      {/* Mobile top bar — compact brand + logout (hidden on desktop) */}
      <header className="md:hidden flex items-center justify-between bg-white border-b border-gray-200 px-4 h-12 shrink-0">
        <h1 className="text-base font-bold text-gray-900">EV Charging</h1>
        <button
          onClick={logout}
          className="text-sm text-gray-500 hover:text-gray-900"
          aria-label="Logout"
        >
          Logout
        </button>
      </header>

      {/* Main content */}
      <main className="flex-1 overflow-hidden">
        <Outlet />
      </main>

      {/* Mobile bottom tab bar (hidden on desktop) */}
      <nav
        className="md:hidden flex items-stretch bg-white border-t border-gray-200 shrink-0"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        {navItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) =>
              `flex-1 flex flex-col items-center justify-center gap-1 py-2 text-[11px] font-medium transition-colors ${
                isActive ? 'text-blue-600' : 'text-gray-500 hover:text-gray-700'
              }`
            }
          >
            <item.Icon className="w-6 h-6" />
            {item.label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
