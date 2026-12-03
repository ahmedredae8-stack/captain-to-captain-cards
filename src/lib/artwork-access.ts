export function isSafeArtworkPath(path: string): boolean {
  if (
    path.length === 0 ||
    path.length > 512 ||
    path.startsWith("/") ||
    path.includes("\\")
  ) {
    return false;
  }

  const parts = path.split("/");
  return parts.length >= 2 && parts.every((part) => part !== "" && part !== "." && part !== "..");
}

export function isPublishedArtworkAccessAllowed(
  requestedPath: string,
  publishedPath: string,
  createdBy: string,
): boolean {
  return (
    isSafeArtworkPath(requestedPath) &&
    requestedPath === publishedPath &&
    requestedPath.split("/")[0] === createdBy
  );
}