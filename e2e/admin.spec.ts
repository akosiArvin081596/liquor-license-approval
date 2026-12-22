import { randomUUID } from "node:crypto";

import { expect, test, type Browser, type BrowserContextOptions, type Page } from "@playwright/test";

import { auth } from "../src/lib/auth.ts";
import { prisma } from "../src/lib/db.ts";
import { totp } from "../test/totp.ts";

// Needs DATABASE_URL pointing at a migrated test database. Every user is made up.
const PASSWORD = "test-only-Password-1!";
const INVITEE_PASSWORD = "invitee-test-only-Password-5!";
const tag = randomUUID().slice(0, 8);
const admin = { email: `e2e-t1-admin-${tag}@example.test`, password: PASSWORD };
const staff = { email: `e2e-t1-staff-${tag}@example.test`, password: PASSWORD };
const invitee = { name: `E2E Invitee ${tag}`, email: `e2e-t1-invitee-${tag}@example.test`, password: INVITEE_PASSWORD };
let adminState: BrowserContextOptions["storageState"];
let staffState: BrowserContextOptions["storageState"];
let inviteLink = "";

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  await auth.api.createUser({ body: { email: admin.email, password: PASSWORD, name: `E2E Admin ${tag}`, role: "admin" } });
  await auth.api.createUser({ body: { email: staff.email, password: PASSWORD, name: `E2E Staff ${tag}`, role: "staff" } });
});

test.afterAll(async () => {
  await prisma.$disconnect();
});

// The production server rate-limits password sign-ins (3 per 10 s per client); wait out
// the window it names instead of disabling the limit.
async function submitPassword(page: Page, who: { email: string; password: string }) {
  await page.getByLabel("Email").fill(who.email);
  await page.getByLabel("Password").fill(who.password);
  for (let attempt = 0; attempt < 4; attempt++) {
    const [response] = await Promise.all([
      page.waitForResponse((r) => r.url().endsWith("/api/auth/sign-in/email")),
      page.getByRole("button", { name: "Sign in" }).click(),
    ]);
    if (response.status() !== 429) return response.status();
    await page.waitForTimeout(Number(response.headers()["x-retry-after"] ?? "10") * 1000 + 250);
  }
  throw new Error("Password sign-in stayed rate-limited");
}

/** Signs in a user who has not enrolled yet, enrolls TOTP, and returns the secret. */
async function signInAndEnroll(page: Page, who: { email: string; password: string }) {
  await page.goto("/sign-in");
  expect(await submitPassword(page, who)).toBe(200);
  await expect(page).toHaveURL(/\/two-factor\/setup$/);
  await page.getByLabel("Confirm your password").fill(who.password);
  await page.getByRole("button", { name: "Continue" }).click();
  const secret = (await page.getByTestId("totp-secret").textContent())?.trim() ?? "";
  expect(secret).toMatch(/^[A-Z2-7]+=*$/);
  await page.getByLabel("6-digit code from the app").fill(totp(secret));
  await page.getByRole("button", { name: "Turn on two-factor" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "New approvals" })).toBeVisible();
  return secret;
}

async function adminPage(browser: Browser, width = 1280) {
  const context = await browser.newContext({ storageState: adminState, viewport: { width, height: 900 } });
  const page = await context.newPage();
  await page.goto("/admin/users");
  await expect(page.getByRole("heading", { level: 1, name: "Users" })).toBeVisible();
  return { context, page };
}

async function manage(page: Page, name: string) {
  await page.getByRole("button", { name: `Manage ${name}` }).click();
  return page.getByRole("dialog");
}

test("the admin and the staff user enroll", async ({ browser }) => {
  for (const [who, save] of [
    [admin, (s: typeof adminState) => (adminState = s)],
    [staff, (s: typeof staffState) => (staffState = s)],
  ] as const) {
    const context = await browser.newContext();
    const page = await context.newPage();
    await signInAndEnroll(page, who);
    save(await context.storageState());
    await context.close();
  }
});

