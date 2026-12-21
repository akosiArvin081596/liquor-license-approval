import { adminClient, twoFactorClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

import { ac, roles } from "./permissions.ts";

// Same-origin client: the browser talks to /api/auth on this app.
export const authClient = createAuthClient({
  plugins: [twoFactorClient(), adminClient({ ac, roles })],
});
