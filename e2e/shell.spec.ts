import { randomUUID } from "node:crypto";

import { expect, test, type BrowserContextOptions, type Page } from "@playwright/test";

import { auth } from "../src/lib/auth.ts";
import { prisma } from "../src/lib/db.ts";
import { totp } from "../test/totp.ts";

// Needs DATABASE_URL pointing at a migrated test database. The admin is made up.
const PASSWORD = "test-only-Password-1!";
const admin = { email: `e2e-admin-${randomUUID()}@example.test`, secret: "", backupCode: "" };
let signedIn: BrowserContextOptions["storageState"];

const NAV = [
  { label: "New approvals", path: "/", heading: "New approvals" },
  { label: "Search", path: "/search", heading: "Search" },
  { label: "Pending", path: "/pending", heading: "Pending applications" },
  { label: "Users", path: "/admin/users", heading: "Users" },
];

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  await auth.api.createUser({ body: { email: admin.email, password: PASSWORD, name: "E2E Admin", role: "admin" } });
});

test.afterAll(async () => {
  await prisma.$disconnect();
});

// The production server rate-limits password sign-ins (3 per 10 s per client); the suite signs
// in more often than that, so it waits out the window the server names instead of disabling it.
async function signInWithPassword(page: Page) {
  await page.getByLabel("Email").fill(admin.email);
  await page.getByLabel("Password").fill(PASSWORD);
  for (let attempt = 0; attempt < 3; attempt++) {
    const [response] = await Promise.all([
      page.waitForResponse((r) => r.url().endsWith("/api/auth/sign-in/email")),
      page.getByRole("button", { name: "Sign in" }).click(),
    ]);
    if (response.status() !== 429) return;
    await page.waitForTimeout(Number(response.headers()["x-retry-after"] ?? "10") * 1000 + 250);
  }
  throw new Error("Password sign-in stayed rate-limited");
}

test("a signed-out visit redirects to sign-in and keeps the target", async ({ page }) => {
  await page.goto("/search");
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fsearch$/);
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
});

test("there is no public sign-up page or link", async ({ page }) => {
  await page.goto("/sign-up");
  await expect(page).toHaveURL(/\/sign-in/);
  await expect(page.getByText(/sign up|create (an )?account|register/i)).toHaveCount(0);
});

test("first sign-in requires TOTP enrollment before the shell", async ({ page }) => {
  await page.goto("/sign-in");
  await signInWithPassword(page);
  await expect(page).toHaveURL(/\/two-factor\/setup$/);

  // The shell stays closed until enrollment is done.
  await page.goto("/search");
  await expect(page).toHaveURL(/\/two-factor\/setup$/);

  await page.getByLabel("Confirm your password").fill(PASSWORD);
  await page.getByRole("button", { name: "Continue" }).click();
  admin.secret = (await page.getByTestId("totp-secret").textContent())?.trim() ?? "";
  expect(admin.secret).toMatch(/^[A-Z2-7]+=*$/);
  admin.backupCode = (await page.getByRole("listitem").first().textContent())?.trim() ?? "";
  expect(admin.backupCode).not.toBe("");
  await page.getByLabel("6-digit code from the app").fill(totp(admin.secret));
  await page.getByRole("button", { name: "Turn on two-factor" }).click();

  await expect(page.getByRole("heading", { level: 1, name: "New approvals" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible();
});

test("an enrolled admin signs in with a TOTP code and reaches the target", async ({ page }) => {
  await page.goto("/pending");
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fpending$/);
  await signInWithPassword(page);
  await expect(page.getByRole("heading", { name: "Two-factor code" })).toBeVisible();

  await page.getByLabel("Code").fill("000000");
  await page.getByRole("button", { name: "Verify" }).click();
  await expect(page.getByRole("alert")).toBeVisible();

  await page.getByLabel("Code").fill(totp(admin.secret));
  await page.getByRole("button", { name: "Verify" }).click();
  await expect(page).toHaveURL(/\/pending$/);
  await expect(page.getByRole("heading", { level: 1, name: "Pending applications" })).toBeVisible();
  signedIn = await page.context().storageState();
});

test("a backup code signs in once and is then spent", async ({ browser }) => {
  for (const attempt of ["first", "reuse"] as const) {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto("/sign-in");
    await signInWithPassword(page);
    await page.getByRole("button", { name: "Use a backup code instead" }).click();
    await page.getByLabel("Code").fill(admin.backupCode);
    await page.getByRole("button", { name: "Verify" }).click();
    if (attempt === "first") {
      await expect(page.getByRole("heading", { level: 1, name: "New approvals" })).toBeVisible();
    } else {
      await expect(page.getByRole("alert")).toBeVisible();
      await expect(page).toHaveURL(/\/sign-in/);
    }
    await context.close();
  }
});

for (const width of [1280, 390]) {
  test(`every nav link resolves at ${width}px`, async ({ browser }) => {
    const context = await browser.newContext({ storageState: signedIn, viewport: { width, height: 900 } });
    const page = await context.newPage();
    await page.goto("/");
    const nav = page.getByRole("navigation", { name: "Main" });
    for (const item of NAV) {
      await nav.getByRole("link", { name: item.label, exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`${item.path === "/" ? "/$" : `${item.path}$`}`));
      await expect(page.getByRole("heading", { level: 1, name: item.heading })).toBeVisible();
      await expect(nav.getByRole("link", { name: item.label, exact: true })).toHaveAttribute("aria-current", "page");
    }
    await context.close();
  });
}

test("the old tracker routes are gone for a signed-in admin", async ({ browser }) => {
  const context = await browser.newContext({ storageState: signedIn });
  const page = await context.newPage();
  for (const path of ["/applications", "/applications/example-id", "/deadlines"]) {
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(404);
  }
  await context.close();
});
