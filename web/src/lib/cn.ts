import clsx, { type ClassValue } from 'clsx';

/** Joins class names (falsy values are ignored). */
export const cn = (...args: ClassValue[]) => clsx(...args);
