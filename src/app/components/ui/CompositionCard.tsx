import { useEffect, useRef, useState } from "react";
import { Music2, Play, ShoppingCart } from "lucide-react";
import { Badge } from "@/app/components/ui/badge";
import { Button } from "@/app/components/ui/button";
import {
  Card,
  CardFooter,
} from "@/app/components/ui/card";
import { formatKesAmount } from "@/lib/currency";
import { MidiPreviewPlayer } from "@/app/components/MidiPreviewPlayer";
import { toast } from "sonner";

interface Composition {
  id?: string;
  title: string;
  composerName: string;
  difficulty?: string;
  description?: string;
  voiceParts?: string[];
  duration?: string;
  language?: string;
  accompaniment?: string | string[];
  price: number;
  midiUrl?: string;
  thumbnailUrl?: string;
}

interface CompositionCardProps {
  composition: Composition;
  onAddToCart?: (composition: Composition) => void;
  showActions?: boolean;
}

export function CompositionCard({
  composition,
  onAddToCart,
  showActions = true,
}: CompositionCardProps) {
  const canAddToCart = typeof onAddToCart === "function";
  const [promptVisible, setPromptVisible] = useState(false);
  const promptTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (promptTimerRef.current) {
        window.clearTimeout(promptTimerRef.current);
      }
    };
  }, []);

  const handlePreviewEnd = () => {
    toast.info("Preview ended. Purchase to download the full composition.");
    setPromptVisible(true);
    if (promptTimerRef.current) {
      window.clearTimeout(promptTimerRef.current);
    }
    promptTimerRef.current = window.setTimeout(() => {
      setPromptVisible(false);
    }, 4000);
  };

  return (
    <Card className="group flex flex-col overflow-hidden transition-colors hover:border-brand/40 hover:shadow-[0_22px_40px_-30px_rgba(20,43,59,0.4)]">
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-muted">
        {composition.thumbnailUrl ? (
          <img
            src={composition.thumbnailUrl}
            alt={`${composition.title} cover art`}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.02]"
            width={640}
            height={480}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-brand-50 via-white to-brand-soft">
            <Music2 className="size-10 text-brand/70" aria-hidden="true" />
          </div>
        )}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />

        <div className="absolute inset-0 flex items-center justify-center">
          {composition.midiUrl ? (
            <MidiPreviewPlayer
              midiUrl={composition.midiUrl}
              compact
              previewRatio={0.33}
              onPreviewEnd={handlePreviewEnd}
              className="flex flex-col items-center gap-2"
            />
          ) : (
            <span className="flex size-11 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur">
              <Play className="size-4 fill-white" aria-hidden="true" />
            </span>
          )}
        </div>

        <div className="absolute bottom-3 left-3 right-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-white">
                {composition.title}
              </p>
              <p className="truncate text-xs text-white/75">
                {composition.composerName}
              </p>
            </div>
            <Badge className="shrink-0 border-white/20 bg-white/15 text-white">
              {formatKesAmount(composition.price)}
            </Badge>
          </div>
          {promptVisible ? (
            <p className="mt-2 text-xs text-white/80">
              Preview ended. Purchase to download.
            </p>
          ) : null}
        </div>
      </div>

      <CardFooter className="mt-auto flex items-center justify-between gap-2 px-4 py-3">
        {showActions ? (
          <Button
            onClick={() => onAddToCart?.(composition)}
            disabled={!canAddToCart}
            className="h-10 w-full rounded-full bg-brand text-primary-foreground hover:bg-brand-strong"
          >
            <ShoppingCart className="size-4" aria-hidden="true" />
            Buy to Download
          </Button>
        ) : (
          <span className="text-xs text-muted-foreground">
            Preview in the marketplace for full details
          </span>
        )}
      </CardFooter>
    </Card>
  );
}

export default CompositionCard;