export function transformSource(source) {
  if (!source.includes('next_legacy')) return { changed: false, source };
  const updated = source.replaceAll('next_legacy', 'next_vNext');
  return { changed: updated !== source, source: updated };
}
