/** Base URL của server; đổi qua env khi deploy. */
export const apiUrlData =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8100";

/** Swagger UI của server — nơi xem và thử trực tiếp mọi endpoint. */
export const apiDocsUrlData = `${apiUrlData}/docs`;
