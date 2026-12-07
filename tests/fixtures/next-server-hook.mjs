// proxy.js imports "next/server" without the extension, which plain Node cannot resolve.
export async function resolve(specifier, context, next) {
  return next(
    specifier === "next/server" ? "next/server.js" : specifier,
    context,
  );
}
