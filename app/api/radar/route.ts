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

type Keyword = { id: number; name: string };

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

const concepts: Record<string, string[]> = {
  acampamento: ["summer camp", "camping"],
  adolescentes: ["teenager", "teen"],
  adolescente: ["teenager", "teen"],
  amigos: ["friendship", "friends"],
  presos: ["trapped", "survival"],
  sobrevivencia: ["survival"],
  investigacao: ["detective", "investigation"],
  serial: ["serial killer"],
  assassino: ["serial killer", "murder"],
  psicologico: ["psychological thriller"],
  cidade: ["small town"],
  fantasma: ["ghost", "haunted house"],
  assombrada: ["haunted house"],
  zumbi: ["zombie"],
  vampiro: ["vampire"],
  viagem: ["time travel"],
  tempo: ["time travel"],
  espaco: ["space"],
  escola: ["high school"],
  familia: ["family"],
  vinganca: ["revenge"],
  guerra: ["war"],
  desastre: ["disaster"],
  apocalipse: ["apocalypse"],
  floresta: ["forest"],
  ilha: ["island"],
  natureza: ["wilderness"],
  amor: ["love"],
  crime: ["crime"],
  mafia: ["mafia"],
  roubo: ["heist"],
  monstro: ["monster"],
};

const stopWords = new Set([
  "um", "uma", "uns", "umas", "de", "da", "do", "das", "dos",
  "em", "no", "na", "nos", "nas", "com", "sobre", "que", "e",
  "ou", "para", "por", "a", "o", "os", "as", "me", "quero",
  "procuro", "filme", "filmes", "serie", "series", "historia",
  "histórias", "onde", "quando", "muito", "mais", "tipo",
]);

function normalize(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get("q")?.trim();
  const type = req.nextUrl.searchParams.get("type") || "all";

  if (!q || q.length < 2) {
    return NextResponse.json({ results: [] });
  }

  try {
    const normalized = normalize(q);
    const matched = Object.entries(genres).find(([word]) =>
      normalized.includes(word)
    )?.[1];

    const words = normalized
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((word) => word.length > 2 && !stopWords.has(word));

    const keywordTerms = new Set<string>();

    for (const word of words) {
      const mapped = concepts[word];
      if (mapped) mapped.forEach((term) => keywordTerms.add(term));
    }

    const keywordNames = [...keywordTerms].slice(0, 6);

    const keywordResponses = await Promise.all(
      keywordNames.map(async (term) => {
        try {
          const data = await tmdb<{ results: Keyword[] }>("/search/keyword", {
            query: term,
          });
          return data.results?.slice(0, 2) || [];
        } catch {
          return [];
        }
      })
    );

    const keywordIds = [
      ...new Set(keywordResponses.flat().map((item) => item.id)),
    ].slice(0, 8);

    const tasks: Promise<{ results: Item[] }>[] = [];

    const keywordFilter = keywordIds.length
      ? keywordIds.join("|")
      : undefined;

    if (type !== "tv") {
      if (keywordFilter || matched?.movie) {
        tasks.push(
          tmdb("/discover/movie", {
            ...(matched?.movie ? { with_genres: String(matched.movie) } : {}),
            ...(keywordFilter ? { with_keywords: keywordFilter } : {}),
            language: "pt-BR",
            sort_by: "popularity.desc",
            "vote_count.gte": "5",
            page: "1",
          })
        );
      }
    }

    if (type !== "movie") {
      if (keywordFilter || matched?.tv) {
        tasks.push(
          tmdb("/discover/tv", {
            ...(matched?.tv ? { with_genres: String(matched.tv) } : {}),
            ...(keywordFilter ? { with_keywords: keywordFilter } : {}),
            language: "pt-BR",
            sort_by: "popularity.desc",
            "vote_count.gte": "5",
            page: "1",
          })
        );
      }
    }

    // Pesquisa direta por título quando não parece uma descrição.
    const isDescription = keywordNames.length > 0 ||
      words.length > 4 || normalized.includes("sobre");

    if (!isDescription && !matched) {
      const search = await tmdb<{ results: Item[] }>("/search/multi", {
        query: q,
        language: "pt-BR",
        include_adult: "false",
      });

      const direct = (search.results || []).filter(
        (item) => item.media_type === "movie" || item.media_type === "tv"
      );

      const results = direct
        .filter((item) => type === "all" || item.media_type === type)
        .slice(0, 30);

      return NextResponse.json({ results });
    }

    const discovered = await Promise.all(tasks);

    const combined = discovered.flatMap((response, index) =>
      (response.results || []).map((item) => ({
        ...item,
        media_type: type === "tv" ? "tv" :
          type === "movie" ? "movie" :
          index === 0 && !matched?.tv ? "movie" :
          item.title ? "movie" : "tv",
      }))
    );

    const unique = Array.from(
      new Map(
        combined.map((item) => [`${item.media_type}-${item.id}`, item])
      ).values()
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
