import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import FlagErrorButton from "../FlagErrorButton";

const { flagContentErrorMock } = vi.hoisted(() => ({ flagContentErrorMock: vi.fn() }));
vi.mock("../../services/api", () => ({ flagContentError: flagContentErrorMock }));

afterEach(() => {
  cleanup();
  flagContentErrorMock.mockReset();
});

describe("FlagErrorButton", () => {
  it("renders the default label before being opened", () => {
    render(<FlagErrorButton contentType="raga" contentId="yaman" />);
    expect(screen.getByText("Flag an error")).toBeTruthy();
  });

  it("renders a custom label when given", () => {
    render(<FlagErrorButton contentType="raga" contentId="yaman" label="Something off?" />);
    expect(screen.getByText("Something off?")).toBeTruthy();
  });

  it("opens the note form when clicked", async () => {
    const user = userEvent.setup();
    render(<FlagErrorButton contentType="raga" contentId="yaman" />);
    await user.click(screen.getByText("Flag an error"));
    expect(screen.getByPlaceholderText("What looks wrong here?")).toBeTruthy();
  });

  it("disables submit while the note is empty", async () => {
    const user = userEvent.setup();
    render(<FlagErrorButton contentType="raga" contentId="yaman" />);
    await user.click(screen.getByText("Flag an error"));
    expect(screen.getByText("Submit")).toBeDisabled();
  });

  it("enables submit once a note is typed", async () => {
    const user = userEvent.setup();
    render(<FlagErrorButton contentType="raga" contentId="yaman" />);
    await user.click(screen.getByText("Flag an error"));
    await user.type(screen.getByPlaceholderText("What looks wrong here?"), "the vadi looks wrong");
    expect(screen.getByText("Submit")).not.toBeDisabled();
  });

  it("closes the form again on cancel", async () => {
    const user = userEvent.setup();
    render(<FlagErrorButton contentType="raga" contentId="yaman" />);
    await user.click(screen.getByText("Flag an error"));
    await user.click(screen.getByText("Cancel"));
    expect(screen.getByText("Flag an error")).toBeTruthy();
    expect(flagContentErrorMock).not.toHaveBeenCalled();
  });

  it("submits the trimmed note with the given content type and id", async () => {
    flagContentErrorMock.mockResolvedValue(undefined);
    const user = userEvent.setup();
    render(<FlagErrorButton contentType="taal" contentId="teentaal" />);
    await user.click(screen.getByText("Flag an error"));
    await user.type(screen.getByPlaceholderText("What looks wrong here?"), "  wrong matra count  ");
    await user.click(screen.getByText("Submit"));
    await waitFor(() => expect(flagContentErrorMock).toHaveBeenCalledWith("taal", "teentaal", "wrong matra count"));
  });

  it("shows a thank-you message after a successful submit", async () => {
    flagContentErrorMock.mockResolvedValue(undefined);
    const user = userEvent.setup();
    render(<FlagErrorButton contentType="raga" contentId="yaman" />);
    await user.click(screen.getByText("Flag an error"));
    await user.type(screen.getByPlaceholderText("What looks wrong here?"), "note");
    await user.click(screen.getByText("Submit"));
    await waitFor(() => expect(screen.getByText("Thanks — noted for review.")).toBeTruthy());
  });

  it("shows an error message and keeps the form open when the submit fails", async () => {
    flagContentErrorMock.mockRejectedValue(new Error("network down"));
    const user = userEvent.setup();
    render(<FlagErrorButton contentType="raga" contentId="yaman" />);
    await user.click(screen.getByText("Flag an error"));
    await user.type(screen.getByPlaceholderText("What looks wrong here?"), "note");
    await user.click(screen.getByText("Submit"));
    await waitFor(() => expect(screen.getByText("Couldn't send — try again.")).toBeTruthy());
    expect(screen.getByPlaceholderText("What looks wrong here?")).toBeTruthy();
  });

  it("does not submit a note that is only whitespace", async () => {
    const user = userEvent.setup();
    render(<FlagErrorButton contentType="raga" contentId="yaman" />);
    await user.click(screen.getByText("Flag an error"));
    await user.type(screen.getByPlaceholderText("What looks wrong here?"), "   ");
    expect(screen.getByText("Submit")).toBeDisabled();
  });
});
