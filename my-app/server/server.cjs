'use strict';

// REAL appended-7 backend — NOT json-server. HTTP only. CORS. JSON persistence to db.json.
// json-server (stock mock) runs separately on :3001; this live API runs on :8000.
require('dotenv').config(); // server-side .env (PORT, ...)

const fs = require('fs');
const path = require('path');
const express = require('express');

const app = express();
const PORT = Number(process.env.PORT || 8000);
const API = '/api/books';
const DB = path.join(__dirname, 'db.json');

app.use(express.json());

// CORS
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept');
  res.header('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

// ---- persistence (db.json) ----
const readBooks = () => JSON.parse(fs.readFileSync(DB, 'utf8')).books;
const writeBooks = (books) => fs.writeFileSync(DB, JSON.stringify({ books }, null, 2));

// ---- helpers ----
const trim = (v) => (typeof v === 'string' ? v.trim() : v);
const nonEmpty = (v) => typeof v === 'string' && v.trim().length > 0;
const findIdx = (id, books) => {
  const n = Number(id);
  if (!Number.isInteger(n)) return -1;
  return books.findIndex((b) => b.id === n);
};
const notFound = (res) => res.status(404).json({ error: 'Book not found' });
const badRequest = (res, msg) => res.status(400).json({ error: msg });

// 1. GET /api/books -> 200 Book[]
app.get(API, (req, res) => res.json(readBooks()));

// 3. GET /api/books/search?query=&genre= -> 200 Book[]
app.get(`${API}/search`, (req, res) => {
  const query = trim(req.query.query || '').toLowerCase();
  const genre = trim(req.query.genre || '');
  let out = readBooks();
  if (query) {
    out = out.filter(
      (b) => String(b.title).toLowerCase().includes(query) || String(b.author).toLowerCase().includes(query),
    );
  }
  if (genre && genre.toLowerCase() !== 'all') out = out.filter((b) => b.genre === genre);
  res.json(out);
});

// 2. POST /api/books {title,author,genre} -> 201 Book | 400
app.post(API, (req, res) => {
  const { title, author, genre } = req.body || {};
  if (!nonEmpty(title)) return badRequest(res, 'title is required');
  if (!nonEmpty(author)) return badRequest(res, 'author is required');
  const books = readBooks();
  const id = books.reduce((m, b) => Math.max(m, b.id), 0) + 1;
  const book = {
    id,
    title: trim(title),
    author: trim(author),
    genre: nonEmpty(genre) ? trim(genre) : '',
    isBorrowed: false,
    borrowerName: null,
  };
  books.push(book);
  writeBooks(books);
  res.status(201).json(book);
});

// 4. PATCH /api/books/:id/borrow {borrowerName} -> 200 | 400 | 404
app.patch(`${API}/:id/borrow`, (req, res) => {
  const books = readBooks();
  const i = findIdx(req.params.id, books);
  if (i === -1) return notFound(res);
  const book = books[i];
  if (book.isBorrowed) return badRequest(res, 'Book is already borrowed');
  const borrowerName = trim((req.body || {}).borrowerName);
  if (!nonEmpty(borrowerName)) return badRequest(res, 'borrowerName is required');
  const updated = { ...book, isBorrowed: true, borrowerName };
  books[i] = updated;
  writeBooks(books);
  res.json(updated);
});

// 5. PATCH /api/books/:id/return -> 200 | 404 (idempotent if not borrowed)
app.patch(`${API}/:id/return`, (req, res) => {
  const books = readBooks();
  const i = findIdx(req.params.id, books);
  if (i === -1) return notFound(res);
  const updated = { ...books[i], isBorrowed: false, borrowerName: null };
  books[i] = updated;
  writeBooks(books);
  res.json(updated);
});

// 6. PUT /api/books/:id {title,author,genre} -> 200 | 400 | 404 (title/author/genre only)
app.put(`${API}/:id`, (req, res) => {
  const books = readBooks();
  const i = findIdx(req.params.id, books);
  if (i === -1) return notFound(res);
  const { title, author, genre } = req.body || {};
  if (!nonEmpty(title)) return badRequest(res, 'title is required');
  if (!nonEmpty(author)) return badRequest(res, 'author is required');
  const updated = {
    ...books[i],
    title: trim(title),
    author: trim(author),
    genre: nonEmpty(genre) ? trim(genre) : '',
  };
  books[i] = updated;
  writeBooks(books);
  res.json(updated);
});

// 7. DELETE /api/books/:id -> 204 empty | 400 if borrowed | 404
app.delete(`${API}/:id`, (req, res) => {
  const books = readBooks();
  const i = findIdx(req.params.id, books);
  if (i === -1) return notFound(res);
  if (books[i].isBorrowed) return badRequest(res, 'Cannot delete a borrowed book');
  books.splice(i, 1);
  writeBooks(books);
  res.status(204).end();
});

app.listen(PORT, () => {
  console.log(`real backend (not json-server) on http://localhost:${PORT}${API} (http only)`);
});
