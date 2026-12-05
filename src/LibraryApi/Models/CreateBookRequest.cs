namespace LibraryApi.Models
{
    public class CreateBookRequest
    {
        public string? Title { get; set; }
        public string? Author { get; set; }
        public string? Genre { get; set; }
    }
}