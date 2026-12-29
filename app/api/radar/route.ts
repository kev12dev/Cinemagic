import { NextRequest, NextResponse } from "next/server";
import { tmdb } from "@/lib/tmdb";

type Item = {
  id: number;
  title?: string;
  name?: string;
  overview?: string;
  poster_path: string | null;
  vote_average: number;
  release_date?: string;
  first_air_date?: string;
  media_type?: string;
};

const genres: Record<string, { movie: number; tv: number }> = {
  terror: { movie: 27, tv: 0 },
  horror: { movie: 27, tv: 0 },
  comedia: { movie: 35, tv: 35 },
  romance: { movie: 10749, tv: 0 },
  drama: { movie: 18, tv: 18 },
  acao: { movie: 28, tv: 10759 },
  aventura: { movie: 12, tv: 10759 },
  suspense: { movie: 53, tv: 0 },
  thriller: { movie: 53, tv: 0 },
  ficcao: { movie: 878, tv: 10765 },
  fantasia: { movie: 14, tv: 10765 },
  animacao: { movie: 16, tv: 16 },
  crime: { movie: 80, tv: 80 },
  misterio: { movie: 9648, tv: 9648 },
  guerra: { movie: 10752, tv: 10768 },
};

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get("q")?.trim();
  const type = req.nextUrl.searchParams.get("type") || "all";

  if (!q || q.length < 2) {
    return NextResponse.json({ results: [] });
  }

  try {
    const normalized = q.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const matched = Object.entries(genres).find(([word]) =>
      normalized.includes(word)
    )?.[1];

    const search = await tmdb<{ results: Item[] }>("/search/multi", {
      query: q,
      language: "pt-BR",
      include_adult: "false",
    });

    const tasks: Promise<{ results: Item[] }>[] = [];

    if (type !== "tv" && matched?.movie) {
      tasks.push(tmdb("/discover/movie", {
        with_genres: String(matched.movie),
        language: "pt-BR",
        sort_by: "popularity.desc",
        "vote_count.gte": "20",
      }));
    }

    if (type !== "movie" && matched?.tv) {
      tasks.push(tmdb("/discover/tv", {
        with_genres: String(matched.tv),
        language: "pt-BR",
        sort_by: "popularity.desc",
        "vote_count.gte": "10",
      }));
    }

    const discovered = await Promise.all(tasks);
    const direct = (search.results || []).filter((item) =>
      item.media_type === "movie" || item.media_type === "tv"
    );

    const combined = [...direct, ...discovered.flatMap((p) =>
      p.results.map((item) => ({
        ...item,
        media_type: item.title ? "movie" : "tv",
      }))
    )];

    const unique = Array.from(
      new Map(combined.map((item) => [`${item.media_type}-${item.id}`, item])).values()
    );

    const results = unique
      .filter((item) => type === "all" || item.media_type === type)
      .sort((a, b) => b.vote_average - a.vote_average)
      .slice(0, 30);

    return NextResponse.json({ results });
  } catch (error) {
    console.error("RADAR_ERROR", error);
    return NextResponse.json(
      { error: "Não foi possível realizar a busca agora." },
      { status: 502 }
    );
  }
}
