import { isLookupError } from "../../../lib/off/request";
import { findProductNames, searchErrorMessage } from "../../../lib/search";

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams.get("q") ?? "";
  try {
    return Response.json(await findProductNames(query));
  } catch (error) {
    if (!isLookupError(error)) throw error;
    return Response.json(
      { error: error.kind, message: searchErrorMessage(error) },
      {
        status: error.status,
        headers: error.retryAfter ? { "Retry-After": String(error.retryAfter) } : undefined,
      },
    );
  }
}
