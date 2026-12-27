import { forwardRef, useImperativeHandle, useRef } from "react";
import { StyleSheet, View } from "react-native";
import { WebView } from "react-native-webview";
import { buildPlayerHtml } from "@/lib/player-html";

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

/**
 * Nativer Videorahmen: WebView ohne jegliche YouTube-Oberfläche.
 * Berührungen gehen nicht an den Rahmen (pointerEvents="none") — bedient wird
 * ausschließlich über die App-eigene Leiste darüber.
 */
export const VideoFrame = forwardRef<FrameHandle, FrameProps>(
  function VideoFrame({ videoId, onReady, onState, onTime, onError }, ref) {
    const webRef = useRef<WebView>(null);

    const run = (name: string, value?: number) => {
      webRef.current?.injectJavaScript(
        `window.edumedCommand && window.edumedCommand(${JSON.stringify(name)}, ${value ?? 0}); true;`,
      );
    };

    useImperativeHandle(ref, () => ({
      play: () => run("play"),
      pause: () => run("pause"),
      seek: (seconds: number) => run("seek", seconds),
      setRate: (rate: number) => run("rate", rate),
    }));

    return (
      <View
        style={[StyleSheet.absoluteFill, { backgroundColor: "#000" }]}
        pointerEvents="none"
      >
        <WebView
          ref={webRef}
          originWhitelist={["*"]}
          source={{
            html: buildPlayerHtml(videoId),
            baseUrl: "https://www.edu-med.net",
          }}
          style={{ flex: 1, backgroundColor: "#000" }}
          javaScriptEnabled
          domStorageEnabled
          allowsInlineMediaPlayback
          mediaPlaybackRequiresUserAction={false}
          allowsFullscreenVideo={false}
          setSupportMultipleWindows={false}
          scrollEnabled={false}
          bounces={false}
          onMessage={(event) => {
            try {
              const data = JSON.parse(event.nativeEvent.data);
              if (data.type === "ready") onReady(Number(data.duration) || 0);
              if (data.type === "state")
                onState(Number(data.state), Number(data.duration) || 0);
              if (data.type === "time")
                onTime(Number(data.current) || 0, Number(data.duration) || 0);
              if (data.type === "error") onError?.();
            } catch {
              /* ignore */
            }
          }}
        />
      </View>
    );
  },
);
