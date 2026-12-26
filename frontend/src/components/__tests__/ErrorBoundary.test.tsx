import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ErrorBoundary from "../ErrorBoundary";

function Bomb({ message }: { message: string }): never {
  throw new Error(message);
}

afterEach(() => {
  cleanup();
});

describe("ErrorBoundary", () => {
  let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    // React logs the caught error to console.error too; keep test output clean
    consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    consoleErrorSpy.mockRestore();
  });

  it("renders its children when nothing throws", () => {
    render(
      <ErrorBoundary>
        <p>All good</p>
      </ErrorBoundary>
    );
    expect(screen.getByText("All good")).toBeTruthy();
  });

  it("shows the fallback UI instead of crashing when a child throws", () => {
    render(
      <ErrorBoundary>
        <Bomb message="exploded" />
      </ErrorBoundary>
    );
    expect(screen.getByText("Something went wrong")).toBeTruthy();
  });

  it("surfaces the thrown error's message in the fallback", () => {
    render(
      <ErrorBoundary>
        <Bomb message="exploded in a very specific way" />
      </ErrorBoundary>
    );
    expect(screen.getByText("exploded in a very specific way")).toBeTruthy();
  });

  it("logs the caught error via console.error", () => {
    render(
      <ErrorBoundary>
        <Bomb message="exploded" />
      </ErrorBoundary>
    );
    expect(consoleErrorSpy).toHaveBeenCalled();
  });

  it("reloads the page when the reload button is clicked", async () => {
    const reloadSpy = vi.fn();
    const originalLocation = window.location;
    // @ts-expect-error -- replacing window.location for this test only
    delete window.location;
    // @ts-expect-error -- partial Location stand-in is fine for this test
    window.location = { ...originalLocation, reload: reloadSpy };

    const user = userEvent.setup();
    render(
      <ErrorBoundary>
        <Bomb message="exploded" />
      </ErrorBoundary>
    );
    await user.click(screen.getByText("Reload"));

    expect(reloadSpy).toHaveBeenCalledTimes(1);
    Object.defineProperty(window, "location", { value: originalLocation, configurable: true, writable: true });
  });

  it("uses a shorter fallback when fullScreen is explicitly false", () => {
    const { container } = render(
      <ErrorBoundary fullScreen={false}>
        <Bomb message="exploded" />
      </ErrorBoundary>
    );
    expect(container.querySelector(".min-h-screen")).toBeNull();
    expect(container.querySelector(".py-16")).not.toBeNull();
  });
});
