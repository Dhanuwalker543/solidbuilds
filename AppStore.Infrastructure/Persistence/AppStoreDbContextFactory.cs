using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;

namespace AppStore.Infrastructure.Persistence;

public class AppStoreDbContextFactory : IDesignTimeDbContextFactory<AppStoreDbContext>
{
    public AppStoreDbContext CreateDbContext(string[] args)
    {
        var optionsBuilder = new DbContextOptionsBuilder<AppStoreDbContext>();
        optionsBuilder.UseSqlServer(
            "Server=(localdb)\\MSSQLLocalDB;Database=AppStoreDb;Trusted_Connection=True;MultipleActiveResultSets=true;TrustServerCertificate=True");
        return new AppStoreDbContext(optionsBuilder.Options);
    }
}