test("an admin invites a user, who sets a password from the link and enrolls TOTP", async ({ browser }) => {
  const { context, page } = await adminPage(browser);
  await page.getByRole("button", { name: "Invite user" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name").fill(invitee.name);
  await dialog.getByLabel("Email").fill(invitee.email);
  await dialog.getByLabel("Role").selectOption("staff");
  await dialog.getByRole("button", { name: "Create invite link" }).click();
  await expect(page.getByRole("dialog", { name: `Set-password link for ${invitee.name}` })).toBeVisible();
  inviteLink = await page.getByRole("textbox", { name: "Link" }).inputValue();
  expect(inviteLink).toMatch(/\/sign-in\/set-password#token=[A-Za-z0-9_-]+$/);
  await page.keyboard.press("Escape");
  const row = page.getByRole("row", { name: new RegExp(invitee.name) });
  await expect(row.getByText("Invited").filter({ visible: true })).toBeVisible();
  await context.close();

  const inviteeContext = await browser.newContext();
  const inviteePage = await inviteeContext.newPage();
  await inviteePage.goto(inviteLink);
  await expect(inviteePage.getByRole("heading", { name: "Set your password" })).toBeVisible();
  // The token leaves the address bar once read.
  await expect(inviteePage).toHaveURL(/\/sign-in\/set-password$/);
  await inviteePage.getByLabel("New password").fill(INVITEE_PASSWORD);
  await inviteePage.getByLabel("Repeat the password").fill(INVITEE_PASSWORD);
  await inviteePage.getByRole("button", { name: "Set password" }).click();
  await expect(inviteePage.getByRole("heading", { name: "Password set" })).toBeVisible();
  await inviteePage.getByRole("link", { name: "Go to sign in" }).click();
  await signInAndEnroll(inviteePage, invitee);
  await inviteeContext.close();
});

test("a used invite link shows the not-valid message", async ({ page }) => {
  await page.goto(inviteLink);
  await expect(page.getByRole("heading", { name: "Link not valid" })).toBeVisible();
  await expect(page.getByLabel("New password")).toHaveCount(0);
});

test("an admin changes a role, deactivates, reactivates and resets two-factor", async ({ browser }) => {
  const { context, page } = await adminPage(browser);
  const row = () => page.getByRole("row", { name: new RegExp(invitee.name) });
  // Badges exist twice per row (columns, and under the name on small screens); one shows.
  const shown = (text: string) => row().getByText(text, { exact: true }).filter({ visible: true });

  let dialog = await manage(page, invitee.name);
  await dialog.getByLabel("Role").selectOption("admin");
  await dialog.getByRole("button", { name: "Save role" }).click();
  await expect(dialog).toBeHidden();
  await expect(shown("admin")).toBeVisible();

  dialog = await manage(page, invitee.name);
  await dialog.getByRole("button", { name: "Deactivate" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Deactivate" }).click();
  await expect(shown("Deactivated")).toBeVisible();

  const signInContext = await browser.newContext();
  const signInPage = await signInContext.newPage();
  await signInPage.goto("/sign-in");
  expect(await submitPassword(signInPage, invitee)).toBe(403);
  await expect(signInPage.getByText("Email or password is incorrect.")).toBeVisible();

  dialog = await manage(page, invitee.name);
  await dialog.getByRole("button", { name: "Reactivate" }).click();
  await expect(shown("Active")).toBeVisible();

  dialog = await manage(page, invitee.name);
  await dialog.getByRole("button", { name: "Reset two-factor" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Reset two-factor" }).click();
  await expect(dialog).toBeHidden();
  await expect(shown("Off")).toBeVisible();

  // After the reset, the next sign-in goes straight to enrollment again.
  await signInPage.goto("/sign-in");
  expect(await submitPassword(signInPage, invitee)).toBe(200);
  await expect(signInPage).toHaveURL(/\/two-factor\/setup$/);
  await signInContext.close();
  await context.close();
});

for (const width of [1280, 390]) {
  test(`at ${width}px a staff user sees no Users link and gets a 404 at /admin/users (L6)`, async ({ browser }) => {
    const context = await browser.newContext({ storageState: staffState, viewport: { width, height: 900 } });
    const page = await context.newPage();
    await page.goto("/");
    const nav = page.getByRole("navigation", { name: "Main" });
    await expect(nav.getByRole("link", { name: "New approvals", exact: true })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Users", exact: true })).toHaveCount(0);
    const response = await page.goto("/admin/users");
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("button", { name: "Invite user" })).toHaveCount(0);
    await context.close();
  });

  test(`at ${width}px the users page works for an admin`, async ({ browser }) => {
    const { context, page } = await adminPage(browser, width);
    await expect(page.getByRole("button", { name: "Invite user" })).toBeVisible();
    await expect(page.getByRole("row", { name: new RegExp(invitee.name) })).toBeVisible();
    await page.screenshot({ path: `test-results/admin-users-${width}.png` });
    await page.getByRole("button", { name: `Manage ${invitee.name}` }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await dialog.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
    await page.screenshot({ path: `test-results/admin-users-manage-${width}.png` });
    await context.close();
  });
}
