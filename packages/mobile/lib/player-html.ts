/**
 * HTML-Hülle für den Videorahmen in der App.
 * Es gibt keine YouTube-Bedienelemente, keinen Titel, kein Kontextmenü und
 * keinen Weg zum Herunterladen — nur die reine Videofläche; alle Bedienelemente
 * zeichnet die App selbst darüber.
 */
export function buildPlayerHtml(videoId: string) {
  return `<!doctype html>
<html>
  <head>
    <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
    <style>
      html, body { margin: 0; padding: 0; background: #000; overflow: hidden; height: 100%; }
      #host { position: absolute; inset: 0; }
      iframe { width: 100%; height: 100%; border: 0; }
      * { -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }
    </style>
  </head>
  <body>
    <div id="host"></div>
    <script>
      var player = null;
      var timer = null;

      function send(message) {
        var payload = JSON.stringify(message);
        if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(payload);
      }

      function tick() {
        if (!player || !player.getCurrentTime) return;
        send({ type: "time", current: player.getCurrentTime() || 0, duration: player.getDuration() || 0 });
      }

      window.edumedCommand = function (name, value) {
        if (!player) return;
        try {
          if (name === "play") player.playVideo();
          if (name === "pause") player.pauseVideo();
          if (name === "seek") { player.seekTo(value, true); }
          if (name === "rate") player.setPlaybackRate(value);
        } catch (error) {}
      };

      function onYouTubeIframeAPIReady() {
        player = new YT.Player("host", {
          videoId: ${JSON.stringify(videoId)},
          host: "https://www.youtube-nocookie.com",
          playerVars: {
            controls: 0,
            modestbranding: 1,
            rel: 0,
            fs: 0,
            disablekb: 1,
            iv_load_policy: 3,
            playsinline: 1
          },
          events: {
            onReady: function (event) {
              send({ type: "ready", duration: event.target.getDuration() || 0 });
              if (timer) clearInterval(timer);
              timer = setInterval(tick, 500);
            },
            onStateChange: function (event) {
              send({ type: "state", state: event.data, duration: (player.getDuration && player.getDuration()) || 0 });
            },
            onError: function () {
              send({ type: "error" });
            }
          }
        });
      }
      window.onYouTubeIframeAPIReady = onYouTubeIframeAPIReady;
    </script>
    <script src="https://www.youtube.com/iframe_api"></script>
  </body>
</html>`;
}

export function formatTime(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) seconds = 0;
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (value: number) => String(value).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}
