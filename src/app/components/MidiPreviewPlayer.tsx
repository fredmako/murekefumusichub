import { useEffect, useRef, useState } from "react";
import { Midi } from "@tonejs/midi";
import { Play, Square, Loader2, Music2 } from "lucide-react";
import { Button } from "@/app/components/ui/button";
import { Progress } from "@/app/components/ui/progress";

interface MidiNoteEvent {
  time: number;
  name: string;
  duration: number;
  velocity: number;
}

export function MidiPreviewPlayer({
  midiUrl,
  requestHeaders,
  previewSeconds = 25,
  previewRatio = 0.33,
  className,
  compact = false,
  onPreviewEnd,
}: {
  midiUrl: string;
  requestHeaders?: Record<string, string>;
  previewSeconds?: number;
  previewRatio?: number;
  className?: string;
  compact?: boolean;
  onPreviewEnd?: () => void;
}) {
  const [status, setStatus] = useState<
    "idle" | "loading" | "ready" | "playing" | "error"
  >("idle");
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(previewSeconds);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const midiRef = useRef<Midi | null>(null);
  const lastUrlRef = useRef<string | null>(null);
  const synthRef = useRef<any>(null);
  const partRef = useRef<any>(null);
  const onPreviewEndRef = useRef(onPreviewEnd);

  // Tone is lazy-loaded on first user gesture — see handleTogglePlayback.
  // Keeping a module-level import would trigger AudioContext creation during
  // render, which browsers block (Chrome autoplay policy).

  const teardownPlayback = () => {
    if (!partRef.current && !synthRef.current) return;
    // Tone may not be loaded yet if teardown runs before any playback.
    if (typeof window === "undefined" || !window.Tone) return;
    try {
      window.Tone.Transport.stop();
      window.Tone.Transport.cancel(0);
    } catch {
      // transport may not be initialised yet
    }
    partRef.current?.dispose();
    synthRef.current?.dispose();
    partRef.current = null;
    synthRef.current = null;
  };

  useEffect(() => {
    onPreviewEndRef.current = onPreviewEnd;
  }, [onPreviewEnd]);

  useEffect(() => {
    setStatus("idle");
    setProgress(0);
    setErrorMessage(null);
    midiRef.current = null;
    lastUrlRef.current = null;
    teardownPlayback();
    return () => {
      teardownPlayback();
    };
  }, [midiUrl]);

  useEffect(() => {
    if (status !== "playing") return;
    const interval = setInterval(() => {
      const currentSeconds =
        typeof window !== "undefined" && window.Tone
          ? window.Tone.Transport.seconds
          : 0;
      const ratio =
        duration > 0 ? Math.min(1, currentSeconds / duration) : 0;
      setProgress(Math.round(ratio * 100));
    }, 200);
    return () => clearInterval(interval);
  }, [duration, status]);

  const stopPlayback = () => {
    teardownPlayback();
    setStatus("ready");
    setProgress(0);
  };

  const ensureMidi = async () => {
    if (midiRef.current && lastUrlRef.current === midiUrl) {
      return midiRef.current;
    }
    const response = await fetch(midiUrl, { headers: requestHeaders });
    if (!response.ok) {
      throw new Error("Could not load the MIDI preview.");
    }
    const midi = new Midi(await response.arrayBuffer());
    midiRef.current = midi;
    lastUrlRef.current = midiUrl;
    return midi;
  };

  const buildPreviewEvents = (midi: Midi, previewLength: number) => {
    const notes = midi.tracks.flatMap((track) => track.notes);
    const events = notes
      .filter((note) => note.time < previewLength)
      .map((note) => ({
        time: note.time,
        name: note.name,
        duration: Math.min(
          note.duration,
          Math.max(0, previewLength - note.time),
        ),
        velocity: note.velocity,
      }))
      .filter((event) => event.duration > 0);
    return events;
  };

  const handleTogglePlayback = async () => {
    if (!midiUrl) return;
    if (status === "playing") {
      stopPlayback();
      return;
    }

    setErrorMessage(null);
    setStatus("loading");

    try {
      // Lazy-load Tone.js on first user gesture. The AudioContext is created
      // inside this user-initiated call stack, satisfying Chrome's autoplay
      // policy: https://developer.chrome.com/blog/autoplay/#web_audio
      const ToneModule = await import("tone");
      const Tone = ToneModule.default || ToneModule;

      await Tone.start();

      const midi = await ensureMidi();
      const totalDuration = Number.isFinite(midi.duration)
        ? midi.duration
        : previewSeconds;
      const ratioLength =
        totalDuration * Math.max(0.1, Math.min(0.5, previewRatio));
      const previewLength = Math.min(
        totalDuration,
        Math.max(4, ratioLength || previewSeconds),
      );
      setDuration(previewLength);

      teardownPlayback();

      const synth = new Tone.PolySynth(Tone.Synth, {
        envelope: {
          attack: 0.01,
          decay: 0.12,
          sustain: 0.3,
          release: 0.8,
        },
      }).toDestination();
      synth.volume.value = -8;

      const events = buildPreviewEvents(midi, previewLength);
      const part = new Tone.Part<MidiNoteEvent>(
        (time, note) => {
          synth.triggerAttackRelease(
            note.name,
            note.duration,
            time,
            note.velocity,
          );
        },
        events,
      ).start(0);

      part.loop = false;
      partRef.current = part;
      synthRef.current = synth;

      Tone.Transport.seconds = 0;
      Tone.Transport.scheduleOnce(() => {
        stopPlayback();
        onPreviewEndRef.current?.();
      }, previewLength);

      setStatus("playing");
      Tone.Transport.start("+0.05");
    } catch (error: any) {
      console.error("[midi-preview] playback failed:", error);
      teardownPlayback();
      setStatus("error");
      setErrorMessage(
        error?.message || "Unable to play this MIDI preview right now.",
      );
    }
  };

  if (compact) {
    return (
      <div
        className={`flex flex-col items-center gap-2 ${className ?? ""}`}
      >
        <Button
          type="button"
          size="icon"
          variant="outline"
          className="size-12 rounded-full border-white/30 bg-black/50 text-white hover:bg-black/60"
          onClick={() => void handleTogglePlayback()}
          disabled={status === "loading"}
        >
          {status === "loading" ? (
            <Loader2 className="size-5 animate-spin" />
          ) : status === "playing" ? (
            <Square className="size-5" />
          ) : (
            <Play className="size-5" />
          )}
        </Button>
        {status === "playing" ? (
          <div className="h-1 w-24 overflow-hidden rounded-full bg-white/20">
            <div
              className="h-full bg-white/70 transition-all"
              style={{ width: `${progress}%` }}
            />
          </div>
        ) : null}
        {status === "error" && errorMessage ? (
          <p className="text-xs text-red-200">{errorMessage}</p>
        ) : null}
      </div>
    );
  }

  return (
    <div
      className={`rounded-xl border border-border/70 bg-muted/35 p-3 ${className ?? ""}`}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="inline-flex size-9 items-center justify-center rounded-full bg-primary/10 text-primary">
            <Music2 className="size-4" />
          </span>
          <div>
            <p className="text-sm font-semibold">MIDI Preview</p>
            <p className="text-xs text-muted-foreground">
              Play a {Math.round(duration)}s sample
            </p>
          </div>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => void handleTogglePlayback()}
          disabled={status === "loading"}
        >
          {status === "loading" ? (
            <>
              <Loader2 className="mr-2 size-4 animate-spin" />
              Loading
            </>
          ) : status === "playing" ? (
            <>
              <Square className="mr-2 size-4" />
              Stop
            </>
          ) : (
            <>
              <Play className="mr-2 size-4" />
              Play
            </>
          )}
        </Button>
      </div>
      <div className="mt-3">
        <Progress value={progress} />
      </div>
      {status === "error" && errorMessage ? (
        <p className="mt-2 text-xs text-red-500">{errorMessage}</p>
      ) : null}
    </div>
  );
}

export default MidiPreviewPlayer;
