FROM mcr.microsoft.com/dotnet/sdk:11.0 AS build
WORKDIR /src

COPY backend/ExamSphere.Api.csproj backend/
RUN dotnet restore backend/ExamSphere.Api.csproj

COPY backend/ backend/
RUN dotnet publish backend/ExamSphere.Api.csproj -c Release -o /app/publish --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:11.0 AS runtime
WORKDIR /app

ENV ASPNETCORE_ENVIRONMENT=Production
ENV ASPNETCORE_URLS=http://0.0.0.0:8080
EXPOSE 8080

COPY --from=build /app/publish ./

ENTRYPOINT ["dotnet", "ExamSphere.Api.dll"]
