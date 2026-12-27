import { useEffect, useRef, useState } from "react";
import {
  Pause,
  Play,
  Maximize,
  Minimize,
  Volume2,
  VolumeX,
  RotateCcw,
  Loader2,
  VideoOff,
} from "lucide-react";
import { formatTime, loadYouTubeApi } from "../lib/youtube";
import { useMe } from "../queries/auth";

interface PlayerProps {
  youtubeId: string;
  onEnded?: () => void;
}

const SPEEDS = [0.75, 1, 1.25, 1.5, 2];

/** Водяной знак: 5 секунд показа каждые 15 минут воспроизведения. */
const WATERMARK_PERIOD = 900;
const WATERMARK_SHOWN = 5;
const WATERMARK_SPOTS = [
  { top: "6%", right: "5%" },
  { bottom: "12%", left: "6%" },
  { top: "45%", right: "8%" },
  { top: "8%", left: "7%" },
  { bottom: "14%", right: "6%" },
] as const;

/**
 * Плеер на YouTube IFrame API с собственными элементами управления.
 * Родная панель YouTube отключена (controls=0), клики по iframe перехватываются,
 * контекстное меню заблокировано — на странице нет заголовка ролика,
 * ссылки «Смотреть на YouTube», меню «…» и любых путей к скачиванию.
 */
