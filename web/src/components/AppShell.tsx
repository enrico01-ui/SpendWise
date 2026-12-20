import { useRef, type MouseEvent } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { LayoutDashboard, LogOut, Receipt, Upload } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { Button, ButtonLink } from "./ui";

const UPLOAD_PATH = "/receipts#upload";

export function AppShell() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const mainRef = useRef<HTMLElement>(null);

  const signOut = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  const skipToContent = (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    mainRef.current?.focus();
  };

  return (
    <div className="sw-shell">
      <a href="#main-content" className="sw-skip-link" onClick={skipToContent}>
        Skip to content
      </a>

      <aside className="sw-sidebar">
        <Link to="/dashboard" className="sw-brand">
          <span className="sw-brand-mark" aria-hidden="true">
            SW
          </span>
          <span>SpendWise</span>
        </Link>
        <ButtonLink to={UPLOAD_PATH} fullWidth>
          <Upload size={18} aria-hidden="true" />
          Upload
        </ButtonLink>
        <nav aria-label="Main">
          <ul className="sw-nav-list">
            <li>
              <NavLink to="/dashboard" className="sw-nav-link">
                <LayoutDashboard size={18} aria-hidden="true" />
                Dashboard
              </NavLink>
            </li>
            <li>
              <NavLink to="/receipts" className="sw-nav-link">
                <Receipt size={18} aria-hidden="true" />
                Receipts
              </NavLink>
            </li>
          </ul>
        </nav>
        <div className="sw-sidebar__footer">
          {user?.name && (
            <p className="m-0 truncate text-sw-sm font-semibold text-ink-muted">
              {user.name}
            </p>
          )}
          <Button variant="secondary" fullWidth onClick={signOut}>
            <LogOut size={18} aria-hidden="true" />
            Log out
          </Button>
        </div>
      </aside>

      <div className="min-w-0">
        <header className="sw-mobilebar md:hidden">
          <Link to="/dashboard" className="sw-brand">
            <span className="sw-brand-mark" aria-hidden="true">
              SW
            </span>
            <span>SpendWise</span>
          </Link>
          <Button variant="ghost" onClick={signOut}>
            <LogOut size={18} aria-hidden="true" />
            Log out
          </Button>
        </header>

        <main
          id="main-content"
          ref={mainRef}
          tabIndex={-1}
          className="sw-main"
        >
          <div className="mx-auto w-full max-w-5xl">
            <Outlet />
          </div>
        </main>
      </div>

      <nav aria-label="Main (mobile)" className="sw-tabbar">
        <NavLink to="/dashboard" className="sw-tab">
          <LayoutDashboard size={22} aria-hidden="true" />
          <span>Dashboard</span>
        </NavLink>
        <Link to={UPLOAD_PATH} className="sw-tab sw-tab--action">
          <span className="sw-tab__bubble">
            <Upload size={22} aria-hidden="true" />
          </span>
          <span>Upload</span>
        </Link>
        <NavLink to="/receipts" className="sw-tab">
          <Receipt size={22} aria-hidden="true" />
          <span>Receipts</span>
        </NavLink>
      </nav>
    </div>
  );
}
