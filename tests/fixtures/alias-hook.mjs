// Test-only resolve hook: maps the "@/" path alias to src/ so src .ts modules load under node --test.
export async function resolve(specifier, context, next) {
  if (specifier.startsWith("@/")) {
    const target = new URL(
      `../../src/${specifier.slice(2)}.ts`,
      import.meta.url,
    ).href;
    return next(target, context);
  }
  return next(specifier, context);
}
