import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import ErrorPage from "./error";

it("says what happened without showing the technical message, and lets the visitor try again", () => {
  const retry = vi.fn();
  render(<ErrorPage error={Object.assign(new Error("connect ECONNREFUSED db"), { digest: "314159" })} retry={retry} />);
  expect(screen.getByRole("heading", { name: "Something went wrong" })).toBeInTheDocument();
  expect(screen.queryByText(/ECONNREFUSED/)).not.toBeInTheDocument();
  expect(screen.getByText(/314159/)).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Go to the home page" })).toHaveAttribute("href", "/");
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(retry).toHaveBeenCalledOnce();
});

it("copes with a thrown value that isn't an error", () => {
  render(<ErrorPage error="boom" retry={() => {}} />);
  expect(screen.queryByText(/Error code/)).not.toBeInTheDocument();
});
