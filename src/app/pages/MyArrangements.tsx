// My Arrangements Page
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/app/components/ui/button";
import { Input } from "@/app/components/ui/input";
import { Textarea } from "@/app/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/app/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/app/components/ui/dialog";
import { toast } from "sonner";
import { Music, Plus, Trash2, Edit } from "lucide-react";
import { arrangementService } from "@/services/api";
import BulkUploadWork from "@/app/components/BulkUploadWork";

interface Arrangement {
  id: string;
  title: string;
  description: string;
  price: number;
  file_url: string;
  thumbnail_url: string;
  is_published: boolean;
  created_at: string;
}

export default function MyArrangements() {
  const navigate = useNavigate();
  const { appUser } = useAuth();
  const [arrangements, setArrangements] = useState<Arrangement[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [bulkDialogOpen, setBulkDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Arrangement | null>(null);
  const [form, setForm] = useState({ title: "", description: "", price: "0" });

  useEffect(() => {
    if (!appUser) return;
    arrangementService.getByArranger(appUser.id)
      .then(data => {
        setArrangements(data || []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [appUser]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editing) {
        await arrangementService.update(editing.id, { ...form, price: parseFloat(form.price) });
        toast.success("Updated!");
      } else {
        await arrangementService.create({ ...form, price: parseFloat(form.price) });
        toast.success("Created!");
      }
      setDialogOpen(false);
      setEditing(null);
      setForm({ title: "", description: "", price: "0" });
      refresh();
    } catch (err: any) {
      toast.error(err.message || "Save failed");
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await arrangementService.delete(id);
      toast.success("Deleted!");
      refresh();
    } catch (err: any) {
      toast.error(err.message || "Delete failed");
    }
  };

  const refresh = () => {
    if (!appUser) return;
    arrangementService.getByArranger(appUser.id)
      .then(data => setArrangements(data || []));
  };

  if (loading) return <div className="p-8 text-center">Loading...</div>;

  return (
    <div className="max-w-4xl mx-auto p-6">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold">My Arrangements</h1>
          <p className="text-sm text-muted-foreground">Manage your arrangement catalogue and unpublished drafts.</p>
        </div>
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:justify-end">
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button className="w-full sm:w-auto"><Plus className="mr-2 h-4 w-4" /> New Arrangement</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{editing ? "Edit" : "New"} Arrangement</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4">
                <Input placeholder="Title" value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} required />
                <Textarea placeholder="Description" value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} />
                <Input type="number" placeholder="Price" value={form.price} onChange={e => setForm({ ...form, price: e.target.value })} />
                <Button type="submit">{editing ? "Update" : "Create"}</Button>
              </form>
            </DialogContent>
          </Dialog>
          <Dialog open={bulkDialogOpen} onOpenChange={setBulkDialogOpen}>
            <DialogTrigger asChild>
              <Button type="button" variant="outline" className="w-full whitespace-nowrap sm:w-auto"><Plus className="mr-2 h-4 w-4" /> Bulk PDF Upload</Button>
            </DialogTrigger>
            <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
              <DialogHeader><DialogTitle>Bulk upload arrangements</DialogTitle></DialogHeader>
              <BulkUploadWork type="arrangement" onClose={() => setBulkDialogOpen(false)} onComplete={refresh} />
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {arrangements.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center">
            <Music className="mx-auto mb-4 h-12 w-12 text-muted-foreground" />
            <p>No arrangements yet. Create your first one!</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4">
          {arrangements.map(arr => (
            <Card key={arr.id}>
              <CardHeader>
                <CardTitle className="text-lg">{arr.title}</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground">{arr.description}</p>
                <p className="font-bold mt-2">${arr.price}</p>
                <div className="flex gap-2 mt-4">
                  <Button variant="outline" onClick={() => { setEditing(arr); setForm({ title: arr.title, description: arr.description, price: arr.price.toString() }); setDialogOpen(true); }}>
                    <Edit className="h-4 w-4" />
                  </Button>
                  <Button variant="destructive" onClick={() => handleDelete(arr.id)}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
