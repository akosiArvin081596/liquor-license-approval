import { z } from "zod";

import { roleSchema } from "../../lib/domain.ts";

export const userIdSchema = z.string().trim().min(1).max(100);

export const inviteSchema = z.object({
  name: z.string().trim().min(1, "Enter a name").max(100),
  email: z
    .email("Enter a valid email")
    .max(254)
    .transform((email) => email.toLowerCase()),
  role: roleSchema,
});

export type InviteInput = z.infer<typeof inviteSchema>;
