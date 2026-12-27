import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Fonts } from "@/constants/theme";
import { formatTime } from "@/lib/player-html";
import { VideoFrame, type FrameHandle } from "@/components/video-frame";

const SPEEDS = [0.75, 1, 1.25, 1.5, 2];

/** Wasserzeichen: 5 Sekunden zu Beginn, danach 5 Sekunden alle 15 Minuten. */
const WATERMARK_PERIOD = 900;
const WATERMARK_SHOWN = 5;
const WATERMARK_SPOTS = [
  { top: "6%", right: "5%" },
  { bottom: "16%", left: "6%" },
  { top: "45%", right: "8%" },
  { top: "8%", left: "7%" },
  { bottom: "18%", right: "6%" },
] as const;

interface Props {
  videoId: string;
  /** Name und Zugangscode des Teilnehmers — erscheint als Wasserzeichen im Bild. */
  mark: string;
  onEnded?: () => void;
  /** Vollbild: der Rahmen füllt den Bildschirm, quer gedreht. */
  fullscreen?: boolean;
  onToggleFullscreen?: () => void;
}

export function LessonPlayer({
  videoId,
  mark,
  onEnded,
  fullscreen = false,
  onToggleFullscreen,
}: Props) {
  const insets = useSafeAreaInsets();
  const frame = useRef<FrameHandle>(null);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [covered, setCovered] = useState(true);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [barWidth, setBarWidth] = useState(0);
  const [starting, setStarting] = useState(false);
  const [failed, setFailed] = useState(false);
  const seekingRef = useRef(false);
  const pendingRef = useRef(0);
  const startTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  /** Wartezeit auf den tatsächlichen Start; danach gilt der Versuch als gescheitert. */
  const clearStartTimer = useCallback(() => {
    if (startTimer.current) {
      clearTimeout(startTimer.current);
      startTimer.current = null;
    }
  }, []);

  useEffect(() => clearStartTimer, [clearStartTimer]);

  useEffect(() => {
    clearStartTimer();
    setStarting(false);
    setFailed(false);
    setReady(false);
    setPlaying(false);
    setCovered(true);
    setCurrent(0);
    setDuration(0);
  }, [videoId, clearStartTimer]);

  const handleReady = useCallback((total: number) => {
    setReady(true);
    setDuration(total);
  }, []);

  const handleState = useCallback(
    (state: number, total: number) => {
      setPlaying(state === 1);
      if (state === 1) {
        clearStartTimer();
        setStarting(false);
        setFailed(false);
        setCovered(false);
        if (total) setDuration(total);
      }
      if (state === 0) {
        // Ende: Poster wieder davor, damit keine YouTube-Empfehlungen erscheinen.
        frame.current?.pause();
        frame.current?.seek(0);
        setCurrent(0);
        setPlaying(false);
        setCovered(true);
        onEnded?.();
      }
    },
    [onEnded, clearStartTimer],
  );

  const handleError = useCallback(() => {
    clearStartTimer();
    setStarting(false);
    setPlaying(false);
    setCovered(true);
    setFailed(true);
  }, [clearStartTimer]);

  const handleTime = useCallback((value: number, total: number) => {
    if (seekingRef.current) return;
    setCurrent(value);
    if (total) setDuration(total);
  }, []);

  const startPlayback = () => {
    if (!ready) return;
    clearStartTimer();
    setFailed(false);
    setStarting(true);
    frame.current?.play();
    startTimer.current = setTimeout(() => {
      startTimer.current = null;
      setStarting(false);
      setFailed(true);
    }, 8000);
  };

  const togglePlay = () => {
    if (playing) {
      frame.current?.pause();
    } else if (covered) {
      startPlayback();
    } else {
      frame.current?.play();
    }
  };

  const seekTo = useCallback(
    (value: number) => {
      const clamped = Math.max(0, Math.min(value, duration || value));
      setCurrent(clamped);
      frame.current?.seek(clamped);
    },
    [duration],
  );

  const changeSpeed = () => {
    const next = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
    setSpeed(next);
    frame.current?.setRate(next);
  };

  const panResponder = useMemo(() => {
    /** Position der Berührung auf der Leiste in Sekunden. */
    const secondsAt = (locationX: number) => {
      if (barWidth <= 0 || duration <= 0) return null;
      const ratio = Math.max(0, Math.min(1, locationX / barWidth));
      return ratio * duration;
    };

    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (event) => {
        seekingRef.current = true;
        const seconds = secondsAt(event.nativeEvent.locationX);
        if (seconds !== null) {
          pendingRef.current = seconds;
          setCurrent(seconds);
        }
      },
      onPanResponderMove: (event) => {
        const seconds = secondsAt(event.nativeEvent.locationX);
        if (seconds !== null) {
          pendingRef.current = seconds;
          setCurrent(seconds);
        }
      },
      onPanResponderRelease: (event) => {
        const seconds = secondsAt(event.nativeEvent.locationX);
        seekTo(seconds ?? pendingRef.current);
        seekingRef.current = false;
      },
      // Wird die Berührung außerhalb der Leiste beendet, gilt die letzte Position.
      onPanResponderTerminate: () => {
        seekTo(pendingRef.current);
        seekingRef.current = false;
      },
    });
  }, [barWidth, duration, seekTo]);

  if (!videoId) {
    return (
      <View style={styles.empty}>
        <Ionicons name="videocam-off-outline" size={24} color="#63706D" />
        <Text style={styles.emptyText}>
          Für diese Lektion wurde noch kein Video hinterlegt
        </Text>
      </View>
    );
  }

  const progress = duration > 0 ? Math.min(current / duration, 1) : 0;
  const cycle = Math.floor(current / WATERMARK_PERIOD);
  const markVisible = !covered && current % WATERMARK_PERIOD < WATERMARK_SHOWN;
  const markSpot = WATERMARK_SPOTS[cycle % WATERMARK_SPOTS.length];

  return (
    <View style={[styles.shell, fullscreen && styles.shellFull]}>
      <View style={[styles.stage, fullscreen && styles.stageFull]}>
        <VideoFrame
          ref={frame}
          videoId={videoId}
          onReady={handleReady}
          onState={handleState}
          onTime={handleTime}
          onError={handleError}
        />

        {covered ? (
          /* Undurchsichtiges Poster über dem Rahmen: vor dem Start und nach dem
             Ende bleibt jede YouTube-Oberfläche verdeckt. */
          <Pressable style={styles.cover} onPress={startPlayback}>
            <Image
              source={{
                uri: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
              }}
              style={StyleSheet.absoluteFill}
              resizeMode="cover"
            />
            <View
              style={[
                StyleSheet.absoluteFill,
                { backgroundColor: "rgba(0,0,0,0.45)" },
              ]}
            />
            {!ready || starting ? (
              <ActivityIndicator color="#fff" size="large" />
            ) : (
              <View style={styles.playBubble}>
                <Ionicons
                  name="play"
                  size={30}
                  color="#fff"
                  style={{ marginLeft: 3 }}
                />
              </View>
            )}
            {failed ? (
              <Text style={styles.failed}>
                Das Video lässt sich gerade nicht starten. Bitte Verbindung
                prüfen und erneut tippen.
              </Text>
            ) : null}
          </Pressable>
        ) : (
          <Pressable style={styles.tapLayer} onPress={togglePlay}>
            {!playing ? (
              <View style={styles.playBubble}>
                <Ionicons
                  name="play"
                  size={30}
                  color="#fff"
                  style={{ marginLeft: 3 }}
                />
              </View>
            ) : null}
          </Pressable>
        )}

        {mark ? (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Text
              numberOfLines={1}
              style={[
                styles.watermark,
                markSpot as object,
                { opacity: markVisible ? 0.75 : 0 },
              ]}
            >
              {mark}
            </Text>
          </View>
        ) : null}
      </View>

      <View
        style={[
          styles.controls,
          fullscreen && styles.controlsFull,
          fullscreen && {
            paddingBottom: insets.bottom + 10,
            paddingLeft: insets.left + 14,
            paddingRight: insets.right + 14,
          },
        ]}
      >
        <View
          style={[styles.track, fullscreen && styles.trackFullscreen]}
          onLayout={(event) => setBarWidth(event.nativeEvent.layout.width)}
          {...panResponder.panHandlers}
        >
          <View pointerEvents="none" style={styles.trackBase} />
          <View
            pointerEvents="none"
            style={[styles.trackFill, { width: `${progress * 100}%` }]}
          />
          <View
            pointerEvents="none"
            style={[
              styles.knob,
              fullscreen && styles.knobFull,
              {
                left: Math.max(0, progress * barWidth - (fullscreen ? 9 : 6)),
              },
            ]}
          />
        </View>

        <View style={styles.row}>
          <Pressable onPress={togglePlay} hitSlop={8}>
            <Ionicons
              name={playing ? "pause" : "play"}
              size={22}
              color="#fff"
            />
          </Pressable>
          <Pressable onPress={() => seekTo(current - 10)} hitSlop={8}>
            <Ionicons
              name="play-back"
              size={18}
              color="rgba(255,255,255,0.75)"
            />
          </Pressable>
          <Pressable onPress={() => seekTo(current + 10)} hitSlop={8}>
            <Ionicons
              name="play-forward"
              size={18}
              color="rgba(255,255,255,0.75)"
            />
          </Pressable>
          <Text style={styles.time}>
            {formatTime(current)} / {formatTime(duration)}
          </Text>
          <Pressable onPress={changeSpeed} style={styles.speed} hitSlop={8}>
            <Text style={styles.speedText}>{speed}×</Text>
          </Pressable>
          {onToggleFullscreen ? (
            <Pressable
              onPress={onToggleFullscreen}
              hitSlop={8}
              accessibilityLabel={fullscreen ? "Vollbild beenden" : "Vollbild"}
            >
              <Ionicons
                name={fullscreen ? "contract-outline" : "expand-outline"}
                size={20}
                color="rgba(255,255,255,0.85)"
              />
            </Pressable>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  shell: {
    overflow: "hidden",
    borderRadius: 10,
    backgroundColor: "#000",
    borderWidth: 1,
    borderColor: "#E3E5E1",
  },
  shellFull: {
    flex: 1,
    borderRadius: 0,
    borderWidth: 0,
    position: "relative",
  },
  stage: {
    width: "100%",
    aspectRatio: 16 / 9,
    backgroundColor: "#000",
    position: "relative",
  },
  stageFull: { flex: 1, width: "100%", aspectRatio: undefined },
  cover: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
  },
  tapLayer: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
  },
  playBubble: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: "rgba(0,0,0,0.55)",
    alignItems: "center",
    justifyContent: "center",
  },
  failed: {
    position: "absolute",
    bottom: 14,
    left: 16,
    right: 16,
    textAlign: "center",
    color: "#fff",
    fontSize: 13,
    lineHeight: 18,
    fontFamily: Fonts.sans,
  },
  watermark: {
    position: "absolute",
    color: "#FFFFFF",
    fontSize: 14,
    fontFamily: Fonts.sansSemiBold,
    letterSpacing: 0.4,
  },
  controls: {
    backgroundColor: "#101816",
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 12,
  },
  /** Vollbild: die Leiste schwebt über dem Bild und bleibt außerhalb der
      Android-Systemleisten (edge-to-edge), sonst wäre sie quer nicht sichtbar. */
  controlsFull: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0,0,0,0.65)",
    paddingTop: 12,
  },
  track: {
    height: 16,
    justifyContent: "center",
    backgroundColor: "transparent",
  },
  /** Quer ist die Leiste höher: der Griff lässt sich mit dem Daumen treffen. */
  trackFullscreen: { height: 26 },
  trackBase: {
    position: "absolute",
    left: 0,
    right: 0,
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(255,255,255,0.2)",
  },
  trackFill: {
    position: "absolute",
    height: 4,
    borderRadius: 2,
    backgroundColor: "#7FB8AE",
  },
  knob: {
    position: "absolute",
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: "#fff",
  },
  knobFull: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: "rgba(0,0,0,0.35)",
  },
  row: { flexDirection: "row", alignItems: "center", gap: 16, marginTop: 8 },
  time: {
    color: "rgba(255,255,255,0.7)",
    fontSize: 13,
    fontFamily: Fonts.sans,
  },
  speed: {
    marginLeft: "auto",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.25)",
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  speedText: {
    color: "rgba(255,255,255,0.85)",
    fontSize: 13,
    fontFamily: Fonts.sans,
  },
  empty: {
    width: "100%",
    aspectRatio: 16 / 9,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#E3E5E1",
    backgroundColor: "#F2F3F0",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  emptyText: {
    color: "#63706D",
    fontSize: 14,
    fontFamily: Fonts.sans,
    paddingHorizontal: 24,
    textAlign: "center",
  },
});
