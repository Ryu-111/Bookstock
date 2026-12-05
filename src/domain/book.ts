export type Format = 'paper' | 'ebook' | 'audiobook';
export type Status = 'want' | 'stacked' | 'reading' | 'finished' | 'dropped';
export type BookSource =
  | 'rakuten'
  | 'openbd'
  | 'ndl'
  | 'google'
  | 'openlibrary'
  | 'audible'
  | 'manual';

export interface Book {
  id: string;
  isbn13?: string;
  asin?: string;
  title: string;
  /** 読み仮名（楽天ブックスAPIなどから）。並び替えと検索に使う */
  titleKana?: string;
  authors: string[];
  publisher?: string;
  /** YYYY / YYYY-MM / YYYY-MM-DD */
  publishedDate?: string;
  coverUrl?: string;
  pageCount?: number;
  /** 日本十進分類 */
  ndc?: string;
  /** Cコード（出版社が付ける4桁の分類。openBDから）。NDCがない本の分類に使う */
  ccode?: string;
  /** 楽天ブックスのジャンル名（上位 > 下位）。NDCもCコードもない本の分類に使う */
  rakutenGenre?: string;
  source: BookSource;
}

/** 検索結果の候補。保存時にidを振る。 */
export type BookCandidate = Omit<Book, 'id'>;

export const FORMATS: readonly Format[] = ['paper', 'ebook', 'audiobook'];
export const STATUSES: readonly Status[] = [
  'want',
  'stacked',
  'reading',
  'finished',
  'dropped',
];
export const BOOK_SOURCES: readonly BookSource[] = [
  'rakuten',
  'openbd',
  'ndl',
  'google',
  'openlibrary',
  'audible',
  'manual',
];

/** 読書記録。TypeScriptのRecord型と衝突しないようにReadingRecordと呼ぶ。 */
export interface ReadingRecord {
  id: string;
  bookId: string;
  format: Format;
  /** Kindle / Kobo / Audible / audiobook.jp など */
  platform?: string;
  status: Status;
  /** YYYY-MM-DD */
  startedAt?: string;
  finishedAt?: string;
  rating?: 1 | 2 | 3 | 4 | 5;
  memo?: string;
  /** オーディオブックの長さ（分） */
  totalMinutes?: number;
  /** 省略時は等速。 */
  playbackRate?: number;
  tags: string[];
  /** ISO 8601 */
  createdAt: string;
  updatedAt: string;
}

/** 新しく追加する記録の入力。id・日時はRepositoryが振る。 */
export type NewRecord = Pick<ReadingRecord, 'format' | 'status'> &
  Partial<
    Pick<
      ReadingRecord,
      'platform' | 'startedAt' | 'finishedAt' | 'totalMinutes' | 'playbackRate'
    >
  >;

export interface ReadingLog {
  id: string;
  recordId: string;
  /** YYYY-MM-DD */
  date: string;
  pages?: number;
  minutes?: number;
}

export const SCHEMA_VERSION = 1;

export interface ExportFile {
  schemaVersion: typeof SCHEMA_VERSION;
  exportedAt: string;
  books: Book[];
  records: ReadingRecord[];
  logs: ReadingLog[];
}
