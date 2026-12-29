"use client";

import { useState } from "react";
import Link from "next/link";
import "./radar.css";

type Film = {
  id: number;
  title?: string;
  name?: string;
  overview?: string;
  poster_path: string | null;
  vote_average: number;
  release_date?: string;
  first_air_date?: string;
  media_type: string;
};

const suggestions = [
  "Um terror em que amigos ficam presos em um acampamento",
  "Suspense sobre uma investigação criminal cheia de segredos",
  "Romance adolescente com triângulo amoroso",
  "Filmes sobre viagem no tempo e realidades paralelas",
  "Uma comédia sobre reencontrar o primeiro amor",
  "Histórias de sobrevivência em lugares isolados",
];

export default function RadarPage() {
  const [query, setQuery] = useState("");
  const [type, setType] = useState("all");
  const [results, setResults] = useState<Film[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState("");

  async function search(value = query) {
    if (value.trim().length < 2 || loading) return;
    setQuery(value);
    setLoading(true);
    setError("");
    setSearched(true);

    try {
      const response = await fetch(
        `/api/radar?q=${encodeURIComponent(value)}&type=${type}`
      );
      if (!response.ok) throw new Error("Busca indisponível");
      const data = await response.json();
      setResults(data.results || []);
    } catch {
      setError("Não conseguimos encontrar resultados. Tente novamente.");
      setResults([]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="radar">
      <header className="radar-nav">
        <Link href="/" className="radar-brand">CINEMAGIC<span>.</span></Link>
        <Link href="/" className="radar-back">← Voltar ao início</Link>
      </header>

      <section className="radar-hero">
        <div className="radar-kicker">CINEMAGIC ORIGINAL · DESCOBERTA</div>
        <div className="radar-orbit">✳</div>
        <h1>Seu próximo filme<br />está no <em>RADAR.</em></h1>
        <p>
          Descreva uma história, uma cena ou aquela sensação que você procura.
          A gente encontra histórias que você nem sabia que estava procurando.
        </p>

        <div className="radar-search">
          <textarea
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                search();
              }
            }}
            placeholder="Ex.: um terror psicológico em uma cidade pequena..."
            rows={3}
          />
          <div className="radar-search-bottom">
            <span>DESCREVA DO SEU JEITO</span>
            <button onClick={() => search()} disabled={loading || query.trim().length < 2}>
              {loading ? "PROCURANDO..." : "ENCONTRAR ↗"}
            </button>
          </div>
        </div>

        <div className="radar-types">
          <span>PROCURAR EM</span>
          {[
            ["all", "Filmes e séries"],
            ["movie", "Só filmes"],
            ["tv", "Só séries"],
          ].map(([value, label]) => (
            <button
              key={value}
              className={type === value ? "selected" : ""}
              onClick={() => setType(value)}
            >
              {label}
            </button>
          ))}
        </div>
      </section>

      {!searched && (
        <section className="radar-suggestions">
          <div className="radar-section-label">PRECISA DE INSPIRAÇÃO?</div>
          <h2>Comece por uma ideia.</h2>
          <div className="radar-prompt-grid">
            {suggestions.map((item, index) => (
              <button key={item} onClick={() => search(item)}>
                <span>0{index + 1}</span>{item}<b>↗</b>
              </button>
            ))}
          </div>
        </section>
      )}

      {searched && (
        <section className="radar-results">
          <div className="radar-results-head">
            <div>
              <div className="radar-section-label">SUA DESCOBERTA COMEÇA AQUI</div>
              <h2>Encontramos possibilidades.</h2>
            </div>
            <span>{results.length} RESULTADOS</span>
          </div>

          {loading && <p className="radar-message">Analisando o universo cinematográfico...</p>}
          {error && <p className="radar-message">{error}</p>}
          {!loading && !error && results.length === 0 && (
            <p className="radar-message">Nenhum resultado encontrado. Experimente descrever de outra maneira.</p>
          )}

          <div className="radar-grid">
            {results.map((film) => {
              const title = film.title || film.name || "Sem título";
              const year = (film.release_date || film.first_air_date || "").slice(0, 4);
              return (
                <article className="radar-card" key={`${film.media_type}-${film.id}`}>
                  <div className="radar-poster">
                    {film.poster_path ? (
                      <img
                        src={`https://image.tmdb.org/t/p/w500${film.poster_path}`}
                        alt={`Pôster de ${title}`}
                      />
                    ) : <div className="radar-no-poster">CINEMAGIC</div>}
                    <span className="radar-rating">★ {film.vote_average.toFixed(1)}</span>
                  </div>
                  <div className="radar-film-info">
                    <h3>{title}</h3>
                    <span>{year || "Ano desconhecido"} · {film.media_type === "tv" ? "Série" : "Filme"}</span>
                    <p>{film.overview || "Sinopse não disponível."}</p>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      <footer className="radar-footer">
        <span>CINEMAGIC RADAR</span>
        <p>O cinema sempre tem algo esperando por você.</p>
      </footer>
    </main>
  );
}
