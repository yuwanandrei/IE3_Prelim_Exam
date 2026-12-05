import { useCallback, useEffect, useState, type FormEvent } from 'react';
import './App.css';
import {
  API_BASE,
  ApiError,
  GENRES,
  addBook,
  borrowBook,
  deleteBook,
  getBooks,
  returnBook,
  searchBooks,
  updateBook,
  type Book,
} from './api';

const BOOK_SHAPE = `{
  "id": number,
  "title": string,
  "author": string,
  "genre": string,
  "isBorrowed": boolean,
  "borrowerName": string | null
}`;

const ERROR_SHAPE = `{ "error": string }`; // 400 & 404

interface ResponseDoc {
  status: number;
  description: string;
  body?: string;
}
interface EndpointDoc {
  method: string;
  path: string;
  summary: string;
  request?: string;
  responses: ResponseDoc[];
}

const ENDPOINTS: EndpointDoc[] = [
  {
    method: 'GET',
    path: '/api/books',
    summary: 'List all books.',
    responses: [{ status: 200, description: 'Array of books.', body: `${BOOK_SHAPE}[]` }],
  },
  {
    method: 'POST',
    path: '/api/books',
    summary: 'Add a book. title/author required (non-empty); genre passthrough. isBorrowed=false, borrowerName=null.',
    request: `{ "title": string, "author": string, "genre": string }`,
    responses: [
      { status: 201, description: 'Created book.', body: BOOK_SHAPE },
      { status: 400, description: 'title or author missing/empty.', body: ERROR_SHAPE },
    ],
  },
  {
    method: 'GET',
    path: '/api/books/search?query=&genre=',
    summary: 'Search/filter. query: optional case-insensitive substring on title OR author. genre: optional exact match; ignore if empty or "All".',
    responses: [{ status: 200, description: 'Matching books.', body: `${BOOK_SHAPE}[]` }],
  },
  {
    method: 'PATCH',
    path: '/api/books/{id}/borrow',
    summary: 'Borrow a book. 400 if already borrowed or borrowerName missing/empty.',
    request: `{ "borrowerName": string }`,
    responses: [
      { status: 200, description: 'Updated book: isBorrowed=true, borrowerName saved.', body: BOOK_SHAPE },
      { status: 400, description: 'Already borrowed or borrowerName missing/empty.', body: ERROR_SHAPE },
      { status: 404, description: 'Book id not found.', body: ERROR_SHAPE },
    ],
  },
  {
    method: 'PATCH',
    path: '/api/books/{id}/return',
    summary: 'Return a book.',
    responses: [
      { status: 200, description: 'Updated book: isBorrowed=false, borrowerName=null.', body: BOOK_SHAPE },
      { status: 404, description: 'Book id not found.', body: ERROR_SHAPE },
    ],
  },
  {
    method: 'PUT',
    path: '/api/books/{id}',
    summary: 'Edit a book. title/author required (non-empty); edits title/author/genre only.',
    request: `{ "title": string, "author": string, "genre": string }`,
    responses: [
      { status: 200, description: 'Updated book.', body: BOOK_SHAPE },
      { status: 400, description: 'title or author missing/empty.', body: ERROR_SHAPE },
      { status: 404, description: 'Book id not found.', body: ERROR_SHAPE },
    ],
  },
  {
    method: 'DELETE',
    path: '/api/books/{id}',
    summary: 'Delete a book. 400 if currently borrowed.',
    responses: [
      { status: 204, description: 'Deleted. Empty body.' },
      { status: 400, description: 'Book is currently borrowed.', body: ERROR_SHAPE },
      { status: 404, description: 'Book id not found.', body: ERROR_SHAPE },
    ],
  },
];

type Toast = { id: number; message: string; kind: 'error' | 'info' };

