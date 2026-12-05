using LibraryApi.Models;
using Microsoft.AspNetCore.Mvc;

namespace LibraryApi.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class BooksController : ControllerBase
    {
        // In-memory store so POST results show up in GET (resets when the API restarts).
        private static readonly List<Book> _books = new()
        {
            new Book { Id = 1, Title = "Clean Code", Author = "Robert C. Martin", Genre = "Tech", IsBorrowed = false, BorrowerName = null },
            new Book { Id = 3, Title = "Dune", Author = "Frank Herbert", Genre = "Sci-Fi", IsBorrowed = false, BorrowerName = null },
            new Book { Id = 5, Title = "The Hobbit", Author = "J.R.R. Tolkien", Genre = "Fiction", IsBorrowed = true, BorrowerName = "Juan" }
        };
        private static readonly object _lock = new();

        // GET: api/books  ->  200 Book[]
        [HttpGet]
        public ActionResult<IEnumerable<Book>> Get()
        {
            lock (_lock)
            {
                return Ok(_books.ToList());
            }
        }

        // GET api/books/5
        [HttpGet("{id}")]
        public string Get(int id)
        {
            return "value";
        }

        // GET api/books/search?query=&genre=  ->  200 Book[]
        [HttpGet("search")]
        public ActionResult<IEnumerable<Book>> Search([FromQuery] string? query, [FromQuery] string? genre)
        {
            lock (_lock)
            {
                IEnumerable<Book> results = _books;

                // Optional case-insensitive substring match on title OR author
                if (!string.IsNullOrWhiteSpace(query))
                {
                    var q = query.Trim();
                    results = results.Where(b =>
                        b.Title.Contains(q, StringComparison.OrdinalIgnoreCase) ||
                        b.Author.Contains(q, StringComparison.OrdinalIgnoreCase));
                }

                // Optional exact genre match; empty or "All" is ignored
                if (!string.IsNullOrWhiteSpace(genre) &&
                    !genre.Trim().Equals("All", StringComparison.OrdinalIgnoreCase))
                {
                    var g = genre.Trim();
                    results = results.Where(b => b.Genre == g);
                }

                return Ok(results.ToList());
            }
        }

        // POST api/books  ->  201 Book | 400 { error }
        [HttpPost]
        public ActionResult<Book> Post([FromBody] CreateBookRequest request)
        {
            if (string.IsNullOrWhiteSpace(request?.Title))
                return BadRequest(new { error = "title is required" });
            if (string.IsNullOrWhiteSpace(request.Author))
                return BadRequest(new { error = "author is required" });

            lock (_lock)
            {
                var book = new Book
                {
                    Id = _books.Count == 0 ? 1 : _books.Max(b => b.Id) + 1,
                    Title = request.Title.Trim(),
                    Author = request.Author.Trim(),
                    Genre = string.IsNullOrWhiteSpace(request.Genre) ? "" : request.Genre.Trim(),
                    IsBorrowed = false,
                    BorrowerName = null
                };

                _books.Add(book);
                return Created($"api/books/{book.Id}", book);
            }
        }

        // PUT api/books/5  ->  200 Book | 400 { error } | 404 { error }
        [HttpPut("{id}")]
        public ActionResult<Book> Put(int id, [FromBody] CreateBookRequest request)
        {
            lock (_lock)
            {
                var book = _books.FirstOrDefault(b => b.Id == id);
                if (book == null)
                    return NotFound(new { error = "Book not found" });
                 
                if (string.IsNullOrWhiteSpace(request?.Title))
                    return BadRequest(new { error = "title is required" });
                if (string.IsNullOrWhiteSpace(request.Author))
                    return BadRequest(new { error = "author is required" });

                book.Title = request.Title.Trim();
                book.Author = request.Author.Trim();
                book.Genre = string.IsNullOrWhiteSpace(request.Genre) ? "" : request.Genre.Trim();

                return Ok(book);
            }
        }

        [HttpDelete("{id}")]
        public IActionResult Delete(int id)
        {
            lock (_lock)
            {
                var book = _books.FirstOrDefault(b => b.Id == id);
                if (book == null)
                    return NotFound(new { error = "Book not found" });

                if (book.IsBorrowed)
                    return BadRequest(new { error = "Cannot delete a borrowed book" });

                _books.Remove(book);
                return NoContent();
            }
        }
    }
}