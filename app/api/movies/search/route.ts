import { NextRequest, NextResponse } from "next/server";
import { tmdb, type MovieResponse } from "@/lib/tmdb";

export async function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams.get("q")?.trim();
  if (!query) return NextResponse.json({ results: [] });
  try {
    const data = await tmdb<MovieResponse>("/search/movie", {
      query,
      language: "pt-BR",
      include_adult: "false",
      page: request.nextUrl.searchParams.get("page") || "1",
    });
    return NextResponse.json(data);
  } catch (error) {
    const message = error instanceof Error ? error.message : "UNKNOWN_ERROR";
    const status = message === "TMDB_NOT_CONFIGURED" ? 503 : 502;
    return NextResponse.json({ error: message }, { status });
  }
}
