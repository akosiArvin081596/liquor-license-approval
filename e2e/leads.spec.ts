import { randomUUID } from "node:crypto";

import { expect, test, type Browser, type BrowserContextOptions, type Page } from "@playwright/test";

import { auth } from "../src/lib/auth.ts";
import { prisma } from "../src/lib/db.ts";
import { permitKeyForLicense } from "../src/server/import/comptroller/map.ts";
import { TEXAS_TIME_ZONE } from "../src/server/leads/window.ts";
import { secretFromTotpUri, totp } from "../test/totp.ts";
import { createLeadFixtures, FIXTURE_STREET, removeLeadFixtures, type LeadFixtures } from "./fixtures/leads.ts";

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

test("a row opens its licence detail view, with the Phase A sections and no contact data", async ({ browser }) => {
  const { context, page } = await signedInPage(browser);
  const dist = fx.licenses.distHarris;
  const listUrl = `/search?categories=distributor&name=${encodeURIComponent(fx.token)}`;
  await page.goto(listUrl);
  await page.getByRole("link", { name: dist.tradeName }).click();
  await expect(page).toHaveURL(new RegExp(`/search/license/${dist.id}\\?back=`));
  await expect(page).toHaveTitle(/^License/);
  await expect(page.getByRole("heading", { level: 1, name: dist.tradeName })).toBeVisible();
  for (const section of ["Who", "What they hold", "When", "Where", "Source"]) {
    await expect(page.getByRole("heading", { level: 2, name: section, exact: true })).toBeVisible();
  }
  await expect(page.getByText(dist.owner)).toBeVisible();
  await expect(page.getByText("General Distributor's License")).toBeVisible();
  await expect(page.getByText(/^New · first issued/)).toBeVisible();
  await expect(page.getByTestId("record-number")).toHaveText(dist.key!);

  const map = page.getByRole("link", { name: "Open the premises address in Google Maps" });
  await expect(map).toHaveAttribute(
    "href",
    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${FIXTURE_STREET}, Houston, TX 77002-0000`)}`,
  );
  await expect(map).toHaveAttribute("rel", "noopener noreferrer");
  await expect(page.getByRole("link", { name: "Search this number on TABC's Public Inquiry" })).toHaveAttribute(
    "href",
    "https://apps.tabc.texas.gov/publicinquiry/",
  );
  await expect(page.getByRole("link", { name: /TABC License Information on the Texas Open Data Portal/ })).toHaveAttribute(
    "href",
    "https://data.texas.gov/dataset/TABC-License-Information/7hf9-qc9f",
  );
  // Phase A shows no phone, email, contacts or business profile, not even as a placeholder.
  await expect(page.getByText(/phone|e-?mail|contacts|what they do/i)).toHaveCount(0);

  await page.getByRole("link", { name: "Back to results" }).click();
  await expect(page).toHaveURL(new RegExp(`${listUrl.replace(/[?]/g, "\\?")}$`));
  await context.close();
});

test("the detail view shows Comptroller facts for a matched licence and none for others (C1a)", async ({ browser }) => {
  const bar = fx.licenses.barMontgomery;
  // Made-up Comptroller rows for this run's MB fixture only, removed again below.
  const permitNumber = permitKeyForLicense(bar.licenseType, bar.key!);
  const taxpayerNumber = `3${String(Date.now()).slice(-10)}`;
  await prisma.mixedBeverageReceipt.create({
    data: { permitNumber, taxpayerNumber, obligationMonth: new Date(Date.UTC(2026, 9, 31)), totalReceipts: "48210.5", liquorReceipts: "30000" },
  });
  await prisma.franchiseTaxpayer.create({
    data: { taxpayerNumber, organizationType: "CL", sosFileNumber: "0800000077", naicsCode: "722410" },
  });
  try {
    for (const width of [1280, 390]) {
      const { context, page } = await signedInPage(browser, width);
      await page.goto(`/search/license/${bar.id}`);
      await expect(page.getByRole("heading", { level: 2, name: "Official business facts" })).toBeVisible();
      await expect(page.getByText("$48,210.50 in October 2026")).toBeVisible();
      await expect(page.getByText("0800000077")).toBeVisible();
      await expect(page.getByText(taxpayerNumber)).toHaveCount(0);
      await page.screenshot({ path: test.info().outputPath(`c1a-matched-${width}.png`), fullPage: true });

      await page.goto(`/search/license/${fx.licenses.distHarris.id}`);
      await expect(page.getByText("No public record found.")).toBeVisible();
      await page.screenshot({ path: test.info().outputPath(`c1a-unmatched-${width}.png`), fullPage: true });

      await page.goto(`/search/application/${fx.pending.pendingDist.id}`);
      await expect(page.getByText("Pending applications have no permit yet.")).toBeVisible();
      await context.close();
    }
  } finally {
    await prisma.mixedBeverageReceipt.deleteMany({ where: { permitNumber } });
    await prisma.franchiseTaxpayer.deleteMany({ where: { taxpayerNumber } });
  }
});

test("a pending row opens its application detail view", async ({ browser }) => {
  const { context, page } = await signedInPage(browser);
  const app = fx.pending.pendingDist;
  await page.goto("/pending");
  await page.getByRole("link", { name: app.tradeName }).click();
  await expect(page).toHaveURL(new RegExp(`/search/application/${app.id}\\?back=%2Fpending$`));
  await expect(page.getByRole("heading", { level: 1, name: app.tradeName })).toBeVisible();
  await expect(page.getByText("In Review").first()).toBeVisible();
  await expect(page.getByTestId("record-number")).toHaveText(app.key!);
  await expect(page.getByRole("link", { name: /Pending Original New Primary and Subordinate License Applications/ })).toHaveAttribute(
    "href",
    "https://data.texas.gov/dataset/Pending-Original-New-Primary-and-Subordinate-Licen/mxm5-tdpj",
  );
  await page.getByRole("link", { name: "Back to results" }).click();
  await expect(page).toHaveURL(/\/pending$/);
  await context.close();
});

test("at 390 px a tap anywhere on a card opens the record", async ({ browser }) => {
  const { context, page } = await signedInPage(browser, 390);
  const bar = fx.licenses.barMontgomery;
  await page.goto("/");
  // The card itself, not the name: its link covers the whole card.
  await page.getByTestId("lead-card").filter({ hasText: bar.tradeName }).click({ position: { x: 24, y: 100 } });
  await expect(page).toHaveURL(new RegExp(`/search/license/${bar.id}`));
  await expect(page.getByRole("heading", { level: 1, name: bar.tradeName })).toBeVisible();
  await context.close();
});

test("removed and unknown records are not found, and an off-site back link is ignored", async ({ browser }) => {
  const { context, page } = await signedInPage(browser);
  for (const path of [
    `/search/license/${fx.licenses.removed.id}`,
    `/search/application/${fx.pending.pendingRemoved.id}`,
    "/search/license/no-such-record",
  ]) {
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(404);
  }
  await page.goto(`/search/license/${fx.licenses.distHarris.id}?back=${encodeURIComponent("https://example.com/search")}`);
  await expect(page.getByRole("link", { name: "Back to results" })).toHaveAttribute("href", "/search");
  await context.close();
});

test("a signed-out visit to a detail view goes to sign-in", async ({ page }) => {
  await page.goto(`/search/license/${fx.licenses.distHarris.id}`);
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fsearch%2Flicense%2F/);
});
