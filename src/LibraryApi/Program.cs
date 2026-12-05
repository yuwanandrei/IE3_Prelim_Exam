using LibraryApi.Data;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddControllers();

// Read the connection string from appsettings.json
var sqlite = new SqliteConnectionStringBuilder(
    builder.Configuration.GetConnectionString("DefaultConnection") ?? "Data Source=library.sqlite");

// Make a relative path point at the project folder (next to Program.cs)
if (!Path.IsPathRooted(sqlite.DataSource))
    sqlite.DataSource = Path.Combine(builder.Environment.ContentRootPath, sqlite.DataSource);

// Fail with a clear message instead of silently creating an empty database
if (!File.Exists(sqlite.DataSource))
    throw new FileNotFoundException($"SQLite database not found at: {sqlite.DataSource}");

sqlite.Mode = SqliteOpenMode.ReadWrite; // never create a new empty file

builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseSqlite(sqlite.ToString()));

builder.Services.AddCors(options =>
{
    options.AddDefaultPolicy(policy =>
        policy.AllowAnyOrigin().AllowAnyHeader().AllowAnyMethod());
});

var app = builder.Build();

app.UseCors();
app.MapControllers();

app.Run();