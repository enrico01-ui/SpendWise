import {
  useEffect,
  useId,
  useRef,
  type ButtonHTMLAttributes,
  type ComponentProps,
  type HTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
} from "react";
import { Link, type LinkProps } from "react-router-dom";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  fullWidth?: boolean;
};

export function Button({
  className = "",
  fullWidth = false,
  type = "button",
  variant = "primary",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`sw-button sw-button--${variant}${fullWidth ? " sw-button--full" : ""}${className ? ` ${className}` : ""}`}
      {...props}
    />
  );
}

type ButtonLinkProps = LinkProps & {
  variant?: ButtonVariant;
  fullWidth?: boolean;
};

/** A router link that looks like a Button (for navigation actions). */
export function ButtonLink({
  className = "",
  fullWidth = false,
  variant = "primary",
  ...props
}: ButtonLinkProps) {
  return (
    <Link
      className={`sw-button sw-button--${variant}${fullWidth ? " sw-button--full" : ""}${className ? ` ${className}` : ""}`}
      {...props}
    />
  );
}

/** Bare text input without a label, for tables and compact forms. */
export function Input({ className = "", ...props }: ComponentProps<"input">) {
  return (
    <input
      className={`sw-field__input${className ? ` ${className}` : ""}`}
      {...props}
    />
  );
}

export function Select({
  className = "",
  ...props
}: ComponentProps<"select">) {
  return (
    <select
      className={`sw-field__input${className ? ` ${className}` : ""}`}
      {...props}
    />
  );
}

type FieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  error?: string;
};

export function Field({
  className = "",
  error,
  id,
  label,
  ...props
}: FieldProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const errorId = `${inputId}-error`;
  const describedBy = [
    props["aria-describedby"],
    error ? errorId : undefined,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div>
      <label className="sw-field" htmlFor={inputId}>
        {label}
      </label>
      <input
        {...props}
        id={inputId}
        className={`sw-field__input${className ? ` ${className}` : ""}`}
        aria-describedby={describedBy || undefined}
        aria-invalid={error ? true : props["aria-invalid"]}
      />
      {error && (
        <p id={errorId} className="sw-field__error">
          {error}
        </p>
      )}
    </div>
  );
}

type PanelProps = HTMLAttributes<HTMLDivElement> & {
  children: ReactNode;
};

export function Panel({ className = "", ...props }: PanelProps) {
  return (
    <div
      className={`sw-panel${className ? ` ${className}` : ""}`}
      {...props}
    />
  );
}

type BadgeProps = HTMLAttributes<HTMLSpanElement> & {
  tone?: "neutral" | "success" | "warning" | "danger";
  children: ReactNode;
};

export function Badge({
  children,
  className = "",
  tone = "neutral",
  ...props
}: BadgeProps) {
  return (
    <span
      className={`sw-badge sw-badge--${tone}${className ? ` ${className}` : ""}`}
      {...props}
    >
      {children}
    </span>
  );
}

type SkeletonProps = HTMLAttributes<HTMLDivElement>;

export function Skeleton({ className = "", ...props }: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={`sw-skeleton${className ? ` ${className}` : ""}`}
      {...props}
    />
  );
}

export function LoadingState({ label = "Loading..." }: { label?: string }) {
  return (
    <div role="status" className="sw-loading">
      <Skeleton style={{ height: 16, width: "60%" }} />
      <Skeleton style={{ height: 16, width: "40%" }} />
      <span className="sr-only">{label}</span>
    </div>
  );
}

type EmptyStateProps = {
  title: string;
  description?: string;
  action?: ReactNode;
  /** Heading level; use 3 when the state sits under a section's h2. */
  level?: 2 | 3;
};

export function EmptyState({
  action,
  description,
  level = 2,
  title,
}: EmptyStateProps) {
  const Heading = level === 3 ? "h3" : "h2";
  return (
    <section className="sw-empty-state">
      <Heading className="sw-empty-state__title">{title}</Heading>
      {description && (
        <p className="sw-empty-state__description">{description}</p>
      )}
      {action && <div className="sw-empty-state__action">{action}</div>}
    </section>
  );
}

type ErrorStateProps = {
  message: string;
  action?: ReactNode;
};

export function ErrorState({ action, message }: ErrorStateProps) {
  return (
    <div className="sw-error-state" role="alert">
      <p>{message}</p>
      {action && <div className="sw-error-state__action">{action}</div>}
    </div>
  );
}

type DialogProps = {
  title: string;
  description?: string;
  onClose: () => void;
  children?: ReactNode;
};

const focusableSelector = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(",");

export function Dialog({
  children,
  description,
  onClose,
  title,
}: DialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const previousFocus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const getFocusable = () =>
      Array.from(
        dialog.querySelectorAll<HTMLElement>(focusableSelector),
      ).filter(
        (element) =>
          !element.hasAttribute("hidden") &&
          element.getAttribute("aria-hidden") !== "true",
      );
    const focusable = getFocusable();
    (focusable[0] ?? dialog).focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
        return;
      }

      if (event.key !== "Tab") return;
      const currentFocusable = getFocusable();
      if (currentFocusable.length === 0) {
        event.preventDefault();
        dialog.focus();
        return;
      }

      const first = currentFocusable[0];
      const last = currentFocusable[currentFocusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (
        !event.shiftKey &&
        (document.activeElement === last ||
          !dialog.contains(document.activeElement))
      ) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, []);

  return (
    <div className="sw-dialog-backdrop">
      <div
        ref={dialogRef}
        className="sw-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
      >
        <div className="sw-dialog__header">
          <h2 className="sw-dialog__title" id={titleId}>
            {title}
          </h2>
          <button
            type="button"
            className="sw-dialog__close"
            aria-label="Close dialog"
            onClick={onClose}
          >
            Close
          </button>
        </div>
        {description && (
          <p className="sw-dialog__description" id={descriptionId}>
            {description}
          </p>
        )}
        {children && <div className="sw-dialog__body">{children}</div>}
      </div>
    </div>
  );
}
