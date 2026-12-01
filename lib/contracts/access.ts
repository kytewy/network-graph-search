/** What the login form sends. Safe to import in the browser. */
import { z } from 'zod';

export const loginRequestSchema = z.object({ password: z.string().min(1).max(200) });

export type LoginRequest = z.infer<typeof loginRequestSchema>;