export function Player({ youtubeId, onEnded }: PlayerProps) {
  const { data: me } = useMe();
  const hostRef = useRef<HTMLDivElement>(null);
  const shellRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<any>(null);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(100);
  const [speed, setSpeed] = useState(1);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  /** Ersatz-Vollbild für iOS: Safari und Chrome auf dem iPhone kennen die
      Fullscreen API für beliebige Elemente nicht, deshalb legen wir den Player
      dort als fixe Ebene über die Seite. */
  const [pseudoFull, setPseudoFull] = useState(false);
  /** Hochformat des Geräts: im Ersatz-Vollbild wird der Player dann um 90°
      gedreht, damit das Bild quer steht. iOS erlaubt Webseiten keine
      Orientierungssperre, und bei aktivierter Drehsperre dreht sich die Seite
      beim Kippen des Telefons gar nicht mit. */
  const [portrait, setPortrait] = useState(false);
  const [seeking, setSeeking] = useState(false);
  /** true пока ролик ни разу не запускали или он завершился — держим постер поверх iframe */
  const [covered, setCovered] = useState(true);

  useEffect(() => {
    let disposed = false;
    setReady(false);
    setPlaying(false);
    setCurrent(0);
    setDuration(0);
    setCovered(true);

    if (!youtubeId) return;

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
            setReady(true);
            setDuration(event.target.getDuration() ?? 0);
            setVolume(Math.round(event.target.getVolume() ?? 100));
          },
          onStateChange: (event: any) => {
            if (disposed) return;
            const state = event.data;
            setPlaying(state === 1);
            if (state === 1) {
              setDuration(event.target.getDuration() ?? 0);
              setCovered(false);
            }
            if (state === 0) {
              // Завершение: возвращаем постер, чтобы не показывалась сетка
              // «похожие видео» с ссылками на YouTube.
              try {
                event.target.pauseVideo?.();
                event.target.seekTo?.(0, true);
              } catch {
                /* ignore */
              }
              setCurrent(0);
              setPlaying(false);
              setCovered(true);
              onEnded?.();
            }
          },
        },
      });
    });

    return () => {
      disposed = true;
      try {
        playerRef.current?.destroy?.();
      } catch {
        /* ignore */
      }
      playerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [youtubeId]);

  useEffect(() => {
    const id = window.setInterval(() => {
      const player = playerRef.current;
      if (!player?.getCurrentTime || seeking) return;
      setCurrent(player.getCurrentTime() ?? 0);
      const total = player.getDuration?.() ?? 0;
      if (total && total !== duration) setDuration(total);
    }, 500);
    return () => window.clearInterval(id);
  }, [seeking, duration]);

  useEffect(() => {
    const handler = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", handler);
    document.addEventListener("webkitfullscreenchange", handler);
    return () => {
      document.removeEventListener("fullscreenchange", handler);
      document.removeEventListener("webkitfullscreenchange", handler);
    };
  }, []);

  /* Ersatz-Vollbild: Seite dahinter nicht scrollen lassen, Escape beendet es,
     und bei jeder Größen- oder Lageänderung die Ausrichtung neu bestimmen. */
  useEffect(() => {
    if (!pseudoFull) return;
    const measure = () => setPortrait(window.innerHeight > window.innerWidth);
    measure();
    window.addEventListener("resize", measure);
    window.addEventListener("orientationchange", measure);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.body.classList.add("player-fullscreen");
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPseudoFull(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      document.body.classList.remove("player-fullscreen");
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", measure);
      window.removeEventListener("orientationchange", measure);
    };
  }, [pseudoFull]);

  const start = () => {
    setCovered(false);
    playerRef.current?.playVideo?.();
  };

  const togglePlay = () => {
    const player = playerRef.current;
    if (!player) return;
    if (playing) {
      player.pauseVideo();
    } else {
      setCovered(false);
      player.playVideo();
    }
  };

  const seekTo = (value: number) => {
    setCovered(false);
    playerRef.current?.seekTo?.(value, true);
    setCurrent(value);
  };

  const toggleMute = () => {
    const player = playerRef.current;
    if (!player) return;
    if (muted) {
      player.unMute();
      setMuted(false);
    } else {
      player.mute();
      setMuted(true);
    }
  };

  const changeVolume = (value: number) => {
    setVolume(value);
    playerRef.current?.setVolume?.(value);
    if (value === 0) {
      playerRef.current?.mute?.();
      setMuted(true);
    } else if (muted) {
      playerRef.current?.unMute?.();
      setMuted(false);
    }
  };

  const changeSpeed = () => {
    const nextIndex = (SPEEDS.indexOf(speed) + 1) % SPEEDS.length;
    const next = SPEEDS[nextIndex];
    setSpeed(next);
    playerRef.current?.setPlaybackRate?.(next);
  };

  const toggleFullscreen = () => {
    const shell = shellRef.current as any;
    const doc = document as any;
    const request = shell?.requestFullscreen ?? shell?.webkitRequestFullscreen;
    const exit = doc.exitFullscreen ?? doc.webkitExitFullscreen;
    const nativeActive = Boolean(
      document.fullscreenElement ?? doc.webkitFullscreenElement,
    );

    if (nativeActive) {
      void exit?.call(document);
      return;
    }
    if (pseudoFull) {
      setPseudoFull(false);
      return;
    }
    /* Auf dem iPhone fehlt die Fullscreen API komplett (Safari und Chrome
       nutzen dieselbe WebKit-Engine) — dann greift das Ersatz-Vollbild. */
    if (!request || doc.fullscreenEnabled === false) {
      setPseudoFull(true);
      return;
    }
    try {
      const result = request.call(shell);
      if (result?.catch) result.catch(() => setPseudoFull(true));
    } catch {
      setPseudoFull(true);
    }
  };

  if (!youtubeId) {
    return (
      <div className="card flex aspect-video w-full flex-col items-center justify-center gap-3 bg-muted text-muted-foreground">
        <VideoOff className="size-6" strokeWidth={1.5} />
        <p className="text-sm">
          Für diese Lektion wurde noch kein Video hinterlegt
        </p>
      </div>
    );
  }

  const expanded = fullscreen || pseudoFull;
  /* Steht das Telefon hochkant, wird der Player im Ersatz-Vollbild gedreht —
     dreht der Nutzer das Gerät und dreht die Seite mit, entfällt das wieder. */
  const rotated = pseudoFull && portrait;
  const progress = duration > 0 ? (current / duration) * 100 : 0;
  const mark = me ? [me.name, me.code].filter(Boolean).join(" · ") : "";

  /* Водяной знак: 5 секунд в начале ролика, затем 5 секунд каждые 15 минут
     воспроизведения. Позиция меняется от показа к показу. */
  const cycle = Math.floor(current / WATERMARK_PERIOD);
  const markVisible = !covered && current % WATERMARK_PERIOD < WATERMARK_SHOWN;
  const markSpot = WATERMARK_SPOTS[cycle % WATERMARK_SPOTS.length];

  return (
    <div
      ref={shellRef}
      className={
        expanded
          ? "no-select flex flex-col overflow-hidden bg-black" +
            (pseudoFull ? " fixed left-0 top-0 z-50" : " size-full")
          : "no-select overflow-hidden rounded-card border border-border bg-black"
      }
      style={
        pseudoFull
          ? rotated
            ? /* Querformat erzwingen: Der Player ist so hoch wie der Bildschirm
                 breit ist und umgekehrt, dann um 90° um die linke obere Ecke
                 gedreht und zurück in den Bildschirm geschoben. */
              {
                width: "100dvh",
                height: "100vw",
                transformOrigin: "0 0",
                transform: "translate(100vw, 0) rotate(90deg)",
              }
            : { width: "100vw", height: "100dvh" }
          : undefined
      }
      onContextMenu={(event) => event.preventDefault()}
    >
      <div
        className={
          expanded
            ? "relative min-h-0 w-full flex-1"
            : "relative aspect-video w-full"
        }
      >
        <div className="pointer-events-none absolute inset-0 [&>iframe]:size-full">
          <div ref={hostRef} className="size-full" />
        </div>

        {covered ? (
          /* Непрозрачный постер поверх iframe: до старта и после финала
             родные оверлеи YouTube (заголовок, «Смотреть на YouTube»,
             ссылка на ролик, похожие видео) полностью скрыты. */
          <button
            type="button"
            aria-label="Abspielen"
            disabled={!ready}
            onClick={start}
            className="absolute inset-0 z-20 flex items-center justify-center bg-black bg-cover bg-center"
            style={{
              backgroundImage: `url(https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg)`,
            }}
          >
            <span className="absolute inset-0 bg-black/45" />
            {ready ? (
              <span className="relative flex size-16 items-center justify-center rounded-full bg-black/60 text-white transition-colors hover:bg-black/75">
                <Play className="size-7 translate-x-0.5" strokeWidth={1.5} />
              </span>
            ) : (
              <Loader2
                className="relative size-8 animate-spin text-white/80"
                strokeWidth={1.5}
              />
            )}
          </button>
        ) : (
          /* Перехват клика по видео: родные оверлеи YouTube недоступны */
          <button
            type="button"
            aria-label={playing ? "Pause" : "Abspielen"}
            onClick={togglePlay}
            className="absolute inset-0 z-10 flex items-center justify-center bg-transparent"
          >
            {!playing ? (
              <span className="flex size-16 items-center justify-center rounded-full bg-black/55 text-white transition-colors hover:bg-black/70">
                <Play className="size-7 translate-x-0.5" strokeWidth={1.5} />
              </span>
            ) : null}
          </button>
        )}

        {/* Имя студента и его код доступа. Клики пропускает насквозь,
            попадёт в любую запись экрана. */}
        {mark ? (
          <div className="pointer-events-none absolute inset-0 z-30 overflow-hidden">
            <span
              className="watermark absolute whitespace-nowrap text-[15px] font-semibold tracking-wide text-white/70"
              style={{ ...markSpot, opacity: markVisible ? 1 : 0 }}
            >
              {mark}
            </span>
          </div>
        ) : null}
      </div>

      <div
        className="shrink-0 bg-[#101816] px-3 pb-3 pt-2 text-white"
        style={
          pseudoFull
            ? {
                paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 12px)",
                paddingLeft: "calc(env(safe-area-inset-left, 0px) + 12px)",
                paddingRight: "calc(env(safe-area-inset-right, 0px) + 12px)",
              }
            : undefined
        }
      >
        <input
          type="range"
          min={0}
          max={Math.max(duration, 1)}
          step={1}
          value={Math.min(current, duration || 1)}
          onMouseDown={() => setSeeking(true)}
          onTouchStart={() => setSeeking(true)}
          onChange={(event) => setCurrent(Number(event.target.value))}
          onMouseUp={(event) => {
            setSeeking(false);
            seekTo(Number((event.target as HTMLInputElement).value));
          }}
          onTouchEnd={(event) => {
            setSeeking(false);
            seekTo(Number((event.target as HTMLInputElement).value));
          }}
          aria-label="Fortschritt"
          className={
            (expanded
              ? "h-2.5 [&::-webkit-slider-thumb]:size-5 "
              : "h-1.5 [&::-webkit-slider-thumb]:size-3 ") +
            `w-full cursor-pointer appearance-none rounded-full bg-white/25 accent-white
            [&::-webkit-slider-thumb]:appearance-none
            [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white`
          }
          style={{
            background: `linear-gradient(to right, #7fb8ae ${progress}%, rgba(255,255,255,0.25) ${progress}%)`,
          }}
        />

        <div className="mt-2 flex items-center gap-3 text-[13px]">
          <button
            type="button"
            onClick={togglePlay}
            aria-label={playing ? "Pause" : "Abspielen"}
            className="text-white/90 transition-colors hover:text-white"
          >
            {playing ? (
              <Pause className="size-5" strokeWidth={1.5} />
            ) : (
              <Play className="size-5" strokeWidth={1.5} />
            )}
          </button>

          <button
            type="button"
            onClick={() => seekTo(Math.max(current - 10, 0))}
            aria-label="10 Sekunden zurück"
            className="text-white/70 transition-colors hover:text-white"
          >
            <RotateCcw className="size-4" strokeWidth={1.5} />
          </button>

          <span className="tabular-nums text-white/70">
            {formatTime(current)} / {formatTime(duration)}
          </span>

          <div className="ml-auto flex items-center gap-2">
            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? "Ton einschalten" : "Ton ausschalten"}
              className="text-white/70 transition-colors hover:text-white"
            >
              {muted || volume === 0 ? (
                <VolumeX className="size-4" strokeWidth={1.5} />
              ) : (
                <Volume2 className="size-4" strokeWidth={1.5} />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={100}
              value={muted ? 0 : volume}
              onChange={(event) => changeVolume(Number(event.target.value))}
              aria-label="Lautstärke"
              className="hidden h-1 w-20 cursor-pointer appearance-none rounded-full bg-white/25 sm:block
                [&::-webkit-slider-thumb]:size-2.5 [&::-webkit-slider-thumb]:appearance-none
                [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white"
            />
            <button
              type="button"
              onClick={changeSpeed}
              className="rounded border border-white/25 px-2 py-0.5 tabular-nums text-white/80 transition-colors hover:text-white"
            >
              {speed}×
            </button>
            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={expanded ? "Vollbild beenden" : "Vollbild"}
              className="text-white/70 transition-colors hover:text-white"
            >
              {expanded ? (
                <Minimize className="size-4" strokeWidth={1.5} />
              ) : (
                <Maximize className="size-4" strokeWidth={1.5} />
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
