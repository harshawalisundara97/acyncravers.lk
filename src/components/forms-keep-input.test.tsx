import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

/** React resets a form after every server action. A refused save must still show what the person typed and chose (TASK-005). */
type Result = { error?: string; ok?: boolean } | undefined;
const answer = vi.hoisted(() => ({ next: { error: "Refused." } as { error?: string; ok?: boolean } }));
const save = vi.hoisted(() => () => Promise.resolve(answer.next));

vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams("token=t"), useRouter: () => ({}) }));
vi.mock("@/lib/uploads/actions", () => ({ signImageUpload: vi.fn() }));
vi.mock("@/lib/rentals/actions", () => ({ createRental: save, updateRental: save }));
vi.mock("@/lib/coupons/actions", () => {
  // Coupons send the typed values back with a refusal, as the real action does.
  const echo = async (_: unknown, data: FormData) =>
    answer.next.ok ? answer.next : { ...answer.next, values: Object.fromEntries([...data].map(([k, v]) => [k, String(v)])) };
  return { createAdminCoupon: echo, createVendorCoupon: echo, setAdminCouponActive: save, setVendorCouponActive: save };
});
vi.mock("@/lib/admin/actions", () => ({
  createCategory: save, updateCategory: save, deleteCategory: save, hideProduct: save, unhideProduct: save, hideReview: save, unhideReview: save,
  hideLostFoundPost: save, unhideLostFoundPost: save,
}));
vi.mock("@/lib/subscriptions/actions", () => ({
  createPlan: save, updatePlan: save, deletePlan: save, submitBankSlip: save, rejectPayment: save, verifyPayment: save,
}));
vi.mock("@/lib/reviews/actions", () => ({ submitReview: save }));
vi.mock("@/lib/bookings/actions", () => ({
  requestBooking: save, quoteBooking: save, declineBooking: save, markDepositReceived: save, completeBooking: save, acceptQuote: save, cancelBooking: save,
}));
vi.mock("@/lib/orders/actions", () => ({ updateVendorOrder: save, trackOrder: save }));
vi.mock("@/lib/auth/actions", () => ({ signInWithGoogle: save, signInWithPassword: save, signUpWithPassword: save }));
vi.mock("@/lib/auth/password-reset-actions", () => ({ requestPasswordReset: save, resetPassword: save }));
vi.mock("@/lib/lost-found/actions", () => ({ answerReply: save, finishPost: save, updateProof: save }));
vi.mock("@/lib/vendors/actions", () => ({ approveVendorApplication: save, rejectVendorApplication: save, submitVendorApplication: save }));

const { RentalForm, EMPTY_RENTAL } = await import("./rentals/rental-form");
const { CouponForm } = await import("./coupons/coupon-form");
const { CategoryForm } = await import("./admin/category-form");
const { PlanForm } = await import("./subscriptions/plan-form");
const { BankSlipForm } = await import("./subscriptions/bank-slip-form");
const { PaymentReview } = await import("./subscriptions/payment-review");
const { ReviewForm } = await import("./reviews/review-form");
const { BookingRequestForm } = await import("./bookings/booking-request-form");
const { VendorBookingActions } = await import("./bookings/vendor-booking-actions");
const { CustomerBookingActions } = await import("./bookings/customer-booking-actions");
const { VendorOrderActions } = await import("./orders/vendor-order-actions");
const { TrackOrderForm } = await import("./orders/track-order-form");
const { AuthForm } = await import("./auth/auth-form");
const { ForgotPasswordForm, ResetPasswordForm } = await import("./auth/password-reset-forms");
const { ProductModeration } = await import("./admin/product-moderation");
const { ReviewModeration } = await import("./admin/review-moderation");
const { LostFoundModeration } = await import("./admin/lost-found-moderation");
const { ReviewActions } = await import("./vendors/review-actions");
const { ProofForm } = await import("./lost-found/post-actions");

