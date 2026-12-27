import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";

export interface FrameHandle {
  play: () => void;
  pause: () => void;
  seek: (seconds: number) => void;
  setRate: (rate: number) => void;
}

export interface FrameProps {
  videoId: string;
  onReady: (duration: number) => void;
  onState: (state: number, duration: number) => void;
  onTime: (current: number, duration: number) => void;
  /** Das Video konnte nicht geladen oder abgespielt werden. */
  onError?: () => void;
}

let apiPromise: Promise<any> | null = null;

/** Lädt die YouTube-IFrame-API einmal pro Seite (nur Web-Vorschau). */
function loadYouTubeApi(): Promise<any> {
  const globalWindow = window as any;
  if (globalWindow.YT?.Player) return Promise.resolve(globalWindow.YT);
  if (apiPromise) return apiPromise;

  apiPromise = new Promise((resolve) => {
    const previous = globalWindow.onYouTubeIframeAPIReady;
    globalWindow.onYouTubeIframeAPIReady = () => {
      previous?.();
      resolve(globalWindow.YT);
    };
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    document.head.appendChild(script);
  });
  return apiPromise;
}

/** Web-Vorschau: derselbe Rahmen ohne YouTube-Oberfläche, gesteuert von der App-Leiste. */
export const VideoFrame = forwardRef<FrameHandle, FrameProps>(
  function VideoFrame({ videoId, onReady, onState, onTime, onError }, ref) {
    const hostRef = useRef<HTMLDivElement>(null);
    const playerRef = useRef<any>(null);
    const callbacks = useRef({ onReady, onState, onTime, onError });
    callbacks.current = { onReady, onState, onTime, onError };

    useEffect(() => {
      let disposed = false;
      let timer: number | undefined;

      loadYouTubeApi().then((YT) => {
        if (disposed || !hostRef.current) return;
        playerRef.current = new YT.Player(hostRef.current, {
          videoId,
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
              callbacks.current.onReady(event.target.getDuration() ?? 0);
              timer = window.setInterval(() => {
                const player = playerRef.current;
                if (!player?.getCurrentTime) return;
                callbacks.current.onTime(
                  player.getCurrentTime() ?? 0,
                  player.getDuration() ?? 0,
                );
              }, 500);
            },
            onStateChange: (event: any) => {
              if (disposed) return;
              callbacks.current.onState(
                event.data,
                event.target.getDuration?.() ?? 0,
              );
            },
            onError: () => {
              if (disposed) return;
              callbacks.current.onError?.();
            },
          },
        });
      });

      return () => {
        disposed = true;
        if (timer) window.clearInterval(timer);
        try {
          playerRef.current?.destroy?.();
        } catch {
          /* ignore */
        }
        playerRef.current = null;
      };
    }, [videoId]);

    useImperativeHandle(ref, () => ({
      play: () => playerRef.current?.playVideo?.(),
      pause: () => playerRef.current?.pauseVideo?.(),
      seek: (seconds: number) => playerRef.current?.seekTo?.(seconds, true),
      setRate: (rate: number) => playerRef.current?.setPlaybackRate?.(rate),
    }));

    return (
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: "#000",
          pointerEvents: "none",
        }}
      >
        <div ref={hostRef} style={{ width: "100%", height: "100%" }} />
      </div>
    );
  },
);
