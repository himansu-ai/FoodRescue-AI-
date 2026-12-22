import { Link, useNavigate } from "react-router-dom";
import { Leaf, LogOut, LayoutDashboard, Menu, X } from "lucide-react";
import { useState } from "react";
import { useAuth } from "../context/AuthContext";
import NotificationBell from "./NotificationBell";

const DASHBOARD_PATH = {
  donor: "/donor",
  ngo: "/ngo",
  volunteer: "/volunteer",
  admin: "/admin",
};

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate("/");
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link to="/" className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-600 text-white shadow-sm">
            <Leaf className="h-5 w-5" />
          </div>
          <div>
            <div className="text-lg font-extrabold leading-none tracking-tight text-slate-900">
              Food<span className="text-brand-600">Rescue</span>
            </div>
            <div className="text-[10px] font-medium uppercase tracking-wider text-slate-500">
              AI Smart Matching
            </div>
          </div>
        </Link>

        <nav className="hidden items-center gap-6 md:flex">
          <Link to="/" className="text-sm font-medium text-slate-600 transition hover:text-brand-600">
            Home
          </Link>
          <Link to="/donations" className="text-sm font-medium text-slate-600 transition hover:text-brand-600">
            Available Food
          </Link>
          <Link to="/about" className="text-sm font-medium text-slate-600 transition hover:text-brand-600">
            How It Works
          </Link>
        </nav>

        <div className="hidden items-center gap-3 md:flex">
          {user ? (
            <>
              <NotificationBell />
              <Link to={DASHBOARD_PATH[user.role] || "/"} className="btn-primary">
                <LayoutDashboard className="h-4 w-4" />
                {user.role.toUpperCase()} Dashboard
              </Link>
              <button onClick={handleLogout} className="btn-secondary !px-3" title="Logout">
                <LogOut className="h-4 w-4" />
              </button>
            </>
          ) : (
            <>
              <Link to="/login" className="btn-secondary">
                Sign In
              </Link>
              <Link to="/register" className="btn-primary">
                Join FoodRescue
              </Link>
            </>
          )}
        </div>

        <button onClick={() => setMobileOpen((v) => !v)} className="rounded-lg p-2 md:hidden">
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="border-t border-slate-200 bg-white px-4 py-4 md:hidden">
          <div className="flex flex-col gap-3">
            <Link to="/" onClick={() => setMobileOpen(false)} className="text-sm font-medium text-slate-700">
              Home
            </Link>
            <Link to="/donations" onClick={() => setMobileOpen(false)} className="text-sm font-medium text-slate-700">
              Available Food
            </Link>
            <Link to="/about" onClick={() => setMobileOpen(false)} className="text-sm font-medium text-slate-700">
              How It Works
            </Link>
            <div className="mt-2 flex flex-col gap-2 border-t border-slate-100 pt-3">
              {user ? (
                <>
                  <Link
                    to={DASHBOARD_PATH[user.role] || "/"}
                    onClick={() => setMobileOpen(false)}
                    className="btn-primary"
                  >
                    Dashboard ({user.role})
                  </Link>
                  <button onClick={handleLogout} className="btn-secondary">
                    Logout
                  </button>
                </>
              ) : (
                <>
                  <Link to="/login" onClick={() => setMobileOpen(false)} className="btn-secondary">
                    Sign In
                  </Link>
                  <Link to="/register" onClick={() => setMobileOpen(false)} className="btn-primary">
                    Join FoodRescue
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