const booking = {
  id: "b", status: "REQUESTED" as const, finalPriceCents: null, depositCents: null, suggestedPriceCents: 100, suggestedDepositCents: 100,
  vendorNote: null, collectDeposit: false, canComplete: false,
};
const plans = ["a", "b"].map((id) => ({ id, name: id, price: "LKR 1", maxProducts: 1, featuredSlots: 0 }));
const forms: [string, React.ReactElement][] = [
  ["rental", <RentalForm key="f" defaults={EMPTY_RENTAL} />],
  ["coupon", <CouponForm key="f" scope="vendor" />],
  ["new category", <CategoryForm key="f" parents={[{ id: "p", name: "Parent" }]} />],
  ["category", <CategoryForm key="f" category={{ id: "c", name: "Old", slug: "old", parentId: null, sortOrder: 0 }} parents={[{ id: "p", name: "Parent" }]} />],
  ["plan", <PlanForm key="f" />],
  ["bank slip", <BankSlipForm key="f" plans={plans} defaultPlanId="a" />],
  ["slip review", <PaymentReview key="f" paymentId="p" />],
  ["product review", <ReviewForm key="f" productId="p" initial={null} />],
  ["booking request", <BookingRequestForm key="f" rental={{ id: "r", dailyPriceCents: 100, quantity: 9 }} minDate="2027-01-01" maxDate="2027-12-31" defaults={{ contactName: "" }} returnTo="/" />],
  ["booking quote and decline", <VendorBookingActions key="f" booking={booking} />],
  ["booking accept", <CustomerBookingActions key="f" bookingNumber="n" quote={{ quotedAt: 1, depositCents: 100, method: null }} canCancel cardAvailable />],
  ["order shipping and cancelling", <VendorOrderActions key="f" id="o" status="CONFIRMED" cod collector={null} />],
  ["order lookup", <TrackOrderForm key="f" />],
  ["sign-in", <AuthForm key="f" mode="sign-in" googleEnabled={false} />],
  ["sign-up", <AuthForm key="f" mode="sign-up" googleEnabled={false} />],
  ["forgotten password", <ForgotPasswordForm key="f" />],
  ["new password", <ResetPasswordForm key="f" />],
  ["product moderation", <ProductModeration key="f" productId="p" hidden={false} />],
  ["review moderation", <ReviewModeration key="f" reviewId="r" hidden={false} />],
  ["Lost & Found moderation", <LostFoundModeration key="f" postId="p" hidden={false} />],
  ["shop application review", <ReviewActions key="f" vendorId="v" />],
  ["private detail", <ProofForm key="f" postId="p" proofDetail="old detail" />],
];

type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
const fields = (form: Element) => [...form.querySelectorAll<Field>("input:not([type=hidden]):not([type=file]), select, textarea")].filter((f) => f.name && !f.disabled);
const shown = (form: Element) =>
  fields(form).map((f) => `${f.name}=${f instanceof HTMLInputElement && /radio|checkbox/.test(f.type) ? `${f.value}:${f.checked}` : f.value}`);

/** Gives every field a value other than the one it starts with. */
function fill(form: Element) {
  for (const f of fields(form)) {
    if (f instanceof HTMLSelectElement) fireEvent.change(f, { target: { value: [...f.options].findLast((o) => !o.disabled)!.value } });
    else if (f.type === "radio" || f.type === "checkbox") fireEvent.click(f);
    else fireEvent.change(f, { target: { value: { date: "2027-02-03", number: "7", email: "a@b.lk" }[f.type] ?? "typed 123" } });
  }
}
// `submit` skips the browser's own checks, like a refusal only the server can give.
const submit = (form: Element) => act(async () => void fireEvent.submit(form));

afterEach(() => {
  cleanup();
  answer.next = { error: "Refused." };
});

describe.each(forms)("%s form", (_, element) => {
  it("keeps every field after two refused saves", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const { container } = render(element);
    const indexes = [...container.querySelectorAll("form")].flatMap((form, i) => (fields(form).length ? [i] : []));
    expect(indexes.length).toBeGreaterThan(0);
    for (const i of indexes) {
      const form = () => container.querySelectorAll("form")[i];
      const before = shown(form());
      fill(form());
      const typed = shown(form());
      expect(typed).not.toEqual(before);
      for (let round = 1; round <= 2; round++) {
        await submit(form());
        expect(screen.getAllByRole("alert")[0]).toHaveTextContent("Refused.");
        expect(shown(form()), `after refusal ${round}`).toEqual(typed);
      }
    }
  });
});

describe("after a successful save", () => {
  it.each([["coupon", <CouponForm key="f" scope="vendor" />], ["category", <CategoryForm key="f" parents={[]} />], ["plan", <PlanForm key="f" />]])(
    "the new %s form is empty again, and a later refusal still keeps what is typed",
    async (_, element) => {
      const { container } = render(element);
      const form = () => container.querySelector("form")!;
      const text = () => within(form()).getAllByRole("textbox")[0];
      answer.next = { error: "Refused." };
      fill(form());
      await submit(form());
      answer.next = { ok: true } as NonNullable<Result>;
      await submit(form());
      expect(text()).toHaveValue("");
      const select = form().querySelector("select");
      if (select?.name === "type") expect([select.value, screen.queryByLabelText("Percent (1–100)")]).toEqual(["PERCENT", expect.anything()]);
      answer.next = { error: "Refused." };
      fill(form());
      const typed = shown(form());
      await submit(form());
      expect(shown(form())).toEqual(typed);
    },
  );
});
