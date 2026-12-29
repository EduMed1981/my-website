import { useEffect, useRef, useState } from "react";
import { loadYouTubeApi } from "../lib/youtube";

/** Länge des Ausschnitts in Sekunden. */
export const TRAILER_SECONDS = 120;

type Phase = "loading" | "poster" | "playing" | "ended" | "error";

/**
 * Demo-Ausschnitt: Start in der Mitte des Videos (die Dauer liefert YouTube selbst),
 * Stopp nach TRAILER_SECONDS. Die Wiedergabe startet erst per Klick, ohne seekTo/pause
 * beim Laden. Das ist das Muster, das auch auf mobilen Browsern im Hauptplayer funktioniert.
 */
export function TrailerPlayer({ youtubeId }: { youtubeId: string }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<any>(null);
  const startRef = useRef(0);
  const [phase, setPhase] = useState<Phase>("loading");
  const [errorCode, setErrorCode] = useState<number | null>(null);

  useEffect(() => {
    let disposed = false;
    let watchId: number | undefined;
    setPhase("loading");
    setErrorCode(null);

    loadYouTubeApi().then((YT) => {
      if (disposed || !hostRef.current) return;
      playerRef.current = new YT.Player(hostRef.current, {
        videoId: youtubeId,
        host: "https://www.youtube-nocookie.com",
        playerVars: {
          controls: 0,
          modestbranding: 1,
          rel: 0,
          fs: 0,
          disablekb: 1,
          iv_load_policy: 3,
          playsinline: 1,
          origin: window.location.origin,
        },
        events: {
          onReady: (event: any) => {
            if (disposed) return;
            // Kein Tastaturfokus auf den YouTube-Player (Titel-/Kanal-Links sind nicht erreichbar).
            event?.target?.getIframe?.()?.setAttribute("tabindex", "-1");
            setPhase("poster");
          },
          onError: (event: any) => {
            if (disposed) return;
            setErrorCode(Number(event?.data) || null);
            setPhase("error");
          },
          onStateChange: (event: any) => {
            if (disposed) return;
            if (event.data === 0) {
              // Video am Ende: Poster zurück, nicht die YouTube-Endkarte zeigen.
              setPhase("ended");
            }
          },
        },
      });
    });

    // Während der Wiedergabe: nach TRAILER_SECONDS stoppen.
    watchId = window.setInterval(() => {
      const player = playerRef.current;
      if (disposed || !player || typeof player.getCurrentTime !== "function") return;
      const t = Number(player.getCurrentTime() ?? 0);
      if (t >= startRef.current + TRAILER_SECONDS) {
        player.pauseVideo?.();
        setPhase("ended");
      }
    }, 300);

    return () => {
      disposed = true;
      if (watchId) window.clearInterval(watchId);
      try {
        playerRef.current?.destroy?.();
      } catch {
        /* ignore */
      }
      playerRef.current = null;
    };
  }, [youtubeId]);

  /** Klick: Position berechnen, dorthin springen und starten. Läuft im Nutzer-Klick. */
  function start() {
    const player = playerRef.current;
    if (!player) return;
    const total = Number(player.getDuration?.() ?? 0);
    startRef.current = total > TRAILER_SECONDS ? Math.floor(total / 2 - TRAILER_SECONDS / 2) : 0;
    player.seekTo(startRef.current, true);
    player.playVideo?.();
    setPhase("playing");
  }

  function replay() {
    const player = playerRef.current;
    if (!player) return;
    player.seekTo(startRef.current, true);
    player.playVideo?.();
    setPhase("playing");
  }

  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-control bg-black">
      <div ref={hostRef} className="h-full w-full" />

      {/* Schutzschicht über dem YouTube-Player: blockiert Klicks und verdeckt Titel, Kanal und YouTube-Logo. */}
      <div
        aria-hidden="true"
        className="absolute inset-0 z-[1]"
        onClick={(e) => e.preventDefault()}
        onContextMenu={(e) => e.preventDefault()}
      >
        <div className="absolute inset-x-0 top-0 h-[38%] bg-black" />
        <div className="absolute bottom-0 right-0 h-[18%] w-[48%] bg-black" />
      </div>

      {phase === "loading" ? (
        <div className="pointer-events-none absolute inset-0 z-[2] flex items-center justify-center bg-black/70 text-sm text-white">
          Ausschnitt wird vorbereitet…
        </div>
      ) : null}

      {phase === "poster" ? (
        <button
          type="button"
          onClick={start}
          className="absolute inset-0 z-[2] flex items-center justify-center bg-black/60 text-white"
          aria-label="Demo-Ausschnitt abspielen"
        >
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-white/90 text-2xl text-black">▶</span>
        </button>
      ) : null}

      {phase === "ended" ? (
        <div className="absolute inset-0 z-[2] flex flex-col items-center justify-center gap-3 bg-black/80 px-6 text-center text-sm text-white">
          <p>Der Demo-Ausschnitt ist beendet.</p>
          <p className="text-[13px] text-white/80">Das volle Video gibt es mit Zugangscode.</p>
          <button type="button" onClick={replay} className="rounded-control bg-white px-4 py-2 text-black">
            Nochmal ansehen
          </button>
        </div>
      ) : null}

      {phase === "error" ? (
        <div className="absolute inset-0 z-[2] flex flex-col items-center justify-center gap-2 bg-black/80 px-6 text-center text-sm text-white">
          <p>Der Ausschnitt konnte nicht abgespielt werden.</p>
          {errorCode ? <p className="text-[12px] text-white/70">Fehlercode {errorCode}</p> : null}
        </div>
      ) : null}
    </div>
  );
}
