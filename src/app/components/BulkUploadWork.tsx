import { useMemo, useState } from "react";
import { CheckCircle2, FileUp, Loader2, RotateCcw, XCircle } from "lucide-react";
import { Button } from "@/app/components/ui/button";
import { Input } from "@/app/components/ui/input";
import { Label } from "@/app/components/ui/label";
import { Textarea } from "@/app/components/ui/textarea";
import { toast } from "sonner";

type UploadStatus = "queued" | "uploading" | "done" | "failed";
const MAX_PDF_BYTES = 10 * 1024 * 1024; // Matches the Cloudflare Worker upload limit.
interface UploadItem { id: string; file: File; title: string; description: string; price: string; status: UploadStatus; error?: string; uploadedUrl?: string; }

interface Props { type: "composition" | "arrangement"; onComplete?: () => void; onClose?: () => void; }

export default function BulkUploadWork({ type, onComplete, onClose }: Props) {
  const [items, setItems] = useState<UploadItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [defaultPrice, setDefaultPrice] = useState("0");
  const [defaultDescription, setDefaultDescription] = useState("");
  const completed = useMemo(() => items.filter(x => x.status === "done").length, [items]);
  const failed = useMemo(() => items.filter(x => x.status === "failed").length, [items]);

  const addFiles = (files: FileList | null) => {
    if (!files) return;
    const selected = Array.from(files);
    const valid = selected.filter(file => file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf"));
    const invalid = selected.length - valid.length;
    const oversized = valid.filter(file => file.size > MAX_PDF_BYTES);
    const accepted = valid.filter(file => file.size <= MAX_PDF_BYTES);
    if (invalid) toast.error(`${invalid} non-PDF file(s) were skipped`);
    if (oversized.length) toast.error(`${oversized.length} PDF(s) exceed the 10 MB upload limit and were skipped`);
    setItems(current => {
      const existing = new Set(current.map(x => `${x.file.name}:${x.file.size}:${x.file.lastModified}`));
      const added = accepted.filter(f => !existing.has(`${f.name}:${f.size}:${f.lastModified}`)).map(file => ({
        id: crypto.randomUUID(), file, title: file.name.replace(/\.pdf$/i, "").replace(/[_-]+/g, " "),
        description: "", price: defaultPrice, status: "queued" as UploadStatus,
      }));
      return [...current, ...added];
    });
  };

  const patch = (id: string, changes: Partial<UploadItem>) => setItems(current => current.map(item => item.id === id ? { ...item, ...changes } : item));

  const uploadOne = async (item: UploadItem) => {
    const token = localStorage.getItem("murekefu_auth_token");
    if (!token) throw new Error("Your session has expired. Please sign in again.");
    const price = Number(item.price);
    if (!item.title.trim()) throw new Error("A title is required.");
    if (!Number.isFinite(price) || price < 0) throw new Error("Enter a valid non-negative price.");

    let fileUrl = item.uploadedUrl;
    if (!fileUrl) {
      const form = new FormData();
      form.append("file", item.file);
      form.append("type", type);
      const upload = await fetch("/api/upload/work", { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: form });
      const uploadData = await upload.json().catch(() => ({}));
      if (!upload.ok || !uploadData.url) throw new Error(uploadData.error || "PDF upload failed.");
      fileUrl = uploadData.url;
      // Retain the uploaded file URL if record creation fails, so retrying does not upload it twice.
      patch(item.id, { uploadedUrl: fileUrl });
    }

    const endpoint = type === "arrangement" ? "/api/arrangements" : "/api/compositions";
    const create = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        title: item.title.trim(),
        description: item.description.trim() || defaultDescription.trim() || null,
        price,
        file_url: fileUrl,
        is_published: false,
      }),
    });
    const createData = await create.json().catch(() => ({}));
    if (!create.ok) throw new Error(createData.error || "The PDF uploaded, but its draft record could not be created.");
  };

  const process = async (retryOnly = false) => {
    if (busy) return;
    const queue = items.filter(x => retryOnly ? x.status === "failed" : x.status === "queued" || x.status === "failed");
    if (!queue.length) return;
    setBusy(true);
    let successful = 0;
    let failureCount = 0;
    for (const item of queue) {
      patch(item.id, { status: "uploading", error: undefined });
      try {
        await uploadOne(item);
        successful += 1;
        patch(item.id, { status: "done" });
      } catch (error) {
        failureCount += 1;
        patch(item.id, { status: "failed", error: error instanceof Error ? error.message : "Upload failed" });
      }
    }
    setBusy(false);
    if (successful > 0) toast.success(`${successful} item(s) saved as unpublished drafts${failureCount > 0 ? "; check failed items and retry" : ""}.`);
    else toast.error("No items were saved. Review the errors and retry.");
    onComplete?.();
  };

  return <div className="space-y-4">
    <div className="rounded-lg border border-dashed p-5 text-center">
      <FileUp className="mx-auto mb-2 h-8 w-8 text-muted-foreground" />
      <Label htmlFor="bulk-pdf-files" className="cursor-pointer font-medium">Choose multiple PDF scores</Label>
      <p className="mt-1 text-sm text-muted-foreground">Each PDF becomes a separate unpublished {type} draft.</p>
      <Input id="bulk-pdf-files" type="file" accept=".pdf,application/pdf" multiple className="mt-3" onChange={e => { addFiles(e.target.files); e.currentTarget.value = ""; }} />
    </div>
    {items.length > 0 && <>
      <div className="grid gap-3 sm:grid-cols-2">
        <div><Label>Default price (KES)</Label><Input type="number" min="0" step="1" value={defaultPrice} onChange={e => setDefaultPrice(e.target.value)} /></div>
        <div><Label>Shared description (optional)</Label><Textarea rows={2} value={defaultDescription} onChange={e => setDefaultDescription(e.target.value)} placeholder="Applied when an item has no individual description" /></div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span>{items.length} files · {completed} completed · {failed} failed</span>
        <span className="text-muted-foreground">Successful uploads remain drafts until reviewed.</span>
      </div>
      <div className="max-h-72 space-y-3 overflow-y-auto pr-1">
        {items.map(item => <div key={item.id} className="rounded-lg border p-3 space-y-2">
          <div className="flex items-center gap-2">
            {item.status === "done" ? <CheckCircle2 className="h-4 w-4 text-green-600" /> : item.status === "failed" ? <XCircle className="h-4 w-4 text-destructive" /> : item.status === "uploading" ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileUp className="h-4 w-4 text-muted-foreground" />}
            <span className="min-w-0 flex-1 truncate text-sm font-medium">{item.file.name}</span>
            <span className="text-xs text-muted-foreground">{item.status}</span>
          </div>
          <Input aria-label="Draft title" value={item.title} disabled={item.status === "done" || item.status === "uploading"} onChange={e => patch(item.id, { title: e.target.value })} placeholder="Title" />
          <div className="grid grid-cols-2 gap-2">
            <Input aria-label="Description" value={item.description} disabled={item.status === "done" || item.status === "uploading"} onChange={e => patch(item.id, { description: e.target.value })} placeholder="Description (optional)" />
            <Input aria-label="Price in KES" type="number" min="0" step="1" value={item.price} disabled={item.status === "done" || item.status === "uploading"} onChange={e => patch(item.id, { price: e.target.value })} />
          </div>
          {item.error && <p className="text-xs text-destructive">{item.error}</p>}
        </div>)}
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        {failed > 0 && <Button type="button" variant="outline" disabled={busy} onClick={() => void process(true)}><RotateCcw className="mr-2 h-4 w-4" />Retry failed ({failed})</Button>}
        <Button type="button" disabled={busy || !items.some(x => x.status === "queued" || x.status === "failed")} onClick={() => void process()}>
          {busy ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Uploading…</> : "Upload queued drafts"}
        </Button>
      </div>
    </>}
    {onClose && <div className="flex justify-end"><Button type="button" variant="ghost" onClick={onClose}>Close</Button></div>}
  </div>;
}
