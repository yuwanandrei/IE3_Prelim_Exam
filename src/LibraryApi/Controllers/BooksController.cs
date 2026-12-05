using Microsoft.AspNetCore.Mvc;

namespace LibraryApi.Controllers;

// Base route: http://localhost:8000/api/books
// Endpoints are intentionally not implemented yet; they will be added by others.
[ApiController]
[Route("api/[controller]")]
public class BooksController : ControllerBase
{
}
