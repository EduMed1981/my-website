import { useState } from "react";
import { Link } from "wouter";
import { Check, Clock, Search as SearchIcon } from "lucide-react";
import { Input, Loader } from "../components/ui/primitives";
import { useSearchLessons } from "../queries/catalog";

export default function SearchPage() {
  const [query, setQuery] = useState("");
  const results = useSearchLessons(query);

  return (
    <div className="rise max-w-[820px]">
      <h1 className="text-[30px] leading-tight">Lektionen durchsuchen</h1>
      <p className="mt-2 text-muted-foreground">
        Suche nach Titel, Beschreibung, Kurs oder Modul.
      </p>

      <div className="relative mt-6">
        <SearchIcon
          className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          strokeWidth={1.6}
        />
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Zum Beispiel: Entzündung, Antibiotika, Herz"
          className="pl-9"
          aria-label="Suchbegriff"
        />
      </div>

      {query.trim().length > 0 && query.trim().length < 2 ? (
        <p className="mt-6 text-sm text-muted-foreground">Bitte mindestens 2 Zeichen eingeben.</p>
      ) : null}

      {results.isLoading && query.trim().length >= 2 ? <Loader label="Suche läuft…" /> : null}

      {results.data?.length === 0 && query.trim().length >= 2 ? (
        <p className="mt-6 text-sm text-muted-foreground">Nichts gefunden.</p>
      ) : null}

      <ul className="mt-6 space-y-2">
        {results.data?.map((item) => (
          <li key={item.id}>
            <Link
              to={`/lessons/${item.id}`}
              className="card flex items-start gap-3 p-4 transition-colors hover:border-primary"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] text-muted-foreground">
                  {item.courseTitle} · {item.moduleTitle}
                </span>
                <span className="mt-0.5 flex items-center gap-2 text-[15px]">
                  {item.title}
                  {item.completed ? (
                    <Check className="size-4 shrink-0 text-success" strokeWidth={2} />
                  ) : null}
                </span>
                {item.description ? (
                  <span className="mt-1 block line-clamp-2 text-[13px] text-muted-foreground">
                    {item.description}
                  </span>
                ) : null}
              </span>
              {item.durationMin > 0 ? (
                <span className="flex shrink-0 items-center gap-1 text-[13px] text-muted-foreground">
                  <Clock className="size-3.5" strokeWidth={1.6} />
                  {item.durationMin} Min.
                </span>
              ) : null}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
