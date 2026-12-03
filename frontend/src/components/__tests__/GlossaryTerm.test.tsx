import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import GlossaryTerm from "../GlossaryTerm";

const { getGlossaryMock } = vi.hoisted(() => ({ getGlossaryMock: vi.fn() }));
vi.mock("../../services/api", () => ({ getGlossary: getGlossaryMock }));

afterEach(() => {
  cleanup();
  getGlossaryMock.mockReset();
});

describe("GlossaryTerm", () => {
  it("renders its children as the clickable label", () => {
    getGlossaryMock.mockResolvedValue([]);
    render(<GlossaryTerm term="meend">meend</GlossaryTerm>);
    expect(screen.getByText("meend")).toBeTruthy();
  });

  it("does not fetch the glossary until clicked", () => {
    getGlossaryMock.mockResolvedValue([]);
    render(<GlossaryTerm term="meend">meend</GlossaryTerm>);
    expect(getGlossaryMock).not.toHaveBeenCalled();
  });

  it("shows a loading state immediately after opening", async () => {
    getGlossaryMock.mockReturnValue(new Promise(() => {})); // never resolves
    const user = userEvent.setup();
    render(<GlossaryTerm term="meend">meend</GlossaryTerm>);
    await user.click(screen.getByText("meend"));
    expect(screen.getByText("Loading…")).toBeTruthy();
  });

  it("shows the matching entry's term and short definition once loaded", async () => {
    getGlossaryMock.mockResolvedValue([
      { term: "Meend", short: "a pitch glide between two notes", deeper: "...", used_in: [] },
    ]);
    const user = userEvent.setup();
    render(<GlossaryTerm term="meend">meend</GlossaryTerm>);
    await user.click(screen.getByText("meend"));
    await waitFor(() => expect(screen.getByText("a pitch glide between two notes")).toBeTruthy());
    expect(screen.getByText("Meend")).toBeTruthy();
  });

  it("matches the term case-insensitively", async () => {
    getGlossaryMock.mockResolvedValue([{ term: "MEEND", short: "glide", deeper: "...", used_in: [] }]);
    const user = userEvent.setup();
    render(<GlossaryTerm term="meend">meend</GlossaryTerm>);
    await user.click(screen.getByText("meend"));
    await waitFor(() => expect(screen.getByText("glide")).toBeTruthy());
  });

  it("shows a not-found message when the term isn't in the glossary", async () => {
    getGlossaryMock.mockResolvedValue([{ term: "Gamak", short: "ornament", deeper: "...", used_in: [] }]);
    const user = userEvent.setup();
    render(<GlossaryTerm term="meend">meend</GlossaryTerm>);
    await user.click(screen.getByText("meend"));
    await waitFor(() => expect(screen.getByText("Couldn't find this term.")).toBeTruthy());
  });

  it("shows the error's message when the glossary fails to load", async () => {
    getGlossaryMock.mockRejectedValue(new Error("network down"));
    const user = userEvent.setup();
    render(<GlossaryTerm term="meend">meend</GlossaryTerm>);
    await user.click(screen.getByText("meend"));
    await waitFor(() => expect(screen.getByText("network down")).toBeTruthy());
  });

  it("closes the popover when clicked again", async () => {
    getGlossaryMock.mockResolvedValue([{ term: "Meend", short: "glide", deeper: "...", used_in: [] }]);
    const user = userEvent.setup();
    render(<GlossaryTerm term="meend">meend</GlossaryTerm>);
    await user.click(screen.getByText("meend"));
    await waitFor(() => expect(screen.getByText("glide")).toBeTruthy());
    await user.click(screen.getByText("meend"));
    expect(screen.queryByText("glide")).toBeNull();
  });

  it("closes the popover when clicking outside it", async () => {
    getGlossaryMock.mockResolvedValue([{ term: "Meend", short: "glide", deeper: "...", used_in: [] }]);
    const user = userEvent.setup();
    render(
      <div>
        <GlossaryTerm term="meend">meend</GlossaryTerm>
        <p>elsewhere</p>
      </div>
    );
    await user.click(screen.getByText("meend"));
    await waitFor(() => expect(screen.getByText("glide")).toBeTruthy());
    await user.click(screen.getByText("elsewhere"));
    expect(screen.queryByText("glide")).toBeNull();
  });

  it("does not re-fetch once the entry has already been loaded", async () => {
    getGlossaryMock.mockResolvedValue([{ term: "Meend", short: "glide", deeper: "...", used_in: [] }]);
    const user = userEvent.setup();
    render(<GlossaryTerm term="meend">meend</GlossaryTerm>);
    await user.click(screen.getByText("meend"));
    await waitFor(() => expect(screen.getByText("glide")).toBeTruthy());
    await user.click(screen.getByText("meend")); // close
    await user.click(screen.getByText("meend")); // reopen
    expect(getGlossaryMock).toHaveBeenCalledTimes(1);
  });
});
