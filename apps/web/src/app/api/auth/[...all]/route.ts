import { toNextJsHandler } from "better-auth/next-js";
import { getAuth } from "@/lib/auth";

export const { GET, POST } = toNextJsHandler(async (request) => {
  try {
    const auth = getAuth();
    if (auth) return await auth.handler(request);
  } catch {
    return Response.json({ message: "Layanan autentikasi sedang tidak tersedia." }, { status: 503 });
  }

  return Response.json({
    message: "Autentikasi memerlukan DATABASE_URL dan BETTER_AUTH_SECRET yang valid.",
  }, { status: 503 });
});
