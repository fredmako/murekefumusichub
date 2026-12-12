import { useEffect, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/app/components/ui/button";
import { Input } from "@/app/components/ui/input";
import { Textarea } from "@/app/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/app/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/app/components/ui/dialog";
import { toast } from "sonner";
import BulkUploadWork from "@/app/components/BulkUploadWork";
import { Music, Plus, Trash2, Edit, ImagePlus, FileMusic } from "lucide-react";
import ScorePreviewControls from "@/app/components/ScorePreviewControls";

interface Composition {
  id: string;
  category_id?: number | null;
  title: string;
  description: string;
  price: number;
  file_url: string;
  pdf_r2_key?: string | null;
  thumbnail_url: string;
  thumbnail_r2_key?: string | null;
  midi_url?: string | null;
  midi_r2_key?: string | null;
  is_published: boolean;
  created_at: string;
}

async function uploadEditAsset(file: File, bucket: "arrangements" | "compositions" | "thumbnails") {
  const data = new FormData();
  data.append("file", file);
  const response = await fetch(`/api/upload/${bucket}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${localStorage.getItem("murekefu_auth_token")}` },
    body: data,
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result.url) throw new Error(result.error || "Media upload failed");
  return result.url as string;
}

export default function MyCompositions() {
  const { appUser, isLoading: authLoading } = useAuth();
  const [compositions, setCompositions] = useState<Composition[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [bulkDialogOpen, setBulkDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Composition | null>(null);
  const [thumbnailFile, setThumbnailFile] = useState<File | null>(null);
  const [midiFile, setMidiFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ title: "", description: "", price: "0" });

  const refresh = async () => {
    if (!appUser) return;
    try {
      const response = await fetch(`/api/compositions/composer/${appUser.id}`, { headers: { Authorization: `Bearer ${localStorage.getItem("murekefu_auth_token")}` } });
      if (!response.ok) throw new Error("Could not load compositions");
      const data = await response.json();
      setCompositions(Array.isArray(data) ? data : []);
    } catch (error: any) {
      toast.error(error.message || "Could not refresh compositions");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!authLoading) void refresh();
  }, [appUser?.id, authLoading]);

  const resetEditor = () => {
    setEditing(null);
    setThumbnailFile(null);
    setMidiFile(null);
    setForm({ title: "", description: "", price: "0" });
  };

  const openEditor = (comp: Composition) => {
    setEditing(comp);
    setThumbnailFile(null);
    setMidiFile(null);
    setForm({ title: comp.title, description: comp.description || "", price: String(comp.price ?? 0) });
    setDialogOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      let thumbnailUrl = editing ? (editing.thumbnail_url || editing.thumbnail_r2_key || "") : "";
      let midiUrl = editing ? (editing.midi_url || editing.midi_r2_key || "") : "";
      if (thumbnailFile) thumbnailUrl = await uploadEditAsset(thumbnailFile, "thumbnails");
      if (midiFile) midiUrl = await uploadEditAsset(midiFile, "compositions");
      const response = await fetch(editing ? `/api/compositions/${editing.id}` : "/api/compositions", {
        method: editing ? "PUT" : "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${localStorage.getItem("murekefu_auth_token")}` },
        body: JSON.stringify({
          title: form.title.trim(),
          category_id: editing?.category_id ?? null,
          description: form.description,
          price: Number.parseFloat(form.price) || 0,
          file_url: editing?.file_url || editing?.pdf_r2_key || null,
          thumbnail_url: thumbnailUrl || null,
          midi_url: midiUrl || null,
          is_published: editing ? editing.is_published : false,
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || (editing ? "Update failed" : "Create failed"));
      toast.success(editing ? "Composition updated" : "Composition created");
      setDialogOpen(false);
      resetEditor();
      await refresh();
    } catch (error: any) {
      toast.error(error.message || "Could not save composition");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const response = await fetch(`/api/compositions/${id}`, { method: "DELETE", headers: { Authorization: `Bearer ${localStorage.getItem("murekefu_auth_token")}` } });
      if (!response.ok) throw new Error("Delete failed");
      toast.success("Composition deleted");
      await refresh();
    } catch (error: any) {
      toast.error(error.message || "Could not delete composition");
    }
  };

  if (authLoading || loading) return <div className="p-8 text-center">Loading...</div>;

  return (
    <div className="mx-auto max-w-4xl p-6">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0"><h1 className="text-2xl font-bold">My Compositions</h1><p className="text-sm text-muted-foreground">Manage your compositions and unpublished drafts.</p></div>
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:justify-end">
          <Button type="button" variant="outline" className="w-full sm:w-auto" onClick={() => setBulkDialogOpen(true)}><Plus className="mr-2 h-4 w-4" /> Bulk PDF Upload</Button>
          <Dialog open={dialogOpen} onOpenChange={(open) => { setDialogOpen(open); if (!open) resetEditor(); }}>
            <DialogTrigger asChild><Button className="w-full sm:w-auto" onClick={() => { resetEditor(); }}><Plus className="mr-2 h-4 w-4" /> New Composition</Button></DialogTrigger>
            <DialogContent className="max-h-[90vh] overflow-y-auto">
              <DialogHeader><DialogTitle>{editing ? "Edit" : "New"} Composition</DialogTitle></DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4">
                <Input placeholder="Title" value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} required />
                <Textarea placeholder="Description" value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} />
                <Input type="number" min="0" step="0.01" placeholder="Price" value={form.price} onChange={e => setForm({ ...form, price: e.target.value })} />
                {editing && <div className="space-y-4 rounded-lg border p-3">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-sm font-medium"><ImagePlus className="h-4 w-4" /> Thumbnail</div>
                    {thumbnailFile ? <img src={URL.createObjectURL(thumbnailFile)} alt="New thumbnail preview" className="h-32 w-full rounded-md object-cover" /> : (editing.thumbnail_url || editing.thumbnail_r2_key) ? <img src={editing.thumbnail_url || editing.thumbnail_r2_key || ""} alt="Current thumbnail" className="h-32 w-full rounded-md object-cover" /> : <p className="text-sm text-muted-foreground">No thumbnail uploaded.</p>}
                    <Input type="file" accept="image/png,image/jpeg,image/webp" onChange={e => setThumbnailFile(e.target.files?.[0] || null)} />
                    <p className="text-xs text-muted-foreground">Choose a new JPG, PNG or WebP image to replace the current thumbnail.</p>
                  </div>
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-sm font-medium"><FileMusic className="h-4 w-4" /> MIDI file</div>
                    <p className="text-xs text-muted-foreground">{midiFile?.name || ((editing.midi_url || editing.midi_r2_key) ? "A MIDI file is currently attached. Choose a replacement below." : "No MIDI file attached.")}</p>
                    <Input type="file" accept=".mid,.midi,audio/midi,audio/x-midi" onChange={e => setMidiFile(e.target.files?.[0] || null)} />
                    <p className="text-xs text-muted-foreground">Upload a .mid or .midi file to replace or add the MIDI preview.</p>
                  </div>
                </div>}
                <Button type="submit" disabled={saving || !form.title.trim()} className="w-full">{saving ? "Saving changes..." : "Save changes"}</Button>
              </form>
            </DialogContent>
          </Dialog>
          <Dialog open={bulkDialogOpen} onOpenChange={setBulkDialogOpen}>
            <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto"><DialogHeader><DialogTitle>Bulk upload compositions</DialogTitle></DialogHeader><BulkUploadWork type="composition" onClose={() => setBulkDialogOpen(false)} onComplete={refresh} /></DialogContent>
          </Dialog>
        </div>
      </div>
      {compositions.length === 0 ? <Card><CardContent className="p-8 text-center"><Music className="mx-auto mb-4 h-12 w-12 text-muted-foreground" /><p>No compositions yet. Create your first one!</p></CardContent></Card> :
        <div className="grid gap-4">{compositions.map(comp => <Card key={comp.id} className="overflow-hidden border-border/70 bg-card/95 shadow-sm">
          <CardHeader><CardTitle className="text-lg">{comp.title}</CardTitle></CardHeader>
          <CardContent>
            <div className="flex items-start gap-4">
              {(comp.thumbnail_url || comp.thumbnail_r2_key) ? <img src={comp.thumbnail_url || comp.thumbnail_r2_key || ""} alt="" className="h-20 w-20 rounded-md object-cover" /> : <div className="flex h-20 w-20 items-center justify-center rounded-md bg-muted"><Music className="h-7 w-7 text-muted-foreground" /></div>}
              <div className="min-w-0 flex-1"><p className="text-sm text-muted-foreground">{comp.description}</p><p className="mt-2 font-bold">KES {comp.price}</p><p className="mt-1 text-xs text-muted-foreground">{(comp.midi_url || comp.midi_r2_key) ? "MIDI attached" : "No MIDI file"}</p></div>
            </div>
            <ScorePreviewControls compositionId={comp.id} />
            <div className="mt-4 flex gap-2"><Button variant="outline" onClick={() => openEditor(comp)}><Edit className="mr-2 h-4 w-4" /> Edit</Button><Button variant="destructive" onClick={() => handleDelete(comp.id)}><Trash2 className="mr-2 h-4 w-4" /> Delete</Button></div>
          </CardContent>
        </Card>)}</div>}
    </div>
  );
}
