import { test, expect, type APIRequestContext } from '@playwright/test';
import fs from 'node:fs';

const API = 'http://localhost:8000/api';

const SEED = [
  { title: 'Clean Code', author: 'Robert C. Martin', genre: 'Tech' },
  { title: 'The Pragmatic Programmer', author: 'Andrew Hunt', genre: 'Tech' },
  { title: 'Dune', author: 'Frank Herbert', genre: 'Sci-Fi' },
  { title: 'Sapiens', author: 'Yuval Noah Harari', genre: 'Non-Fiction' },
  { title: 'The Hobbit', author: 'J.R.R. Tolkien', genre: 'Fiction' },
  { title: 'A People’s History of the United States', author: 'Howard Zinn', genre: 'History' },
];

async function resetSeed(request: APIRequestContext) {
  const res = await request.get(`${API}/books`);
  const books = await res.json();
  for (const b of books) {
    if (b.isBorrowed) await request.patch(`${API}/books/${b.id}/return`);
    await request.delete(`${API}/books/${b.id}`);
  }
  for (const s of SEED) await request.post(`${API}/books`, { data: s });
}

const checks: { name: string; pass: boolean }[] = [];
const record = (name: string, pass: boolean) => checks.push({ name, pass: !!pass });

test('backend correctness score (driven by UI)', async ({ page, request }) => {
  await resetSeed(request);
  await page.goto('/');

  // page + pills reflect seed
  await expect(page.getByRole('heading', { name: 'Digital Library Desk' })).toBeVisible();
  await expect(page.getByText('Clean Code')).toBeVisible();

  // live pills
  const pills = page.locator('.pills');
  record('Total Books pill = 6', (await pills.textContent())?.includes('Total Books: 6') ?? false);
  record('Available pill = 6 (reset seed, none borrowed)', (await pills.textContent())?.includes('Available: 6') ?? false);
  record('Borrowed pill = 0 after seed reset', (await pills.textContent())?.includes('Borrowed: 0') ?? false);

  // --- Add Book (POST /api/books) via UI modal ---
  await page.getByRole('button', { name: 'Add Book' }).first().click();
  const addDialog = page.getByRole('dialog', { name: 'Add book' });
  await addDialog.getByLabel('Title').fill('E2E Book');
  await addDialog.getByLabel('Author').fill('Tester');
  await addDialog.getByLabel('Genre').selectOption('Tech');
  await addDialog.getByRole('button', { name: 'Add Book' }).click();
  await expect(page.getByText('E2E Book')).toBeVisible();
  record('Add Book POST -> appears + pill Total=7', ((await pills.textContent()) ?? '').includes('Total Books: 7'));

  // backend truth via API (not just UI)
  const afterAdd = await (await request.get(`${API}/books`)).json();
  const added = afterAdd.find((b: { title: string }) => b.title === 'E2E Book');
  record('POST persisted + shape (isBorrowed=false,borrowerName=null)',
    !!added && added.isBorrowed === false && added.borrowerName === null && typeof added.id === 'number');

  // --- Search & Filter (GET /api/books/search) via UI ---
  await page.getByLabel('Search query').fill('clean');
  await page.getByLabel('Filter genre').selectOption('Tech');
  await page.getByRole('button', { name: 'Search' }).click();
  await expect(page.locator('table.shelf tbody')).toContainText('Clean Code');
  await expect(page.getByText('Dune')).toHaveCount(0); // auto-wait for filtered render
  record('search query+genre filters UI', !((await page.locator('table.shelf tbody').textContent()) ?? '').includes('Dune'));
  // backend truth
  const s = await (await request.get(`${API}/books/search?query=clean&genre=Tech`)).json();
  record('GET /search backend correct', Array.isArray(s) && s.length === 1 && s[0].title === 'Clean Code');
  const sAll = await (await request.get(`${API}/books/search?genre=All`)).json();
  record('GET /search genre=All ignored', sAll.length >= 6);
  await page.getByRole('button', { name: 'Clear' }).click();

  // --- Borrow (PATCH /borrow) via UI ---
  const addedRow = page.locator('tr', { hasText: 'E2E Book' });
  page.once('dialog', (d) => d.accept('Juan')); // borrower name prompt
  await addedRow.getByRole('button', { name: 'Borrow' }).click();
  await expect(addedRow.locator('.badge')).toHaveText('Borrowed by Juan');
  record('Borrow PATCH -> badge Borrowed by Juan', true);
  record('Borrowed pill +1', ((await pills.textContent()) ?? '').includes('Borrowed: 1'));
  const borrowed = (await (await request.get(`${API}/books`)).json()).find((b: { title: string }) => b.title === 'E2E Book');
  record('borrow persisted backend', borrowed?.isBorrowed === true && borrowed?.borrowerName === 'Juan');

  // borrow already-borrowed -> 400 {error}
  const reBorrow = await request.patch(`${API}/books/${borrowed.id}/borrow`, { data: { borrowerName: 'X' } });
  record('borrow already-borrowed -> 400 {error}', reBorrow.status() === 400 && !!(await reBorrow.json()).error);
  // borrow missing name -> 400
  const noName = await request.patch(`${API}/books/1/borrow`, { data: {} });
  record('borrow missing name -> 400 {error}', noName.status() === 400 && !!(await noName.json()).error);
  // borrow 404
  const b404 = await request.patch(`${API}/books/999/borrow`, { data: { borrowerName: 'X' } });
  record('borrow unknown id -> 404 {error}', b404.status() === 404 && !!(await b404.json()).error);

  // --- Return (PATCH /return) via UI ---
  await addedRow.getByRole('button', { name: 'Return' }).click();
  await expect(addedRow.locator('.badge')).toHaveText('Available');
  record('Return PATCH -> Available', true);
  const returned = (await (await request.get(`${API}/books`)).json()).find((b: { title: string }) => b.title === 'E2E Book');
  record('return resets isBorrowed=false,borrowerName=null', returned?.isBorrowed === false && returned?.borrowerName === null);
  const r404 = await request.patch(`${API}/books/999/return`, { method: 'PATCH' });
  record('return unknown id -> 404 {error}', r404.status() === 404 && !!(await r404.json()).error);

  // --- Edit (PUT /api/books/{id}) via UI modal ---
  await addedRow.getByRole('button', { name: 'Edit' }).click();
  const editDialog = page.getByRole('dialog', { name: 'Edit book' });
  await editDialog.getByLabel('Title').fill('E2E Book Edited');
  await editDialog.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('E2E Book Edited')).toBeVisible();
  const edited = (await (await request.get(`${API}/books`)).json()).find((b: { title: string }) => b.title === 'E2E Book Edited');
  record('PUT edit persisted', !!edited);
  // PUT validation + 404
  const p400 = await request.put(`${API}/books/${edited.id}`, { data: { title: '', author: 'x', genre: 'Tech' } });
  record('PUT missing title -> 400 {error}', p400.status() === 400 && !!(await p400.json()).error);
  const p404 = await request.put(`${API}/books/999`, { data: { title: 'x', author: 'y', genre: 'Tech' } });
  record('PUT unknown id -> 404 {error}', p404.status() === 404 && !!(await p404.json()).error);

  // --- Delete (DELETE /api/books/{id}) via UI ---
  const editedRow = page.locator('tr', { hasText: 'E2E Book Edited' });
  page.once('dialog', (d) => d.accept()); // confirm
  await editedRow.getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByText('E2E Book Edited')).toHaveCount(0);
  const afterDel = await (await request.get(`${API}/books`)).json();
  record('DELETE removes + 204', !afterDel.some((b: { title: string }) => b.title === 'E2E Book Edited'));
  const d400 = await request.delete(`${API}/books/1`, { method: 'DELETE' }); // id1 not borrowed in seed...
  // ensure delete-when-borrowed -> 400: borrow id2 then try delete
  await request.patch(`${API}/books/2/borrow`, { data: { borrowerName: 'Juan' } });
  const d400b = await request.delete(`${API}/books/2`);
  record('DELETE borrowed -> 400 {error}', d400b.status() === 400 && !!(await d400b.json()).error);
  const d404 = await request.delete(`${API}/books/999`);
  record('DELETE unknown id -> 404 {error}', d404.status() === 404 && !!(await d404.json()).error);
  void d400;

  // ---- score ----
  const passed = checks.filter((c) => c.pass).length;
  const total = checks.length;
  const score = total === 0 ? 0 : Math.round((passed / total) * 100);
  const report = { score, passed, total, checks };
  fs.mkdirSync('test-results', { recursive: true });
  fs.writeFileSync('test-results/backend-score.json', JSON.stringify(report, null, 2));

  console.log(`\n=== BACKEND CORRECTNESS SCORE: ${passed}/${total} = ${score}% ===`);
  for (const c of checks) console.log(`${c.pass ? 'PASS' : 'FAIL'}  ${c.name}`);
  test.info().annotations.push({ type: 'backend-score', description: `${score}% (${passed}/${total})` });

  expect(passed, `score ${score}% — see test-results/backend-score.json`).toBe(total);
});

