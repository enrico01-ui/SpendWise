import { useState } from "react";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Button, Dialog, Field } from "../components/ui/index";

afterEach(cleanup);

describe("Button", () => {
  it("renders each visual variant and preserves disabled state", () => {
    render(
      <>
        <Button>Primary</Button>
        <Button variant="secondary">Secondary</Button>
        <Button variant="ghost">Ghost</Button>
        <Button variant="danger">Danger</Button>
        <Button disabled>Unavailable</Button>
      </>,
    );

    expect(screen.getByRole("button", { name: "Primary" })).toHaveClass(
      "sw-button--primary",
    );
    expect(screen.getByRole("button", { name: "Secondary" })).toHaveClass(
      "sw-button--secondary",
    );
    expect(screen.getByRole("button", { name: "Ghost" })).toHaveClass(
      "sw-button--ghost",
    );
    expect(screen.getByRole("button", { name: "Danger" })).toHaveClass(
      "sw-button--danger",
    );
    expect(screen.getByRole("button", { name: "Unavailable" })).toBeDisabled();
  });
});

describe("Field", () => {
  it("associates the label and error message with its input", () => {
    render(<Field label="Email" type="email" error="Enter a valid email." />);

    const input = screen.getByRole("textbox", { name: "Email" });
    const error = screen.getByText("Enter a valid email.");

    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAttribute("aria-describedby", error.id);
  });
});

describe("Dialog", () => {
  it("traps focus, closes with Escape, and restores focus to its trigger", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();

    function DialogExample() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            Open dialog
          </button>
          {open && (
            <Dialog
              title="Confirm action"
              onClose={() => {
                onClose();
                setOpen(false);
              }}
            >
              <button type="button">First action</button>
              <button type="button">Last action</button>
            </Dialog>
          )}
        </>
      );
    }

    render(<DialogExample />);
    const trigger = screen.getByRole("button", { name: "Open dialog" });
    await user.click(trigger);

    const dialog = screen.getByRole("dialog", { name: "Confirm action" });
    const closeButton = within(dialog).getByRole("button", {
      name: "Close dialog",
    });
    const firstButton = within(dialog).getByRole("button", {
      name: "First action",
    });
    const lastButton = within(dialog).getByRole("button", {
      name: "Last action",
    });

    expect(closeButton).toHaveFocus();
    await user.tab();
    expect(firstButton).toHaveFocus();
    await user.tab({ shift: true });
    expect(closeButton).toHaveFocus();
    await user.tab({ shift: true });
    expect(lastButton).toHaveFocus();
    await user.tab();
    expect(closeButton).toHaveFocus();

    await user.keyboard("{Escape}");

    expect(onClose).toHaveBeenCalledOnce();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });
});
