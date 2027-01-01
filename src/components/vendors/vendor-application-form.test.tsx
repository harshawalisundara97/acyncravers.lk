import { act, fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";

vi.mock("@/lib/vendors/actions", () => ({ submitVendorApplication: vi.fn(async () => ({ error: "Enter a Sri Lankan mobile number, e.g. 0771234567." })) }));
vi.mock("@/lib/uploads/actions", () => ({ signImageUpload: vi.fn() }));

const { submitVendorApplication } = await import("@/lib/vendors/actions");
const { VendorApplicationForm } = await import("./vendor-application-form");

it("keeps everything the seller typed when the application is refused", async () => {
  const { container } = render(<VendorApplicationForm defaults={{ bankName: "Old bank" }} />);
  const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
  type("Shop name", "Glow Gear");
  type("What do you sell? (optional)", "Glow sticks");
  type("Mobile number", "123");
  type("Bank", "New bank");
  fireEvent.click(screen.getByRole("checkbox"));

  await act(async () => void fireEvent.submit(container.querySelector("form")!)); // skips the browser's own checks
  expect(await screen.findByRole("alert")).toHaveTextContent("Sri Lankan mobile number");
  expect(submitVendorApplication).toHaveBeenCalledOnce();

  expect(screen.getByLabelText("Shop name")).toHaveValue("Glow Gear");
  expect(screen.getByLabelText("What do you sell? (optional)")).toHaveValue("Glow sticks");
  expect(screen.getByLabelText("Mobile number")).toHaveValue("123");
  expect(screen.getByLabelText("Bank")).toHaveValue("New bank");
  expect(screen.getByRole("checkbox")).toBeChecked();
});
