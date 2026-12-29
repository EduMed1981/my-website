import { Link, useLocation } from "wouter";
import { ClipboardCheck, LogOut, Search, Stethoscope, Settings } from "lucide-react";
import { useLogout } from "../queries/auth";
import { useProgressSummary } from "../queries/catalog";
import { cn } from "../lib/utils";

interface LayoutProps {
  user: { id: number; name: string; role: string };
  children: React.ReactNode;
}

export function Layout({ user, children }: LayoutProps) {
  const [location] = useLocation();
  const logout = useLogout();
  const summary = useProgressSummary();

  const links = [
    { to: "/", label: "Kurse" },
    { to: "/search", label: "Suche", icon: Search },
    ...(user.role === "student" ? [{ to: "/simulation", label: "Prüfung", icon: ClipboardCheck }] : []),
    ...(user.role === "admin" ? [{ to: "/admin", label: "Verwaltung", icon: Settings }] : []),
  ];

  return (
    <div className="min-h-screen">
      <header className="border-b border-border bg-surface">
        <div className="container-page flex h-16 items-center gap-6">
          <Link to="/" className="flex items-center gap-2">
            <Stethoscope className="size-5 text-primary" strokeWidth={1.6} />
            <span className="font-serif text-lg font-semibold tracking-tight">EduMed</span>
          </Link>

          <nav className="flex items-center gap-1">
            {links.map((link) => {
              const active = link.to === "/" ? location === "/" : location.startsWith(link.to);
              return (
                <Link
                  key={link.to}
                  to={link.to}
                  className={cn(
                    "flex items-center gap-1.5 rounded-control px-3 py-1.5 text-sm transition-colors",
                    active
                      ? "bg-primary-soft text-primary"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {link.icon ? <link.icon className="size-4" strokeWidth={1.6} /> : null}
                  {link.label}
                </Link>
              );
            })}
          </nav>

          <div className="ml-auto flex items-center gap-4">
            {summary.data ? (
              <span className="hidden text-[13px] text-muted-foreground sm:block">
                {summary.data.done} von {summary.data.total} abgeschlossen
              </span>
            ) : null}
            <span className="hidden text-sm sm:block">{user.name}</span>
            <button
              type="button"
              onClick={() => logout.mutate({})}
              aria-label="Abmelden"
              className="text-muted-foreground transition-colors hover:text-destructive"
            >
              <LogOut className="size-4" strokeWidth={1.6} />
            </button>
          </div>
        </div>
      </header>

      <main className="container-page py-10">{children}</main>

      <footer className="border-t border-border py-6">
        <div className="container-page text-[13px] text-muted-foreground">
          EduMed — Lernvideos. Zugang nur mit Einladungscode, die Weitergabe der Aufzeichnungen ist untersagt.
        </div>
      </footer>
    </div>
  );
}
