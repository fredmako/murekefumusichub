import { useCallback, useEffect, useState } from "react";
import { Button } from "@/app/components/ui/button";
import { Badge } from "@/app/components/ui/badge";
import { toast } from "sonner";
import { Check, Download, FileMusic, Loader2, X } from "lucide-react";
import MidiPreviewPlayer from "@/app/components/MidiPreviewPlayer";

type Preview = {
  id: string;
  status: "queued" | "processing" | "review_required" | "approved" | "rejected" | "failed";
  review_status: "pending" | "approved" | "rejected";
  page_count?: number | null;
  engine_version?: string | null;
  error_message?: string | null;
  playable: boolean;
};

function authHeaders() {
  return { Authorization: `Bearer ${localStorage.getItem("murekefu_auth_token") || ""}` };
}

export default function ScorePreviewControls({ compositionId }: { compositionId: string }) {
  const [preview, setPreview] = useState<Preview | null>(null);
  const [loading, setLoading] = useState(false);
  const [reviewing, setReviewing] = useState(false);

  const refresh = useCallback(async () => {
    const response = await fetch(`/api/compositions/${compositionId}/score-preview`, { headers: authHeaders() });
    if (!response.ok) throw new Error("Could not load score preview status.");
    const data = await response.json();
    setPreview(data.preview || null);
  }, [compositionId]);

  useEffect(() => {
    void refresh().catch(() => undefined);
  }, [refresh]);

  useEffect(() => {
    if (!preview || !["queued", "processing"].includes(preview.status)) return;
    const timer = window.setInterval(() => { void refresh().catch(() => undefined); }, 4000);
    return () => window.clearInterval(timer);
  }, [preview?.status, refresh]);

  const startRecognition = async () => {
    setLoading(true);
    try {
      const response = await fetch(`/api/compositions/${compositionId}/score-preview`, {
        method: "POST",
        headers: authHeaders(),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || "Could not queue score recognition.");
      setPreview(data.preview || null);
      toast.success("Score recognition queued.");
    } catch (error: any) {
      toast.error(error.message || "Could not start score recognition.");
    } finally {
      setLoading(false);
    }
  };

  const downloadMusicXml = async () => {
    if (!preview) return;
    try {
      const response = await fetch(`/api/compositions/score-preview/${preview.id}/musicxml`, { headers: authHeaders() });
      if (!response.ok) throw new Error("Recognized score is not available for download.");
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "score-preview.mxl";
      link.click();
      URL.revokeObjectURL(url);
    } catch (error: any) {
      toast.error(error.message || "Could not download recognized score.");
    }
  };

  const review = async (review_status: "approved" | "rejected") => {
    if (!preview) return;
    setReviewing(true);
    try {
      const response = await fetch(`/api/compositions/score-preview/${preview.id}/review`, {
        method: "POST",
        headers: { ...authHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ review_status }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || "Could not save score review.");
      setPreview(data.preview);
      toast.success(review_status === "approved" ? "Score marked as reviewed." : "Score rejected for correction.");
    } catch (error: any) {
      toast.error(error.message || "Could not save score review.");
    } finally {
      setReviewing(false);
    }
  };

  const busy = loading || preview?.status === "queued" || preview?.status === "processing";
  const label = preview?.status === "queued" ? "Queued" :
    preview?.status === "processing" ? "Recognizing notation…" :
    preview?.status === "review_required" ? "Review required" :
    preview?.status === "approved" ? "Reviewed" :
    preview?.status === "rejected" ? "Rejected" :
    preview?.status === "failed" ? "Recognition failed" : "Not generated";

  return (
    <div className="mt-4 rounded-lg border border-border/70 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-medium"><FileMusic className="h-4 w-4" /> PDF score recognition</div>
        <Badge variant={preview?.status === "approved" ? "default" : "secondary"}>{label}</Badge>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        Converts the PDF into MusicXML and combined-part MIDI. Check the recognized score against the PDF and approve it before listening.
      </p>
      {preview?.error_message && <p className="mt-2 text-xs text-destructive">{preview.error_message}</p>}
      {preview?.page_count && <p className="mt-2 text-xs text-muted-foreground">{preview.page_count} pages · {preview.engine_version || "Audiveris"}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="outline" onClick={startRecognition} disabled={busy}>
          {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileMusic className="mr-2 h-4 w-4" />}
          {preview?.status === "failed" || preview?.status === "rejected" ? "Try recognition again" : "Prepare score"}
        </Button>
        {preview && ["review_required", "approved", "rejected"].includes(preview.status) && (
          <Button type="button" size="sm" variant="outline" onClick={downloadMusicXml}><Download className="mr-2 h-4 w-4" /> Download MusicXML</Button>
        )}
        {preview?.status === "review_required" && <>
          <Button type="button" size="sm" onClick={() => review("approved")} disabled={reviewing}><Check className="mr-2 h-4 w-4" /> Approve after checking</Button>
          <Button type="button" size="sm" variant="destructive" onClick={() => review("rejected")} disabled={reviewing}><X className="mr-2 h-4 w-4" /> Reject</Button>
        </>}
      </div>
      {preview?.playable && (
        <MidiPreviewPlayer
          midiUrl={`/api/compositions/score-preview/${preview.id}/midi`}
          requestHeaders={authHeaders()}
          previewRatio={0.5}
          className="mt-3"
        />
      )}
    </div>
  );
}
