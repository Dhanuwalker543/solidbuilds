namespace AppStore.Domain.Entities;

public class StoredAsset : BaseEntity
{
    public string StoragePath { get; set; } = string.Empty;
    public string ContentType { get; set; } = "application/octet-stream";
    public long SizeBytes { get; set; }
    public byte[] Data { get; set; } = Array.Empty<byte>();
}
