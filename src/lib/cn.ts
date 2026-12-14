/** Joins class names, skipping empty values (a dependency-free stand-in for shadcn's `cn`). */
export function cn(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(' ')
}
