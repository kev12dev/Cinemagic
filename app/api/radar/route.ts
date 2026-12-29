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
  media_type?: "movie" | "tv";
};

type Keyword = { id: number; name: string };

const genres: Record<string, { movie: number; tv: number }> = {
  terror: { movie: 27, tv: 0 },
  comedia: { movie: 35, tv: 35 },
  romance: { movie: 10749, tv: 0 },
  drama: { movie: 18, tv: 18 },
  acao: { movie: 28, tv: 10759 },
  aventura: { movie: 12, tv: 10759 },
  suspense: { movie: 53, tv: 0 },
  ficcao: { movie: 878, tv: 10765 },
  fantasia: { movie: 14, tv: 10765 },
  animacao: { movie: 16, tv: 16 },
  crime: { movie: 80, tv: 80 },
  misterio: { movie: 9648, tv: 9648 },
  guerra: { movie: 10752, tv: 10768 },
};

const concepts: Record<string, string[]> = {
  acampamento: ["summer camp", "camping"],
  adolescentes: ["teenager", "teen"],
  adolescente: ["teenager", "teen"],
  amigos: ["friendship"],
  presos: ["trapped"],
  sobrevivencia: ["survival"],
  investigacao: ["investigation", "detective"],
  serial: ["serial killer"],
  assassino: ["serial killer", "murder"],
  psicologico: ["psychological thriller"],
  cidade: ["small town"],
  fantasma: ["ghost"],
  assombrada: ["haunted house"],
  zumbi: ["zombie"],
  vampiro: ["vampire"],
  viagem: ["time travel"],
  tempo: ["time travel"],
  espaco: ["space"],
  escola: ["high school"],
  familia: ["family"],
  vinganca: ["revenge"],
  desastre: ["disaster"],
  apocalipse: ["apocalypse"],
  floresta: ["forest"],
  ilha: ["island"],
  mafia: ["mafia"],
  roubo: ["heist"],
  monstro: ["monster"],
};

const stopWords = new Set([
  "um","uma","uns","umas","de","da","do","das","dos","em","no","na",
  "nos","nas","com","sobre","que","e","ou","para","por","a","o","os",
  "as","me","quero","procuro","filme","filmes","serie","series","historia",
  "onde","quando","muito","mais","tipo","ficam","fica","estao","esta",
]);

function normalize(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

async function findKeyword(terms: string[]): Promise<number | null> {
  for (const term of terms) {
    try {
      const data = await tmdb<{ results: Keyword[] }>("/search/keyword", {
        query: term,
      });

      const exact = data.results?.find(
        (item) => normalize(item.name) === normalize(term)
      );

      if (exact) return exact.id;

      const close = data.results?.find(
        (item) => normalize(item.name).startsWith(normalize(term))
      );

      if (close) return close.id;
    } catch {}
  }

  return null;
}

async function discover(
  media: "movie" | "tv",
  genreId: number | undefined,
  keywordIds: number[]
): Promise<Item[]> {
  const path = media === "movie" ? "/discover/movie" : "/discover/tv";

  const params: Record<string, string> = {
    language: "pt-BR",
    sort_by: "popularity.desc",
    "vote_count.gte": "3",
    page: "1",
  };

  if (genreId) params.with_genres = String(genreId);

  if (keywordIds.length) {
    params.with_keywords = keywordIds.join(",");
  }

  const data = await tmdb<{ results: Item[] }>(path, params);

  return (data.results || []).map((item) => ({
    ...item,
    media_type: media,
  }));
}

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get("q")?.trim();
  const type = req.nextUrl.searchParams.get("type") || "all";

  if (!q || q.length < 2) {
    return NextResponse.json({ results: [] });
  }

  try {
    const normalized = normalize(q);

    const genreEntry = Object.entries(genres).find(([word]) =>
      new RegExp(`\\b${word}\\b`).test(normalized)
    );

    const genre = genreEntry?.[1];

    const words = normalized
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/);

    const matchedConcepts = [
      ...new Set(words.filter((word) => concepts[word])),
    ];

    const isDescription =
      matchedConcepts.length > 0 ||
      words.filter((word) => word.length > 2 && !stopWords.has(word)).length >= 5;

    if (!isDescription && !genre) {
      const data = await tmdb<{ results: Item[] }>("/search/multi", {
        query: q,
        language: "pt-BR",
        include_adult: "false",
      });

      const results = (data.results || [])
        .filter(
          (item) =>
            (item.media_type === "movie" || item.media_type === "tv") &&
            (type === "all" || item.media_type === type)
        )
        .slice(0, 30);

      return NextResponse.json({ results });
    }

    const ids = (
      await Promise.all(
        matchedConcepts.slice(0, 4).map((word) =>
          findKeyword(concepts[word])
        )
      )
    ).filter((id): id is number => id !== null);

    const movieGenre = genre?.movie || undefined;
    const tvGenre = genre?.tv || undefined;

    const requests: Promise<Item[]>[] = [];

    if (type !== "tv" && (movieGenre || ids.length)) {
      requests.push(discover("movie", movieGenre, ids));
    }

    if (type !== "movie" && (tvGenre || ids.length)) {
      requests.push(discover("tv", tvGenre, ids));
    }

    let results = (await Promise.all(requests)).flat();

    if (!results.length && ids.length > 1) {
      const relaxedIds = ids.slice(0, ids.length - 1);
      const retry: Promise<Item[]>[] = [];

      if (type !== "tv" && (movieGenre || relaxedIds.length)) {
        retry.push(discover("movie", movieGenre, relaxedIds));
      }

      if (type !== "movie" && (tvGenre || relaxedIds.length)) {
        retry.push(discover("tv", tvGenre, relaxedIds));
      }

      results = (await Promise.all(retry)).flat();
    }

    const unique = [
      ...new Map(
        results.map((item) => [
          `${item.media_type}-${item.id}`,
          item,
        ])
      ).values(),
    ];

    unique.sort((a, b) => b.vote_average - a.vote_average);

    return NextResponse.json({
      results: unique.slice(0, 30),
    });
  } catch (error) {
    console.error("RADAR_ERROR", error);

    return NextResponse.json(
      { error: "Não foi possível realizar a busca agora." },
      { status: 502 }
    );
  }
}
