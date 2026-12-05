using LibraryApi.Models;
using Microsoft.AspNetCore.Mvc;

namespace LibraryApi.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class BooksController : ControllerBase
    {
        // GET: api/books  ->  200 Book[]
        [HttpGet]
        public ActionResult<IEnumerable<Book>> Get()
        {
            var books = new List<Book>
            {
                new Book { Id = 1, Title = "Clean Code", Author = "Robert C. Martin", Genre = "Tech", IsBorrowed = false, BorrowerName = null },
                new Book { Id = 3, Title = "Dune", Author = "Frank Herbert", Genre = "Sci-Fi", IsBorrowed = false, BorrowerName = null },
                new Book { Id = 5, Title = "The Hobbit", Author = "J.R.R. Tolkien", Genre = "Fiction", IsBorrowed = true, BorrowerName = "Juan" }
            };

            return Ok(books);
        }

        // GET api/books/5
        [HttpGet("{id}")]
        public string Get(int id)
        {
            return "value";
        }

        // POST api/books
        [HttpPost]
        public void Post([FromBody] string value)
        {
        }

        // PUT api/books/5
        [HttpPut("{id}")]
        public void Put(int id, [FromBody] string value)
        {
        }

        // DELETE api/books/5
        [HttpDelete("{id}")]
        public void Delete(int id)
        {
        }
    }
}