export default function App() {
  const [books, setBooks] = useState<Book[]>([]);
  const [loading, setLoading] = useState(true);
  const [contractOpen, setContractOpen] = useState(false);

  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [genre, setGenre] = useState<string>(GENRES[0]);

  const [addOpen, setAddOpen] = useState(false);

  const [query, setQuery] = useState('');
  const [filterGenre, setFilterGenre] = useState('All');
  const [visible, setVisible] = useState<Book[]>([]);
  const [searching, setSearching] = useState(false);

  const [editing, setEditing] = useState<Book | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editAuthor, setEditAuthor] = useState('');
  const [editGenre, setEditGenre] = useState<string>(GENRES[0]);

  const [toasts, setToasts] = useState<Toast[]>([]);

  const pushToast = useCallback((message: string, kind: Toast['kind'] = 'error') => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, message, kind }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4000);
  }, []);

  const reportError = useCallback(
    (e: unknown) => {
      if (e instanceof ApiError) pushToast(e.message, 'error');
      else pushToast('Something went wrong', 'error');
    },
    [pushToast],
  );

  const loadBooks = useCallback(async () => {
    setLoading(true);
    try {
      setBooks(await getBooks());
    } catch (e) {
      reportError(e);
    } finally {
      setLoading(false);
    }
  }, [reportError]);

  // initial load — setState only inside async callback (not synchronously in effect)
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const data = await getBooks();
        if (active) setBooks(data);
      } catch (e) {
        if (active) reportError(e);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [reportError]);

  const runSearch = useCallback(
    async (q: string, g: string) => {
      try {
        setVisible(await searchBooks(q, g));
        setSearching(true);
      } catch (e) {
        reportError(e);
      }
    },
    [reportError],
  );

  const refreshAll = useCallback(async () => {
    await loadBooks();
    if (searching) await runSearch(query, filterGenre);
  }, [loadBooks, runSearch, searching, query, filterGenre]);

  // pills from FULL list
  const total = books.length;
  const available = books.filter((b) => !b.isBorrowed).length;
  const borrowed = total - available;
  const displayed = searching ? visible : books;

  const onAdd = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !author.trim()) {
      pushToast('Title and author are required');
      return;
    }
    try {
      await addBook({ title: title.trim(), author: author.trim(), genre });
      setTitle('');
      setAuthor('');
      setAddOpen(false);
      pushToast('Book added', 'info');
      await refreshAll();
    } catch (err) {
      reportError(err);
    }
  };

  const onSearch = async (e: FormEvent) => {
    e.preventDefault();
    await runSearch(query, filterGenre);
  };

  const clearSearch = () => {
    setSearching(false);
    setVisible([]);
    setQuery('');
    setFilterGenre('All');
  };

  const onBorrow = async (b: Book) => {
    const name = window.prompt(`Borrower name for "${b.title}":`);
    if (name === null) return; // cancelled
    if (!name.trim()) {
      pushToast('Borrower name is required');
      return;
    }
    try {
      await borrowBook(b.id, name.trim());
      await refreshAll();
    } catch (err) {
      reportError(err);
    }
  };

  const onReturn = async (b: Book) => {
    try {
      await returnBook(b.id);
      await refreshAll();
    } catch (err) {
      reportError(err);
    }
  };

  const onDelete = async (b: Book) => {
    if (!window.confirm(`Delete "${b.title}"?`)) return;
    try {
      await deleteBook(b.id);
      await refreshAll();
    } catch (err) {
      reportError(err);
    }
  };

  const openEdit = (b: Book) => {
    setEditing(b);
    setEditTitle(b.title);
    setEditAuthor(b.author);
    setEditGenre(b.genre);
  };

  const onSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    if (!editTitle.trim() || !editAuthor.trim()) {
      pushToast('Title and author are required');
      return;
    }
    try {
      await updateBook(editing.id, { title: editTitle.trim(), author: editAuthor.trim(), genre: editGenre });
      setEditing(null);
      await refreshAll();
    } catch (err) {
      reportError(err);
    }
  };

  return (
    <div className="app">
      <header className="header">
        <h1>Digital Library Desk</h1>
        <div className="pills" aria-label="summary">
          <span className="pill">
            Total Books: <b>{total}</b>
          </span>
          <span className="pill available">
            Available: <b>{available}</b>
          </span>
          <span className="pill borrowed">
            Borrowed: <b>{borrowed}</b>
          </span>
        </div>
        <button
          type="button"
          className="contract-toggle"
          aria-haspopup="dialog"
          onClick={() => setContractOpen(true)}
        >
          API Contract
        </button>
      </header>

      <div className="add-bar">
        <button type="button" className="add-trigger" onClick={() => setAddOpen(true)}>
          Add Book
        </button>
      </div>

      <form className="search-bar" onSubmit={onSearch}>
        <input
          aria-label="Search query"
          placeholder="Search title or author…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <select aria-label="Filter genre" value={filterGenre} onChange={(e) => setFilterGenre(e.target.value)}>
          <option value="All">All</option>
          {GENRES.map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
        </select>
        <button type="submit">Search</button>
        {searching && (
          <button type="button" onClick={clearSearch}>
            Clear
          </button>
        )}
      </form>

      <table className="shelf">
        <thead>
          <tr>
            <th>id</th>
            <th>title</th>
            <th>author</th>
            <th>genre</th>
            <th>status</th>
            <th>actions</th>
          </tr>
        </thead>
        <tbody>
          {loading && (
            <tr>
              <td colSpan={6}>Loading…</td>
            </tr>
          )}
          {!loading && displayed.length === 0 && (
            <tr>
              <td colSpan={6}>No books.</td>
            </tr>
          )}
          {!loading &&
            displayed.map((b) => (
              <tr key={b.id}>
                <td>{b.id}</td>
                <td>{b.title}</td>
                <td>{b.author}</td>
                <td>{b.genre}</td>
                <td>
                  <span className={`badge ${b.isBorrowed ? 'borrowed' : 'available'}`}>
                    {b.isBorrowed ? `Borrowed by ${b.borrowerName ?? ''}` : 'Available'}
                  </span>
                </td>
                <td className="actions">
                  {!b.isBorrowed ? (
                    <button type="button" onClick={() => onBorrow(b)}>
                      Borrow
                    </button>
                  ) : (
                    <button type="button" onClick={() => onReturn(b)}>
                      Return
                    </button>
                  )}
                  <button type="button" onClick={() => openEdit(b)}>
                    Edit
                  </button>
                  <button type="button" className="danger" onClick={() => onDelete(b)}>
                    Delete
                  </button>
                </td>
              </tr>
            ))}
        </tbody>
      </table>

      {addOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Add book">
          <form className="modal" onSubmit={onAdd}>
            <h2>Add Book</h2>
            <label>
              Title <input value={title} onChange={(e) => setTitle(e.target.value)} />
            </label>
            <label>
              Author <input value={author} onChange={(e) => setAuthor(e.target.value)} />
            </label>
            <label>
              Genre{' '}
              <select value={genre} onChange={(e) => setGenre(e.target.value)}>
                {GENRES.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </label>
            <div className="modal-actions">
              <button type="submit">Add Book</button>
              <button type="button" onClick={() => setAddOpen(false)}>
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {contractOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="API contract">
          <div className="modal contract-modal">
            <div className="modal-head">
              <h2>API Contract</h2>
              <button type="button" onClick={() => setContractOpen(false)}>
                Close
              </button>
            </div>
            <p className="contract-base">
              Base URL (.env <code>VITE_API_URL</code>): <code>{API_BASE}</code> · default{' '}
              <code>http://localhost:3001/api</code> · json-server default :3001 · live API :8000 · HTTP only
            </p>
            <p className="contract-note">
              404/405 → toast "Endpoint not implemented yet"; 400 <code>{ERROR_SHAPE}</code> → toast message.
            </p>

            <section className="contract-shape">
              <h3>Book</h3>
              <pre>{BOOK_SHAPE}</pre>
              <h3>Error</h3>
              <pre>{ERROR_SHAPE}</pre>
            </section>

            {ENDPOINTS.map((ep) => (
              <section className="endpoint" key={`${ep.method} ${ep.path}`}>
                <div className="endpoint-head">
                  <span className={`method m-${ep.method.toLowerCase()}`}>{ep.method}</span>
                  <code className="endpoint-path">{ep.path}</code>
                </div>
                <p className="endpoint-summary">{ep.summary}</p>
                {ep.request && (
                  <div className="endpoint-block">
                    <div className="endpoint-label">Request body</div>
                    <pre>{ep.request}</pre>
                  </div>
                )}
                <div className="endpoint-block">
                  <div className="endpoint-label">Responses</div>
                  {ep.responses.map((r) => (
                    <div className="response" key={r.status}>
                      <span className={`status s-${Math.floor(r.status / 100)}xx`}>{r.status}</span>
                      <span className="response-desc">{r.description}</span>
                      {r.body && <pre>{r.body}</pre>}
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
        </div>
      )}

      {editing && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Edit book">
          <form className="modal" onSubmit={onSaveEdit}>
            <h2>Edit book</h2>
            <label>
              Title <input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} />
            </label>
            <label>
              Author <input value={editAuthor} onChange={(e) => setEditAuthor(e.target.value)} />
            </label>
            <label>
              Genre{' '}
              <select value={editGenre} onChange={(e) => setEditGenre(e.target.value)}>
                {!GENRES.includes(editGenre as (typeof GENRES)[number]) && (
                  <option value={editGenre}>{editGenre}</option>
                )}
                {GENRES.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </label>
            <div className="modal-actions">
              <button type="submit">Save</button>
              <button type="button" onClick={() => setEditing(null)}>
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.kind}`}>
            {t.message}
          </div>
        ))}
      </div>
    </div>
  );
}
