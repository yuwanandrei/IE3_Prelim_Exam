// API base from .env (Vite exposes VITE_*). Fallback local json-server.
export const API_BASE = (
  import.meta.env.VITE_API_URL ?? 'http://localhost:3001/api'
).replace(/\/+$/, '');

export const GENRES = ['Fiction', 'Non-Fiction', 'Sci-Fi', 'Tech', 'History'] as const;
export type Genre = (typeof GENRES)[number];

export interface Book {
  id: number;
  title: string;
  author: string;
  genre: string; // server passthrough; UI uses GENRES
  isBorrowed: boolean;
  borrowerName: string | null;
}

export type ApiErrorKind = 'not-implemented' | 'bad-request' | 'network' | 'unknown';

export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly status: number;
  constructor(kind: ApiErrorKind, message: string, status = 0) {
    super(message);
    this.name = 'ApiError';
    this.kind = kind;
    this.status = status;
  }
}

interface ErrorBody {
  error?: string;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    });
  } catch {
    throw new ApiError('network', 'Network error — is the API running?', 0);
  }

  if (res.status === 204) return undefined as T; // DELETE success, empty body

  let data: unknown = null;
  const text = await res.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!res.ok) {
    const serverMsg = (data as ErrorBody | null)?.error;
    if (res.status === 404 || res.status === 405) {
      throw new ApiError('not-implemented', 'Endpoint not implemented yet', res.status);
    }
    if (res.status === 400) {
      throw new ApiError('bad-request', serverMsg ?? 'Bad request', 400);
    }
    throw new ApiError('unknown', serverMsg ?? `Request failed (${res.status})`, res.status);
  }
  return data as T;
}

// ---- 7 endpoints ----
export const getBooks = (): Promise<Book[]> => request<Book[]>('/books');

export const addBook = (input: { title: string; author: string; genre: string }): Promise<Book> =>
  request<Book>('/books', { method: 'POST', body: JSON.stringify(input) });

export const searchBooks = (query: string, genre: string): Promise<Book[]> => {
  const qs = new URLSearchParams({ query, genre }).toString(); // genre '' or 'All' → server ignores
  return request<Book[]>(`/books/search?${qs}`);
};

export const borrowBook = (id: number, borrowerName: string): Promise<Book> =>
  request<Book>(`/books/${id}/borrow`, { method: 'PATCH', body: JSON.stringify({ borrowerName }) });

export const returnBook = (id: number): Promise<Book> =>
  request<Book>(`/books/${id}/return`, { method: 'PATCH' });

export const updateBook = (
  id: number,
  input: { title: string; author: string; genre: string },
): Promise<Book> => request<Book>(`/books/${id}`, { method: 'PUT', body: JSON.stringify(input) });

export const deleteBook = (id: number): Promise<void> =>
  request<void>(`/books/${id}`, { method: 'DELETE' });
