import { useState, type FormEvent } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import {
  Button,
  ErrorState,
  Field,
  Panel,
  Skeleton,
} from "../components/ui/index";

function AuthPage({ register = false }: { register?: boolean }) {
  const { user, isLoading, login, register: registerUser } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const destination =
    (location.state as { from?: { pathname?: string } } | null)?.from
      ?.pathname ?? "/dashboard";

  if (!isLoading && user) {
    return <Navigate to={destination} replace />;
  }

  if (isLoading) {
    return (
      <main className="auth-page" aria-busy="true">
        <p className="sr-only" role="status">
          Restoring session
        </p>
        <div className="auth-content">
          <div className="auth-brand" aria-hidden="true">
            <span className="auth-brand-mark">SW</span>
            <span>SpendWise</span>
          </div>
          <Panel className="auth-panel">
            <Skeleton style={{ width: "58%", height: 32 }} />
            <Skeleton
              className="auth-loading-line"
              style={{ width: "76%", marginTop: 16 }}
            />
            <Skeleton
              className="auth-loading-line"
              style={{ height: 44, marginTop: 28 }}
            />
            <Skeleton
              className="auth-loading-line"
              style={{ height: 44, marginTop: 16 }}
            />
          </Panel>
        </div>
      </main>
    );
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    if (!email.includes("@")) {
      setError("Enter a valid email address.");
      return;
    }
    if (password.length < (register ? 8 : 1)) {
      setError(
        register
          ? "Password must be at least 8 characters."
          : "Password is required.",
      );
      return;
    }
    if (register && name.trim().length < 1) {
      setError("Name is required.");
      return;
    }

    setBusy(true);
    try {
      if (register) await registerUser(name.trim(), email.trim(), password);
      else await login(email.trim(), password);
      navigate(destination, { replace: true });
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Authentication failed",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="auth-page">
      <div className="auth-content">
        <div className="auth-brand">
          <span className="auth-brand-mark" aria-hidden="true">
            SW
          </span>
          <span>SpendWise</span>
        </div>
        <Panel className="auth-panel">
          <h1 className="auth-title">
            {register ? "Create your account" : "Welcome back"}
          </h1>
          <p className="auth-description">
            {register
              ? "Start organizing your receipts and spending."
              : "Sign in to review receipts and track your spending."}
          </p>
          <form onSubmit={submit} className="auth-form" noValidate>
            {register && (
              <Field
                label="Name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                autoComplete="name"
                required
              />
            )}
            <Field
              label="Email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
              required
            />
            <Field
              label="Password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete={register ? "new-password" : "current-password"}
              required
            />
            {error && <ErrorState message={error} />}
            <Button
              type="submit"
              fullWidth
              disabled={busy}
              aria-busy={busy}
            >
              {busy
                ? "Please wait..."
                : register
                  ? "Create account"
                  : "Sign in"}
            </Button>
          </form>
        </Panel>
        <div className="auth-switch">
          <Button
            type="button"
            variant="ghost"
            fullWidth
            onClick={() => navigate(register ? "/login" : "/register")}
          >
            {register
              ? "Already have an account? Sign in"
              : "Need an account? Register"}
          </Button>
        </div>
      </div>
    </main>
  );
}

export function LoginPage() {
  return <AuthPage />;
}

export function RegisterPage() {
  return <AuthPage register />;
}
