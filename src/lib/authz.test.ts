import { beforeEach, describe, expect, it, vi } from "vitest";

const getSession = vi.fn();
vi.mock("@/lib/session", () => ({ getSession: () => getSession() }));

const { AuthzError, getAuthState, requireRole, requireUser, requireWriter } = await import("@/lib/authz");

type TestUser = { id: string; role: string | null; twoFactorEnabled: boolean | null; banned?: boolean | null };
const session = (user: TestUser) => ({ user, session: { id: "s1", userId: user.id } });

const admin = session({ id: "u-admin", role: "admin", twoFactorEnabled: true });
const staff = session({ id: "u-staff", role: "staff", twoFactorEnabled: true });
const counsel = session({ id: "u-counsel", role: "counsel", twoFactorEnabled: true });
const staffNo2fa = session({ id: "u-new", role: "staff", twoFactorEnabled: false });
const noRole = session({ id: "u-norole", role: null, twoFactorEnabled: true });
const bannedStaff = session({ id: "u-banned", role: "staff", twoFactorEnabled: true, banned: true });

async function expectRefused(p: Promise<unknown>, status: 401 | 403, code?: string) {
  const err = await p.then(
    () => null,
    (e: unknown) => e,
  );
  expect(err).toBeInstanceOf(AuthzError);
  expect((err as InstanceType<typeof AuthzError>).status).toBe(status);
  if (code) expect((err as InstanceType<typeof AuthzError>).code).toBe(code);
}

beforeEach(() => getSession.mockReset());

describe("anonymous", () => {
  it("is refused by every guard with 401", async () => {
    getSession.mockResolvedValue(null);
    await expectRefused(requireUser(), 401, "unauthenticated");
    await expectRefused(requireWriter(), 401);
    await expectRefused(requireRole("admin"), 401);
    await expectRefused(requireRole("staff", "counsel"), 401);
  });
});

describe("two-factor is required", () => {
  it("a session whose user has not enrolled TOTP is refused everywhere", async () => {
    getSession.mockResolvedValue(staffNo2fa);
    await expectRefused(requireUser(), 403, "needs_2fa");
    await expectRefused(requireWriter(), 403);
    await expectRefused(requireRole("staff"), 403);
  });

  it("getAuthState reports needs_2fa so the shell can route to enrollment", () => {
    expect(getAuthState(null)).toBe("anonymous");
    expect(getAuthState(staffNo2fa)).toBe("needs_2fa");
    expect(getAuthState(staff)).toBe("ok");
  });
});

describe("roles", () => {
  it("counsel is read-only: allowed as a user, refused by requireWriter", async () => {
    getSession.mockResolvedValue(counsel);
    await expect(requireUser()).resolves.toMatchObject({ id: "u-counsel", role: "counsel" });
    await expectRefused(requireWriter(), 403);
  });

  it("staff can write but is refused by requireRole('admin')", async () => {
    getSession.mockResolvedValue(staff);
    await expect(requireWriter()).resolves.toMatchObject({ role: "staff" });
    await expectRefused(requireRole("admin"), 403, "forbidden");
  });

  it("admin passes every guard", async () => {
    getSession.mockResolvedValue(admin);
    await expect(requireUser()).resolves.toMatchObject({ role: "admin" });
    await expect(requireWriter()).resolves.toMatchObject({ role: "admin" });
    await expect(requireRole("admin")).resolves.toMatchObject({ role: "admin" });
  });

  it("a user with no role or an unknown role is refused", async () => {
    getSession.mockResolvedValue(noRole);
    await expectRefused(requireUser(), 403);
    getSession.mockResolvedValue(session({ id: "u-x", role: "owner", twoFactorEnabled: true }));
    await expectRefused(requireUser(), 403);
  });

  it("a banned user is refused", async () => {
    getSession.mockResolvedValue(bannedStaff);
    await expectRefused(requireUser(), 403);
  });
});
