import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AppShell } from "../components/AppShell";

vi.mock("../context/AuthContext", () => ({
  useAuth: () => ({
    user: { id: 1, name: "Rina", email: "rina@example.com" },
    logout: vi.fn(),
  }),
}));

afterEach(cleanup);

const renderShell = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/dashboard" element={<p>Dashboard content</p>} />
          <Route path="/receipts" element={<p>Receipts content</p>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );

describe("app shell", () => {
  it("marks only the active item with aria-current in both navigations", () => {
    renderShell("/receipts");

    for (const label of ["Main", "Main (mobile)"]) {
      const nav = screen.getByRole("navigation", { name: label });
      expect(within(nav).getByRole("link", { name: "Receipts" })).toHaveAttribute(
        "aria-current",
        "page",
      );
      expect(
        within(nav).getByRole("link", { name: "Dashboard" }),
      ).not.toHaveAttribute("aria-current");
    }
  });

  it("offers an Upload action that links to the receipts upload area", () => {
    renderShell("/dashboard");

    const mobileNav = screen.getByRole("navigation", { name: "Main (mobile)" });
    const upload = within(mobileNav).getByRole("link", { name: "Upload" });
    expect(upload).toHaveAttribute("href", "/receipts#upload");
    expect(upload).not.toHaveAttribute("aria-current");
  });

  it("has a skip link that moves focus to the main content", async () => {
    renderShell("/dashboard");

    const skip = screen.getByRole("link", { name: "Skip to content" });
    skip.click();

    expect(screen.getByRole("main")).toHaveFocus();
    expect(screen.getByText("Dashboard content")).toBeInTheDocument();
  });
});
