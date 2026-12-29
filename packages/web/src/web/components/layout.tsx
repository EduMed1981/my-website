import { Link, useLocation } from "wouter";
import { ClipboardCheck, LogOut, Search, Stethoscope, Settings } from "lucide-react";
import { useLogout } from "../queries/auth";
import { useProgressSummary } from "../queries/catalog";
import { cn } from "../lib/utils";
import { EXAM_LEAVE_MESSAGE, getExamLeaveGuard } from "../lib/exam-guard";

interface LayoutProps {
  user: { id: number; name: string; role: string };
  children: React.ReactNode;
}

export function Layout({ user, children }: LayoutProps) {
  const [location, navigate] = useLocation();
  const logout = useLogout();
  const summary = useProgressSummary();

  // Во время активной симуляции уход со страницы требует подтверждения и ставит экзамен на паузу.
  const confirmExamLeave = (proceed: () => void) => {
    const guard = getExamLeaveGuard();
    if (!guard || !location.startsWith("/simulation")) return proceed();
    if (!window.confirm(EXAM_LEAVE_MESSAGE)) return;
    void guard().then(proceed);
  };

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
                  onClick={(e: React.MouseEvent) => {
                    if (!getExamLeaveGuard() || link.to === location) return;
                    e.preventDefault();
                    confirmExamLeave(() => navigate(link.to));
                  }}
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
              onClick={() => confirmExamLeave(() => logout.mutate({}))}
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
