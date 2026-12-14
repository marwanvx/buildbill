import { z } from "zod";

// A wrong-typed or null field becomes undefined ("unavailable"), never a crash or a guess.
export const num = z.number().optional().catch(undefined);
export const str = z.string().optional().catch(undefined);
