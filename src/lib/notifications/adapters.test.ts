import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NotConfiguredError, notificationMode, notifyLkNumber, sendEmail, sendSms, textToHtml } from "./adapters";

const sms = { to: "+94771234567", text: "Hello" };
const email = { to: "a@b.lk", subject: "Hi", text: "Line 1\nLine <2>\n\nPara 2" };

function okFetch(body: unknown = { status: "success" }, status = 200) {
  return vi.fn(async () => new Response(JSON.stringify(body), { status }));
}

beforeEach(() => {
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.stubEnv("NOTIFY_LK_USER_ID", "123");
  vi.stubEnv("NOTIFY_LK_API_KEY", "key");
  vi.stubEnv("NOTIFY_LK_SENDER_ID", "NotifyDEMO");
  vi.stubEnv("RESEND_API_KEY", "re_test");
  vi.stubEnv("EMAIL_FROM", "acyncravers.lk <orders@acyncravers.lk>");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("notificationMode", () => {
  it("is live only when explicitly set", () => {
    expect(notificationMode("live")).toBe("live");
    expect(notificationMode(undefined)).toBe("test");
    expect(notificationMode("LIVE")).toBe("test");
  });
});

describe("notifyLkNumber", () => {
  it("converts +94 mobiles and rejects the rest", () => {
    expect(notifyLkNumber("+94771234567")).toBe("94771234567");
    expect(() => notifyLkNumber("+15551234567")).toThrow();
  });
});

describe("sendSms", () => {
  it("only logs in test mode", async () => {
    const fetchImpl = okFetch();
    await sendSms(sms, { mode: "test", fetchImpl });
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(console.info).toHaveBeenCalledWith(expect.stringContaining("SMS to +94771234567: Hello"));
  });

  it("keeps customers' details out of the live site's log", async () => {
    vi.stubEnv("VERCEL_ENV", "production");
    await sendSms(sms, { mode: "test", fetchImpl: okFetch() });
    await sendEmail(email, { mode: "test", fetchImpl: okFetch() });
    const logged = vi.mocked(console.info).mock.calls.flat().join("\n");
    expect(logged).toContain("SMS not sent");
    expect(logged).toContain("Email not sent");
    for (const secret of [sms.to, sms.text, email.to, email.subject, "Line 1"]) expect(logged).not.toContain(secret);
  });

  it("POSTs to Notify.lk in live mode (key in the body, not the URL)", async () => {
    const fetchImpl = okFetch();
    await sendSms(sms, { mode: "live", fetchImpl });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://app.notify.lk/api/v1/send");
    expect(Object.fromEntries(init.body as URLSearchParams)).toEqual({
      user_id: "123",
      api_key: "key",
      sender_id: "NotifyDEMO",
      to: "94771234567",
      message: "Hello",
    });
  });

  it("throws on provider errors and missing config", async () => {
    await expect(sendSms(sms, { mode: "live", fetchImpl: okFetch({ status: "error" }) })).rejects.toThrow(/Notify.lk/);
    await expect(sendSms(sms, { mode: "live", fetchImpl: okFetch({}, 500) })).rejects.toThrow(/500/);
    vi.stubEnv("NOTIFY_LK_API_KEY", "");
    await expect(sendSms(sms, { mode: "live", fetchImpl: okFetch() })).rejects.toBeInstanceOf(NotConfiguredError);
  });
});

describe("sendEmail", () => {
  it("only logs in test mode", async () => {
    const fetchImpl = okFetch({ id: "e1" });
    await sendEmail(email, { mode: "test", fetchImpl });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("sends text + escaped HTML through Resend in live mode", async () => {
    const fetchImpl = okFetch({ id: "e1" });
    await sendEmail(email, { mode: "live", fetchImpl });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.resend.com/emails");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer re_test");
    expect(JSON.parse(init.body as string)).toEqual({
      from: "acyncravers.lk <orders@acyncravers.lk>",
      to: ["a@b.lk"],
      subject: "Hi",
      text: email.text,
      html: "<p>Line 1<br>Line &lt;2&gt;</p>\n<p>Para 2</p>",
    });
  });

  it("throws on provider errors and missing config", async () => {
    await expect(sendEmail(email, { mode: "live", fetchImpl: okFetch({}, 422) })).rejects.toThrow(/422/);
    vi.stubEnv("EMAIL_FROM", "");
    await expect(sendEmail(email, { mode: "live", fetchImpl: okFetch() })).rejects.toBeInstanceOf(NotConfiguredError);
  });
});

describe("textToHtml", () => {
  it("escapes markup", () => {
    expect(textToHtml(`<script>"x"&'y'`)).toBe("<p>&lt;script&gt;&quot;x&quot;&amp;&#39;y&#39;</p>");
  });
});
