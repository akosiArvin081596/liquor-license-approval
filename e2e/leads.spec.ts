import { randomUUID } from "node:crypto";

import { expect, test, type Browser, type BrowserContextOptions, type Page } from "@playwright/test";

import { auth } from "../src/lib/auth.ts";
import { prisma } from "../src/lib/db.ts";
import { TEXAS_TIME_ZONE } from "../src/server/leads/window.ts";
import { secretFromTotpUri, totp } from "../test/totp.ts";
import { createLeadFixtures, removeLeadFixtures, type LeadFixtures } from "./fixtures/leads.ts";

// Needs DATABASE_URL pointing at a migrated test database. The admin and every lead are made up.
// The database is shared with other specs and seeds, so assertions only look at this run's rows.
const PASSWORD = "test-only-Password-1!";
const leadsAdmin = { email: `e2e-leads-admin-${randomUUID()}@example.test` };
let signedIn: BrowserContextOptions["storageState"];
let fx: LeadFixtures;

test.describe.configure({ mode: "serial" });

/** Cookies from Set-Cookie headers, merged by name (a later value wins). */
function mergeCookies(jar: Map<string, string>, headers: Headers) {
  for (const line of headers.getSetCookie()) {
    const [pair] = line.split(";");
    const at = pair.indexOf("=");
    jar.set(pair.slice(0, at).trim(), pair.slice(at + 1).trim());
  }
}

/**
 * Signs in and enrols TOTP in this process through `auth.api`, not over HTTP. The sign-in and
 * TOTP walk-through is shell.spec.ts's to test; doing it here again would spend the server's
 * two-factor rate limit just before shell.spec.ts runs, and make its TOTP test fail.
 */
async function leadsSpecSignedInState(): Promise<BrowserContextOptions["storageState"]> {
  const jar = new Map<string, string>();
  const cookieHeader = () => new Headers({ cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; ") });
  const signIn = await auth.api.signInEmail({
    body: { email: leadsAdmin.email, password: PASSWORD },
    returnHeaders: true,
  });
  mergeCookies(jar, signIn.headers);
  const enrol = await auth.api.enableTwoFactor({ body: { password: PASSWORD }, headers: cookieHeader() });
  if (enrol.method !== "totp") throw new Error("Expected TOTP enrolment");
  const verified = await auth.api.verifyTOTP({
    body: { code: totp(secretFromTotpUri(enrol.totpURI)) },
    headers: cookieHeader(),
    returnHeaders: true,
  });
  mergeCookies(jar, verified.headers);
  const { hostname } = new URL(test.info().project.use.baseURL ?? "http://localhost");
  return {
    cookies: [...jar].map(([name, value]) => ({
      name,
      value,
      domain: hostname,
      path: "/",
      expires: -1,
      httpOnly: true,
      secure: false,
      sameSite: "Lax" as const,
    })),
    origins: [],
  };
}

test.beforeAll(async () => {
  fx = await createLeadFixtures(prisma);
  await auth.api.createUser({
    body: { email: leadsAdmin.email, password: PASSWORD, name: "E2E Leads Admin", role: "admin" },
  });
  signedIn = await leadsSpecSignedInState();
});

test("the signed-in state reaches the app", async ({ browser }) => {
  const { context, page } = await signedInPage(browser);
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "New approvals" })).toBeVisible();
  await context.close();
});

test.afterAll(async () => {
  await removeLeadFixtures(prisma, fx);
  await prisma.$disconnect();
});

async function signedInPage(browser: Browser, width = 1280) {
  const context = await browser.newContext({ storageState: signedIn, viewport: { width, height: 900 } });
  return { context, page: await context.newPage() };
}

/** This run's rows on the page, by fixture label, in page order. */
async function listed(page: Page, testId = "lead-row"): Promise<string[]> {
  const texts = await page.getByTestId(testId).filter({ hasText: fx.token }).allInnerTexts();
  const all = { ...fx.licenses, ...fx.pending };
  return texts.map((text) => Object.values(all).find((f) => text.includes(f.tradeName))?.label ?? "unknown");
}

