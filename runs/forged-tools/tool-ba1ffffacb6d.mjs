export function transformSource(source) {
  if (!source.includes('fastify_legacy')) return { changed: false, source };
  const updated = source.replaceAll('fastify_legacy', 'fastify_vNext');
  return { changed: updated !== source, source: updated };
}
