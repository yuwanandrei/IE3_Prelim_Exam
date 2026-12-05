using LibraryApi.Data;
using LibraryApi.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace LibraryApi.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class BooksController : ControllerBase
    {
        private readonly AppDbContext _db;

        public BooksController(AppDbContext db)
        {
            _db = db;
        }

        // GET: api/books  ->  200 Book[]
        [HttpGet]
        public async Task<ActionResult<IEnumerable<Book>>> Get()
        {
            return Ok(await _db.Books.AsNoTracking().ToListAsync());
        }

        // GET api/books/search?query=&genre=  ->  200 Book[]
        [HttpGet("search")]
        public async Task<ActionResult<IEnumerable<Book>>> Search([FromQuery] string? query, [FromQuery] string? genre)
        {
            IQueryable<Book> results = _db.Books.AsNoTracking();

            if (!string.IsNullOrWhiteSpace(query))
            {
                var q = query.Trim();
                // SQLite LIKE is case-insensitive for ASCII
                results = results.Where(b =>
                    EF.Functions.Like(b.Title, $"%{q}%") ||
                    EF.Functions.Like(b.Author, $"%{q}%"));
            }

            if (!string.IsNullOrWhiteSpace(genre) &&
                !genre.Trim().Equals("All", StringComparison.OrdinalIgnoreCase))
            {
                var g = genre.Trim();
                results = results.Where(b => b.Genre == g);
            }

            return Ok(await results.ToListAsync());
        }

        // GET api/books/5  ->  200 Book | 404 { error }
        [HttpGet("{id:int}")]
        public async Task<ActionResult<Book>> Get(int id)
        {
            var book = await _db.Books.AsNoTracking().FirstOrDefaultAsync(b => b.Id == id);
            if (book == null)
                return NotFound(new { error = "Book not found" });

            return Ok(book);
        }

        // POST api/books  ->  201 Book | 400 { error }
        [HttpPost]
        public async Task<ActionResult<Book>> Post([FromBody] CreateBookRequest request)
        {
            if (string.IsNullOrWhiteSpace(request?.Title))
                return BadRequest(new { error = "title is required" });
            if (string.IsNullOrWhiteSpace(request.Author))
                return BadRequest(new { error = "author is required" });

            var book = new Book
            {
                Title = request.Title.Trim(),
                Author = request.Author.Trim(),
                Genre = string.IsNullOrWhiteSpace(request.Genre) ? "" : request.Genre.Trim(),
                IsBorrowed = false,
                BorrowerName = null
            };

            _db.Books.Add(book);
            await _db.SaveChangesAsync();

            return Created($"api/books/{book.Id}", book);
        }

        // PUT api/books/5  ->  200 Book | 400 { error } | 404 { error }
        [HttpPut("{id:int}")]
        public async Task<ActionResult<Book>> Put(int id, [FromBody] CreateBookRequest request)
        {
            var book = await _db.Books.FirstOrDefaultAsync(b => b.Id == id);
            if (book == null)
                return NotFound(new { error = "Book not found" });

            if (string.IsNullOrWhiteSpace(request?.Title))
                return BadRequest(new { error = "title is required" });
            if (string.IsNullOrWhiteSpace(request.Author))
                return BadRequest(new { error = "author is required" });

            book.Title = request.Title.Trim();
            book.Author = request.Author.Trim();
            book.Genre = string.IsNullOrWhiteSpace(request.Genre) ? "" : request.Genre.Trim();

            await _db.SaveChangesAsync();
            return Ok(book);
        }

        // DELETE api/books/5  ->  204 | 400 { error } | 404 { error }
        [HttpDelete("{id:int}")]
        public async Task<IActionResult> Delete(int id)
        {
            var book = await _db.Books.FirstOrDefaultAsync(b => b.Id == id);
            if (book == null)
                return NotFound(new { error = "Book not found" });

            if (book.IsBorrowed)
                return BadRequest(new { error = "Cannot delete a borrowed book" });

            _db.Books.Remove(book);
            await _db.SaveChangesAsync();
            return NoContent();
        }
    }
}