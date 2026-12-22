export function transformSource(source) {
  if (!source.includes('axios_legacy')) return { changed: false, source };
  const updated = source.replaceAll('axios_legacy', 'axios_vNext');
  return { changed: updated !== source, source: updated };
}
