import type { BookCandidate } from '../domain/book.js';
import { isObject, positiveInt, text } from '../domain/guard.js';
import type { SearchField } from './http.js';

export function openLibrarySearchUrl(
  field: SearchField,
  query: string,
): string {
  const url = new URL('https://openlibrary.org/search.json');
  url.search = new URLSearchParams({
    [field]: query,
    fields: 'title,author_name,cover_i',
    limit: '10',
  }).toString();
  return url.href;
}

export function parseOpenLibrary(body: string): BookCandidate[] {
  let data: unknown;
  try {
    data = JSON.parse(body);
  } catch {
    return [];
  }
  if (!isObject(data) || !Array.isArray(data.docs)) return [];
  return data.docs.slice(0, 10).flatMap((doc): BookCandidate[] => {
    if (!isObject(doc)) return [];
    const title = text(doc.title);
    if (!title) return [];
    const book: BookCandidate = {
      title,
      authors: Array.isArray(doc.author_name)
        ? doc.author_name.flatMap((name) => text(name) ?? [])
        : [],
      source: 'openlibrary',
    };
    const cover = positiveInt(doc.cover_i);
    if (cover)
      book.coverUrl = `https://covers.openlibrary.org/b/id/${cover}-M.jpg`;
    return [book];
  });
}