function asOfText() {
  const date = new Intl.DateTimeFormat("en-US", {
    timeZone: TEXAS_TIME_ZONE,
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(fx.asOf);
  return `Source: TABC, as of ${date}`;
}

test("New approvals lists the last 30 days in Harris and Montgomery, distributors first", async ({ browser }) => {
  const { context, page } = await signedInPage(browser);
  await page.goto("/");
  await expect(page.getByTestId("source-line")).toHaveText(asOfText());
  await expect(page.getByRole("link", { name: "Harris and Montgomery" })).toHaveAttribute("aria-current", "page");
  expect(await listed(page)).toEqual(["distHarris", "barMontgomery", "storeHarris", "firstDay"]);
  // Owner names show under the trade name; no phone or email column exists.
  await expect(page.getByText(fx.licenses.distHarris.owner).first()).toBeVisible();
  await expect(page.getByRole("columnheader", { name: /phone|email/i })).toHaveCount(0);
  await context.close();
});

test("the Statewide switch adds other counties", async ({ browser }) => {
  const { context, page } = await signedInPage(browser);
  await page.goto("/");
  await page.getByRole("link", { name: "Statewide" }).click();
  await expect(page).toHaveURL(/\/\?county=statewide$/);
  expect(await listed(page)).toEqual(["distHarris", "barMontgomery", "storeHarris", "firstDay", "barBrazos"]);
  await context.close();
});

test("Search filters by ZIP, and the filters stay in the URL", async ({ browser }) => {
  const { context, page } = await signedInPage(browser);
  await page.goto("/search");
  await page.getByLabel("ZIP code").fill("77380");
  await page.getByLabel("Trade name or owner").fill(fx.token);
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page).toHaveURL(/zip5=77380/);
  expect(await listed(page)).toEqual(["barMontgomery"]);
  await page.reload();
  await expect(page.getByLabel("ZIP code")).toHaveValue("77380");
  expect(await listed(page)).toEqual(["barMontgomery"]);
  await context.close();
});

test("Search filters by city, county, category, window and owner name", async ({ browser }) => {
  const { context, page } = await signedInPage(browser);
  const search = (query: string) => page.goto(`/search?name=${encodeURIComponent(fx.token)}&${query}`);

  await page.goto("/search");
  await page.getByLabel("County").selectOption("statewide");
  await page.getByLabel("City").fill("college");
  await page.getByLabel("Trade name or owner").fill(fx.token);
  await page.getByRole("button", { name: "Search" }).click();
  expect(await listed(page)).toEqual(["barBrazos"]);

  await search("county=Brazos");
  expect(await listed(page)).toEqual(["barBrazos"]);

  await page.goto(`/search?name=${encodeURIComponent(fx.token)}`);
  await page.getByLabel("Liquor / package store").check();
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page).toHaveURL(/categories=package_store/);
  expect(await listed(page)).toEqual(["storeHarris"]);

  await search("windowDays=90");
  expect(await listed(page)).toEqual(["distHarris", "barMontgomery", "storeHarris", "firstDay", "dayBefore"]);

  await page.goto(`/search?name=${encodeURIComponent(`casey example ${fx.token}`)}`);
  expect(await listed(page)).toEqual(["barMontgomery"]);
  await context.close();
});

test("an invalid ZIP is refused with a message and no results", async ({ browser }) => {
  const { context, page } = await signedInPage(browser);
  await page.goto("/search?zip5=7738");
  await expect(page.getByText("Enter a 5-digit ZIP")).toBeVisible();
  await expect(page.getByTestId("lead-row")).toHaveCount(0);
  await context.close();
});

test("Pending lists pending applications with their status, distributors first", async ({ browser }) => {
  const { context, page } = await signedInPage(browser);
  await page.goto("/pending");
  await expect(page.getByTestId("source-line")).toHaveText(asOfText());
  expect(await listed(page)).toEqual(["pendingDist", "pendingBar"]);
  const distRow = page.getByTestId("lead-row").filter({ hasText: fx.pending.pendingDist.tradeName });
  await expect(distRow.getByText("In Review")).toBeVisible();
  await page.goto(`/pending?county=Montgomery&name=${encodeURIComponent(fx.token)}`);
  expect(await listed(page)).toEqual(["pendingBar"]);
  await context.close();
});

test("at 390 px the lists are cards", async ({ browser }) => {
  const { context, page } = await signedInPage(browser, 390);
  await page.goto("/");
  await expect(page.getByTestId("lead-row").first()).toBeHidden();
  const cards = await listed(page, "lead-card");
  expect(cards).toEqual(["distHarris", "barMontgomery", "storeHarris", "firstDay"]);
  await context.close();
});

test("a signed-out visit to a search goes to sign-in and keeps the target", async ({ page }) => {
  await page.goto("/search?zip5=77002");
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fsearch%3Fzip5%3D77002$/);
});
