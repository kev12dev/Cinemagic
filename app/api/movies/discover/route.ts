import { NextRequest, NextResponse } from "next/server";
import { tmdb, type Movie } from "@/lib/tmdb";

type MovieResponse = {
  results: Movie[];
  page: number;
  total_pages: number;
};

type KeywordResponse = {
  results: { id: number; name: string }[];
};

const collections: Record<string, string[]> = {
  slasher: ["slasher", "teenager"],
  camp: ["slasher", "summer camp"],
  psychological: ["psychological thriller"],
  foundfootage: ["found footage"],
  gore: ["gore"],
  supernatural: ["supernatural horror"],
  monsters: ["monster"],
};

export async function GET(request: NextRequest) {
  try {
    const params = request.nextUrl.searchParams;
    const genre = params.get("genre") || "";
    const collection = params.get("collection") || "";
    const year = params.get("year") || "";
    const page = params.get("page") || "1";

    const apiParams: Record<string, string> = {
      language: "pt-BR",
      include_adult: "false",
      sort_by: "popularity.desc",
      page,
    };

    if (genre) {
      if (!/^\d+$/.test(genre)) {
        return NextResponse.json({ error: "Gênero inválido" }, { status: 400 });
      }
      apiParams.with_genres = genre;
    }

    if (year && /^\d{4}$/.test(year)) {
      apiParams.primary_release_year = year;
    }

    if (collection && collections[collection]) {
      const keywordIds: number[] = [];

      for (const term of collections[collection]) {
        const result = await tmdb<KeywordResponse>("/search/keyword", {
          query: term,
          page: "1",
        });

        const keyword = result.results.find(
          (item) => item.name.toLowerCase() === term.toLowerCase()
        ) || result.results[0];

        if (keyword) keywordIds.push(keyword.id);
      }

      if (keywordIds.length) {
        apiParams.with_keywords = keywordIds.join(",");
      }

      if (!genre) apiParams.with_genres = "27";
    }

    const data = await tmdb<MovieResponse>("/discover/movie", apiParams);
    return NextResponse.json(data);
  } catch (error) {
    const message = error instanceof Error ? error.message : "UNKNOWN_ERROR";
    const status = message === "TMDB_NOT_CONFIGURED" ? 503 : 502;
    return NextResponse.json({ error: message }, { status });
  }
}
