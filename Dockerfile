FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY . .
RUN dotnet publish AppStore.Api/AppStore.Api.csproj -c Release -o /app/publish

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app
COPY --from=build /app/publish .
RUN mkdir -p /app/data /app/Storage
ENV ASPNETCORE_URLS=http://+:8080
ENV Database__Provider=Sqlite
ENV ConnectionStrings__DefaultConnection="Data Source=/app/data/appstore.db"
EXPOSE 8080
ENTRYPOINT ["dotnet", "AppStore.Api.dll"]
