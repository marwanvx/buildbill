import { z } from "zod";

// A wrong-typed or null field becomes undefined ("unavailable"), never a crash or a guess.
export const num = z.number().optional().catch(undefined);
export const str = z.string().optional().catch(undefined);

// Unknown keys survive parsing but are dropped from the type, so tsc rejects reads of unregistered fields.
export type Known<T> = T extends string
  ? T
  : T extends object
    ? { [K in keyof T as string extends K ? never : number extends K ? never : K]: Known<T[K]> }
    : T;
