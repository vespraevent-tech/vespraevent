export async function resolve(spec, ctx, next) {
  if (spec === './_blobs.mjs') return { url: new URL('./faux-blobs.mjs', import.meta.url).href, shortCircuit: true };
  return next(spec, ctx);
}
