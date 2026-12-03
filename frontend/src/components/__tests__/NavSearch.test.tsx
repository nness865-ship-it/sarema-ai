import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import NavSearch from "../NavSearch";

afterEach(() => {
  cleanup();
});

describe("NavSearch", () => {
  it("shows no results list until something is typed", () => {
    render(<NavSearch onNavigate={() => {}} />);
    expect(screen.queryByText(/No page matches/)).toBeNull();
  });

  it("filters nav items case-insensitively as the query changes", async () => {
    const user = userEvent.setup();
    render(<NavSearch onNavigate={() => {}} />);
    await user.type(screen.getByPlaceholderText("Jump to a page…"), "guru");
    expect(screen.getByText("Guru")).toBeTruthy();
    expect(screen.queryByText("Dashboard")).toBeNull();
  });

  it("shows a no-matches message for a query with no results", async () => {
    const user = userEvent.setup();
    render(<NavSearch onNavigate={() => {}} />);
    await user.type(screen.getByPlaceholderText("Jump to a page…"), "zzzznotapage");
    expect(screen.getByText('No page matches "zzzznotapage".')).toBeTruthy();
  });

  it("navigates and clears the query when a result is clicked", async () => {
    const onNavigate = vi.fn();
    const user = userEvent.setup();
    render(<NavSearch onNavigate={onNavigate} />);
    const input = screen.getByPlaceholderText("Jump to a page…");
    await user.type(input, "guru");
    await user.click(screen.getByText("Guru"));
    expect(onNavigate).toHaveBeenCalledWith("guru");
    expect(input).toHaveValue("");
  });

  it("navigates to the highlighted result on Enter", async () => {
    const onNavigate = vi.fn();
    const user = userEvent.setup();
    render(<NavSearch onNavigate={onNavigate} />);
    await user.type(screen.getByPlaceholderText("Jump to a page…"), "guru{Enter}");
    expect(onNavigate).toHaveBeenCalledWith("guru");
  });

  it("moves the highlight down with ArrowDown before pressing Enter", async () => {
    const onNavigate = vi.fn();
    const user = userEvent.setup();
    render(<NavSearch onNavigate={onNavigate} />);
    // "a" matches several nav items; arrow down once then enter the second match
    await user.type(screen.getByPlaceholderText("Jump to a page…"), "a");
    const input = screen.getByPlaceholderText("Jump to a page…");
    await user.type(input, "{ArrowDown}{Enter}");
    expect(onNavigate).toHaveBeenCalledTimes(1);
  });

  it("clears the query with the clear button", async () => {
    const user = userEvent.setup();
    render(<NavSearch onNavigate={() => {}} />);
    const input = screen.getByPlaceholderText("Jump to a page…");
    await user.type(input, "guru");
    await user.click(screen.getByTitle("Clear"));
    expect(input).toHaveValue("");
  });

  it("closes the results on Escape", async () => {
    const user = userEvent.setup();
    render(<NavSearch onNavigate={() => {}} />);
    await user.type(screen.getByPlaceholderText("Jump to a page…"), "guru");
    expect(screen.getByText("Guru")).toBeTruthy();
    await user.keyboard("{Escape}");
    expect(screen.queryByText("Guru")).toBeNull();
  });

  it("closes the results when clicking outside", async () => {
    const user = userEvent.setup();
    render(
      <div>
        <NavSearch onNavigate={() => {}} />
        <p>elsewhere</p>
      </div>
    );
    await user.type(screen.getByPlaceholderText("Jump to a page…"), "guru");
    expect(screen.getByText("Guru")).toBeTruthy();
    await user.click(screen.getByText("elsewhere"));
    expect(screen.queryByText("Guru")).toBeNull();
  });

  it("focuses the input on a global '/' keypress when not typing elsewhere", async () => {
    render(<NavSearch onNavigate={() => {}} />);
    const input = screen.getByPlaceholderText("Jump to a page…") as HTMLInputElement;
    expect(document.activeElement).not.toBe(input);
    await userEvent.keyboard("/");
    expect(document.activeElement).toBe(input);
  });

  it("does not steal focus for '/' typed into another text field", async () => {
    render(
      <div>
        <input placeholder="some other field" />
        <NavSearch onNavigate={() => {}} />
      </div>
    );
    const otherField = screen.getByPlaceholderText("some other field");
    const navInput = screen.getByPlaceholderText("Jump to a page…");
    otherField.focus();
    await userEvent.keyboard("/");
    expect(document.activeElement).toBe(otherField);
    expect(document.activeElement).not.toBe(navInput);
  });
});
