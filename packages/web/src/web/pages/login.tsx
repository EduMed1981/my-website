import { useState } from "react";
import { KeyRound, Stethoscope } from "lucide-react";
import { Button, Input } from "../components/ui/primitives";
import { useLogin } from "../queries/auth";

export default function LoginPage() {
  const login = useLogin();
  const [code, setCode] = useState("");
  const [name, setName] = useState("");

  const error = login.error as { message?: string } | null;

  return (
    <div className="flex min-h-screen items-center justify-center px-6 py-12">
      <div className="w-full max-w-[400px] rise">
        <div className="mb-8 flex items-center gap-2">
          <Stethoscope className="size-5 text-primary" strokeWidth={1.6} />
          <span className="font-serif text-xl font-semibold tracking-tight">EduMed</span>
        </div>

        <h1 className="text-[27px] leading-tight">Вход в кабинет</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Доступ к видеоурокам открывается по инвайт-коду от преподавателя.
        </p>

        <form
          className="card mt-7 space-y-4 p-5"
          onSubmit={(event) => {
            event.preventDefault();
            login.mutate({ code, name });
          }}
        >
          <div className="block">
            <label htmlFor="access-code" className="mb-1.5 block text-[13px] text-muted-foreground">
              Код доступа
            </label>
            <Input
              id="access-code"
              value={code}
              onChange={(event) => setCode(event.target.value.toUpperCase())}
              placeholder="MED-XXXX-XXXX"
              autoComplete="off"
              spellCheck={false}
              required
              className="font-mono tracking-[0.06em] uppercase"
            />
          </div>

          <div className="block">
            <label htmlFor="student-name" className="mb-1.5 block text-[13px] text-muted-foreground">
              Имя и фамилия
            </label>
            <Input
              id="student-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Иван Петров"
              autoComplete="name"
              required
            />
          </div>

          {error ? (
            <p className="rounded-control bg-[#fbeeec] px-3 py-2 text-[13px] text-destructive">
              {error.message ?? "Не удалось войти"}
            </p>
          ) : null}

          <Button type="submit" loading={login.isPending} className="w-full">
            {!login.isPending ? <KeyRound className="size-4" strokeWidth={1.6} /> : null}
            Войти
          </Button>
        </form>

        <p className="mt-4 text-[13px] text-muted-foreground">
          Демо-код для просмотра: <span className="font-mono">MED-DEMO</span> · код администратора:{" "}
          <span className="font-mono">MED-ADMIN</span>
        </p>
      </div>
    </div>
  );
}
