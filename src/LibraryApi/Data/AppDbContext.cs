using LibraryApi.Models;
using Microsoft.EntityFrameworkCore;
using System.Collections.Generic;
using System.Reflection.Emit;

namespace LibraryApi.Data
{
    public class AppDbContext : DbContext
    {
        public AppDbContext(DbContextOptions<AppDbContext> options) : base(options) { }
        public DbSet<Book> Books => Set<Book>();

        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
            modelBuilder.Entity<Book>().HasData(
                new Book { Id = 1, Title = "Clean Code", Author = "Robert C. Martin", Genre = "Tech", IsBorrowed = false, BorrowerName = null },
                new Book { Id = 2, Title = "The Pragmatic Programmer", Author = "Andrew Hunt", Genre = "Tech", IsBorrowed = true, BorrowerName = "Juan" },
                new Book { Id = 3, Title = "Dune", Author = "Frank Herbert", Genre = "Sci-Fi", IsBorrowed = false, BorrowerName = null },
                new Book { Id = 4, Title = "Sapiens", Author = "Yuval Noah Harari", Genre = "Non-Fiction", IsBorrowed = false, BorrowerName = null },
                new Book { Id = 5, Title = "The Hobbit", Author = "J.R.R. Tolkien", Genre = "Fiction", IsBorrowed = false, BorrowerName = null },
                new Book { Id = 6, Title = "A People's History of the United States", Author = "Howard Zinn", Genre = "History", IsBorrowed = false, BorrowerName = null }
            );
        }
    }
}