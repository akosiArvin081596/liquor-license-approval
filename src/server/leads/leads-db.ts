import type { Prisma, PrismaClient } from "@/generated/prisma/client";

/** The app client or a transaction: queries take it as a parameter so tests can roll back. */
export type LeadsDb = PrismaClient | Prisma.TransactionClient;
