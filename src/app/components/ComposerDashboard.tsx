import { useState, useEffect, useRef } from "react";
import { useAuth } from "@/context/AuthContext";
import { useLocation, useNavigate } from "react-router-dom";
import {
  BarChart3,
  Plus,
  DollarSign,
  FileDown,
  Music,
  TrendingUp,
  Eye,
  Edit,
  Grid3x3,
  List,
  Trash2,
  Loader,
  Search,
  X,
} from "lucide-react";
import { Button } from "@/app/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/app/components/ui/select";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/app/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/app/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/app/components/ui/dialog";
import { Badge } from "@/app/components/ui/badge";
import { Input } from "@/app/components/ui/input";
import { Textarea } from "@/app/components/ui/textarea";
import UploadWork from "@/app/components/UploadWork";
import BulkUploadWork from "@/app/components/BulkUploadWork";
import { DashboardShell } from "@/app/components/DashboardShell";
import { PdfFieldExportMenu } from "@/app/components/PdfFieldExportMenu";
import { compositionService, arrangementService } from "@/services/api";
import { toast } from "sonner";
import { buildLoginPath, persistPostLoginRedirect } from "@/lib/authRedirect";
import { formatKesAmount } from "@/lib/currency";
import { exportTableReportToPdf } from "@/lib/pdfReports";
import { useIsMobile } from "@/app/components/ui/use-mobile";

interface CompositionWithStats {
  id: string;
  title: string;
  description: string;
  price: number;
  created_at: string;
  updated_at?: string;
  is_published: boolean;
  difficulty?: string;
  duration?: string;
  language?: string;
  accompaniment?: string;
  voice_parts?: string[];
  pdf_url?: string;
  thumbnail_url?: string | null;
  category_id?: number | null;
  categories?: { name?: string | null } | null;
  category_name?: string | null;
  composition_stats: {
    views: number;
    purchases: number;
  }[];
}

interface ComposerStats {
  composerCompositions: CompositionWithStats[];
  totalRevenue: number;
  totalSales: number;
  purchases: Array<{ composition_id?: string | null; price_paid?: number | null }>;
  loading: boolean;
}

const COMPOSER_LISTINGS_REPORT_FIELDS = [
  { key: "title", label: "Title" },
  { key: "category", label: "Category" },
  { key: "price", label: "Price (KES)" },
  { key: "status", label: "Status" },
  { key: "language", label: "Language" },
  { key: "views", label: "Views" },
  { key: "purchases", label: "Purchases" },
  { key: "created", label: "Created" },
] as const;

const COMPOSER_SALES_REPORT_FIELDS = [
  { key: "title", label: "Title" },
  { key: "category", label: "Category" },
  { key: "sales", label: "Sales" },
  { key: "revenue", label: "Revenue (KES)" },
  { key: "avgPrice", label: "Average Price (KES)" },
] as const;

export function ComposerDashboard() {
  const { appUser, isLoading: authLoading } = useAuth();
  const isMobile = useIsMobile();
  const navigate = useNavigate();
  const location = useLocation();
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [isBulkUploadOpen, setIsBulkUploadOpen] = useState(false);
  const [isViewOpen, setIsViewOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const previousUploadOpen = useRef(false);
  const compositionsSectionRef = useRef<HTMLDivElement | null>(null);
  const [selectedComposition, setSelectedComposition] =
    useState<CompositionWithStats | null>(null);
  const [saveLoading, setSaveLoading] = useState(false);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({
    title: "",
    description: "",
    price: "",
    is_published: true,
    difficulty: "",
    duration: "",
    language: "",
    accompaniment: "",
    voice_parts: [] as string[],
  });
  const [stats, setStats] = useState<ComposerStats>({
    composerCompositions: [],
    totalRevenue: 0,
    totalSales: 0,
    purchases: [],
    loading: true,
  });
  const [searchQuery, setSearchQuery] = useState("");
  const [listingViewMode, setListingViewMode] = useState<"table" | "cards">(
    "table",
  );
  useEffect(() => {
    if (isMobile) setListingViewMode("cards");
  }, [isMobile]);
  const [sortMode, setSortMode] = useState<
    "newest" | "oldest" | "title" | "price-low" | "price-high" | "views" | "purchases"
  >("newest");
  const reportsSectionRef = useRef<HTMLDivElement | null>(null);
  const resolveCategoryTab = () => {
    const tab = new URLSearchParams(location.search).get("tab");
    if (tab === "arrangements" || tab === "compositions") return tab;
    return "all";
  };
  const [activeCategory, setActiveCategory] = useState<
    "all" | "arrangements" | "compositions"
  >(resolveCategoryTab());

  // Function to fetch composer data
  const fetchComposerData = async () => {
    try {
      if (!appUser?.id) {
        toast.error("Not authenticated");
        return;
      }

      // Fetch compositions via the API (already scoped to this composer by the worker)
      const compositions = await compositionService.getByComposer(appUser.id);
      const compList = Array.isArray(compositions) ? compositions : [];

      // Fetch arrangements via the API
      let arrList: any[] = [];
      try {
        const arrangements = await arrangementService.getByArranger(appUser.id);
        arrList = Array.isArray(arrangements) ? arrangements : [];
      } catch (err) {
        console.error("Error fetching arrangements:", err);
      }

      // Merge arrangements into the compositions list for unified display
      const allWorks = [
        ...compList,
        ...arrList.map((arr: any) => ({
          ...arr,
          composition_id: arr.id,
          pdf_url: arr.pdf_url || arr.file_url,
          category_name: "arrangements",
          categories: { name: "arrangements" },
        })),
      ];

      // Fetch purchases for these compositions via the worker
      const compIds = allWorks.map((c: any) => c.id).filter(Boolean);
      let purchases: Array<{ composition_id?: string | null; price_paid?: number | null }> = [];
      if (compIds.length > 0) {
        try {
          const purchRes = await apiRequest<any[]>("/admin/purchases", {
            method: "GET",
            requiresAuth: true,
            timeoutMs: 15000,
          });
          const allPurchases = Array.isArray(purchRes) ? purchRes : [];
          const compIdSet = new Set(compIds);
          purchases = allPurchases
            .filter((p) => compIdSet.has(p.composition_id))
            .map((p) => ({
              composition_id: p.composition_id,
              price_paid: p.price_paid || 0,
            }));
        } catch {
          // Purchases endpoint may not exist yet; continue with empty
        }
      }

      // Fetch payment submissions for these compositions
      let approvedSubmissions: Array<{ composition_id?: string | null; amount?: number | null; purchase_id?: string | null; status?: string }> = [];
      if (compIds.length > 0) {
        try {
          const subRes = await apiRequest<any[]>("/admin/payment-submissions", {
            method: "GET",
            requiresAuth: true,
            timeoutMs: 15000,
          });
          const allSubs = Array.isArray(subRes) ? subRes : [];
          const compIdSet = new Set(compIds);
          approvedSubmissions = allSubs
            .filter((s) => s.status === "approved" && compIdSet.has(s.composition_id))
            .map((s) => ({
              composition_id: s.composition_id,
              price_paid: Number(s.amount || 0),
              purchase_id: s.purchase_id || null,
            }));
        } catch {
          // Payment submissions endpoint may not exist yet; continue with empty
        }
      }

      const purchaseIdSet = new Set(
        (purchases || []).map((purchase) => String(purchase.composition_id || "")),
      );
      const approvedRows =
        approvedSubmissions
          ?.filter(
            (submission) =>
              !submission.purchase_id ||
              !purchaseIdSet.has(String(submission.composition_id)),
          )
          .map((submission) => ({
            composition_id: submission.composition_id,
            price_paid: Number(submission.price_paid || 0),
          })) || [];

      const combinedPurchases = [
        ...(purchases || []).map((purchase) => ({
          composition_id: purchase.composition_id,
          price_paid: purchase.price_paid,
        })),
        ...approvedRows,
      ];

      const totalRevenue =
        combinedPurchases.reduce((sum, p) => sum + (p.price_paid || 0), 0) || 0;
      const totalSales = combinedPurchases.length || 0;

      // Enrich compositions with stats from purchases
      const compIdPurchaseMap = new Map<string, number>();
      combinedPurchases.forEach((p) => {
        if (p.composition_id) {
          compIdPurchaseMap.set(
            p.composition_id,
            (compIdPurchaseMap.get(p.composition_id) || 0) + 1,
          );
        }
      });

      const enrichedCompositions = allWorks.map((c: any) => ({
        ...c,
        composition_stats: [
          {
            views: c.views || 0,
            purchases: compIdPurchaseMap.get(c.id) || 0,
          },
        ],
        categories: c.category_name ? { name: c.category_name } : null,
        category_name: c.category_name || null,
      }));

      setStats({
        composerCompositions: enrichedCompositions,
        totalRevenue,
        totalSales,
        purchases: combinedPurchases,
        loading: false,
      });
    } catch (error) {
      console.error("Error fetching composer data:", error);
      toast.error("Failed to load dashboard");
      setStats((prev) => ({ ...prev, loading: false }));
    }
  };

  // Fetch data on component mount
  useEffect(() => {
    fetchComposerData();
  }, [appUser?.auth_uid]);

  // Refetch when upload dialog transitions from open -> closed.
  useEffect(() => {
    if (previousUploadOpen.current && !isUploadOpen) {
      fetchComposerData();
    }
    previousUploadOpen.current = isUploadOpen;
  }, [isUploadOpen]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.matchMedia("(max-width: 1024px)").matches) {
      setListingViewMode("cards");
    }
  }, []);

  useEffect(() => {
    setActiveCategory(resolveCategoryTab());
  }, [location.search]);

  // Redirect unauthenticated users to login and preserve their original route.
  useEffect(() => {
    if (authLoading) return;

    const token = localStorage.getItem("murekefu_auth_token");
    if (!appUser && token) {
      return; // Wait for auth to load
    }

    if (!appUser) {
      const currentPath = `${location.pathname}${location.search}${location.hash}`;
      persistPostLoginRedirect(currentPath);
      navigate(buildLoginPath({ nextPath: currentPath }), { replace: true });
      return;
    }

    if (!appUser.roles?.includes("composer") && !appUser.roles?.includes("admin")) {
      navigate(appUser.roles?.includes("learner") ? "/learner" : "/buyer", { replace: true });
    }
  }, [appUser, authLoading, location.hash, location.pathname, location.search, navigate]);

  const { composerCompositions, loading, purchases } = stats;
  const resolveCategoryName = (composition: CompositionWithStats) =>
    String(
      composition.categories?.name || composition.category_name || "",
    ).trim().toLowerCase();
  const filteredCompositions = composerCompositions.filter((composition) => {
    const query = searchQuery.trim().toLowerCase();
    const haystack = [
      composition.title,
      composition.description,
      composition.language,
      composition.difficulty,
      composition.duration,
      resolveCategoryName(composition),
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    if (query && !haystack.includes(query)) return false;
    if (activeCategory === "all") return true;
    return resolveCategoryName(composition) === activeCategory;
  });
  const sortedFilteredCompositions = [...filteredCompositions].sort((a, b) => {
    const statsA = a.composition_stats?.[0] || { views: 0, purchases: 0 };
    const statsB = b.composition_stats?.[0] || { views: 0, purchases: 0 };
    switch (sortMode) {
      case "oldest":
        return new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime();
      case "title":
        return String(a.title || "").localeCompare(String(b.title || ""));
      case "price-low":
        return Number(a.price || 0) - Number(b.price || 0);
      case "price-high":
        return Number(b.price || 0) - Number(a.price || 0);
      case "views":
        return Number(statsB.views || 0) - Number(statsA.views || 0);
      case "purchases":
        return Number(statsB.purchases || 0) - Number(statsA.purchases || 0);
      case "newest":
      default:
        return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime();
    }
  });
  const compositionIdSet = new Set(filteredCompositions.map((comp) => comp.id));
  const scopedPurchases =
    activeCategory === "all"
      ? purchases
      : purchases.filter((purchase) =>
          compositionIdSet.has(String(purchase.composition_id || "")),
        );
  const totalRevenue =
    scopedPurchases.reduce((sum, purchase) => sum + (purchase.price_paid || 0), 0) ||
    0;
  const totalSales = scopedPurchases.length;
  const publishedCount = filteredCompositions.filter(
    (composition) => composition.is_published,
  ).length;
  const averagePrice =
    filteredCompositions.length > 0
      ? filteredCompositions.reduce((sum, composition) => sum + composition.price, 0) /
        filteredCompositions.length
      : 0;
  const activeCategoryTitle =
    activeCategory === "arrangements"
      ? "My Arrangements"
      : activeCategory === "compositions"
        ? "My Compositions"
        : "My Works";
  const activeCategoryDescription =
    activeCategory === "arrangements"
      ? "Track your arrangement listings and performance."
      : activeCategory === "compositions"
        ? "Manage and track your original compositions."
        : "Track performance across your catalog.";
  const isArrangementsView = activeCategory === "arrangements";
  const isCompositionsView = activeCategory === "compositions";
  // Composer Studio and its category views share the same compact workspace layout.
  const isCompactWorkspace = true;
  const heroTitle = isArrangementsView
    ? "My Arrangements"
    : isCompositionsView
      ? "My Compositions"
      : "My Works";
  const heroDescription = isArrangementsView
    ? "Manage arrangement listings, update pricing, and monitor engagement."
    : isCompositionsView
      ? "Manage original compositions, update listings, and track performance."
      : "Manage your catalog, pricing, and performance in one place.";
  const entryLabel = isArrangementsView
    ? "Arrangement"
    : isCompositionsView
      ? "Composition"
      : "Work";
  const emptyStateMessage =
    activeCategory === "arrangements"
      ? "You have not uploaded any arrangements yet."
      : activeCategory === "compositions"
        ? "You have not uploaded any compositions yet."
        : "You have not uploaded any works yet.";
  const scrollToCompositions = () => {
    compositionsSectionRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  };
  const scrollToReports = () => {
    reportsSectionRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  };
  const jumpToSection = (hash: string) => {
    navigate(
      {
        pathname: location.pathname,
        search: location.search,
        hash,
      },
      { replace: false },
    );

    window.requestAnimationFrame(() => {
      const target = document.getElementById(hash.replace(/^#/, ""));
      target?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };

  const listingReportRows = sortedFilteredCompositions.map((composition) => {
    const listingStats = composition.composition_stats?.[0] || {
      views: 0,
      purchases: 0,
    };

    return {
      title: String(composition.title || "Untitled"),
      category: resolveCategoryName(composition) || "-",
      price: Number(composition.price || 0),
      status: composition.is_published ? "Published" : "Draft",
      language: composition.language || "-",
      views: Number(listingStats.views || 0),
      purchases: Number(listingStats.purchases || 0),
      created: String(composition.created_at || ""),
    };
  });

  const salesReportRows = sortedFilteredCompositions.map((composition) => {
    const compositionPurchases = scopedPurchases.filter(
      (purchase) => String(purchase.composition_id || "") === String(composition.id),
    );
    const sales = compositionPurchases.length;
    const revenue = compositionPurchases.reduce(
      (sum, purchase) => sum + Number(purchase.price_paid || 0),
      0,
    );

    return {
      title: String(composition.title || "Untitled"),
      category: resolveCategoryName(composition) || "-",
      sales,
      revenue,
      avgPrice: sales > 0 ? revenue / sales : Number(composition.price || 0),
    };
  });

  const exportComposerListingsReport = async (selectedKeys: string[]) => {
    const selectedFields = COMPOSER_LISTINGS_REPORT_FIELDS.filter((field) =>
      selectedKeys.includes(field.key),
    );

    await exportTableReportToPdf({
      title: `${heroTitle} Listings Report`,
      subtitle: `${listingReportRows.length} listing${listingReportRows.length === 1 ? "" : "s"} in view`,
      fileName: `${heroTitle.toLowerCase().replace(/\s+/g, "_")}_listings_report.pdf`,
      columns: selectedFields.map((field) => field.label),
      rows: listingReportRows.map((row) =>
        selectedFields.map((field) => {
          if (field.key === "price") return formatKesAmount(row.price);
          if (field.key === "created") {
            return row.created ? new Date(row.created).toLocaleDateString() : "-";
          }
          return String(row[field.key as keyof typeof row] ?? "-");
        }),
      ),
    });
  };

  const exportComposerSalesReport = async (selectedKeys: string[]) => {
    const selectedFields = COMPOSER_SALES_REPORT_FIELDS.filter((field) =>
      selectedKeys.includes(field.key),
    );

    await exportTableReportToPdf({
      title: `${heroTitle} Sales Report`,
      subtitle: `${salesReportRows.length} listing${salesReportRows.length === 1 ? "" : "s"} with sales visibility`,
      fileName: `${heroTitle.toLowerCase().replace(/\s+/g, "_")}_sales_report.pdf`,
      columns: selectedFields.map((field) => field.label),
      rows: salesReportRows.map((row) =>
        selectedFields.map((field) => {
          if (field.key === "revenue") return formatKesAmount(row.revenue);
          if (field.key === "avgPrice") return formatKesAmount(row.avgPrice);
          return String(row[field.key as keyof typeof row] ?? "-");
        }),
      ),
    });
  };
  const handleViewComposition = (composition: CompositionWithStats) => {
    setSelectedComposition(composition);
    setIsViewOpen(true);
  };

  const handleOpenEdit = (composition: CompositionWithStats) => {
    setSelectedComposition(composition);
    setEditForm({
      title: composition.title || "",
      description: composition.description || "",
      price: String(composition.price ?? 0),
      is_published: Boolean(composition.is_published),
      difficulty: composition.difficulty || "",
      duration: composition.duration || "",
      language: composition.language || "",
      accompaniment: composition.accompaniment || "",
      voice_parts: Array.isArray(composition.voice_parts)
        ? composition.voice_parts
        : [],
    });
    setIsEditOpen(true);
  };

  const updateEditField = <K extends keyof typeof editForm>(
    key: K,
    value: (typeof editForm)[K],
  ) => {
    setEditForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleSaveEdit = async () => {
    if (!selectedComposition?.id) return;
    const parsedPrice = Number(editForm.price);
    if (!editForm.title.trim()) {
      toast.error("Title is required");
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      toast.error("Enter a valid non-negative price");
      return;
    }

    setSaveLoading(true);
    try {
      const isArrangement = resolveCategoryName(selectedComposition) === "arrangements";
      if (isArrangement) {
        await arrangementService.update(selectedComposition.id, {
          title: editForm.title.trim(),
          description: editForm.description.trim(),
          price: parsedPrice,
          is_published: editForm.is_published,
        });
      } else {
        await compositionService.update(selectedComposition.id, {
          title: editForm.title.trim(),
          description: editForm.description.trim(),
          price: parsedPrice,
          price_currency: "KES",
          is_published: editForm.is_published,
          difficulty: editForm.difficulty || null,
          duration: editForm.duration || null,
          language: editForm.language || null,
          accompaniment: editForm.accompaniment || null,
          voice_parts: editForm.voice_parts,
        });
      }

      toast.success("Composition updated");
      setIsEditOpen(false);
      setSelectedComposition(null);
      await fetchComposerData();
    } catch (error: any) {
      console.error("[composer-dashboard] update failed:", error);
      toast.error(error?.message || "Failed to update composition");
    } finally {
      setSaveLoading(false);
    }
  };

  const handleDeleteComposition = async (composition: CompositionWithStats) => {
    const confirmed = window.confirm(
      `Delete "${composition.title}"? This will remove it from the marketplace and revoke access for buyers who own it.`,
    );
    if (!confirmed) return;

    setActionLoadingId(composition.id);
    try {
      const isArrangement = resolveCategoryName(composition) === "arrangements";
      if (isArrangement) await arrangementService.delete(composition.id);
      else await compositionService.delete(composition.id);
      toast.success(isArrangement ? "Arrangement deleted" : "Composition deleted");
      await fetchComposerData();
    } catch (error: any) {
      console.error("[composer-dashboard] delete failed:", error);
      toast.error(error?.message || "Failed to delete composition");
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleOpenPdf = async () => {
    if (!selectedComposition?.id) return;

    try {
      const isArrangement = resolveCategoryName(selectedComposition) === "arrangements";
      const latest = (isArrangement
        ? await arrangementService.getById(selectedComposition.id)
        : await compositionService.getById(selectedComposition.id)) as any;
      const pdfUrl = latest?.pdf_url || latest?.file_url || selectedComposition.pdf_url;
      if (!pdfUrl) {
        toast.error("No PDF URL found for this composition");
        return;
      }

      window.open(pdfUrl, "_blank", "noopener,noreferrer");
    } catch (error: any) {
      console.error("[composer-dashboard] open PDF failed:", error);
      toast.error(error?.message || "Failed to open composition PDF");
    }
  };

  return (
    <DashboardShell
      title={heroTitle}
      description={heroDescription}
      className={isCompactWorkspace ? "composer-compact-workspace" : undefined}
      navItems={isCompactWorkspace ? [] : [
        {
          id: "overview",
          label: "Overview",
          path: "#composer-overview",
          icon: BarChart3,
        },
        {
          id: "listings",
          label: activeCategoryTitle,
          path: "#composer-listings",
          icon: Music,
        },
        {
          id: "reports",
          label: "Reporting",
          path: "#composer-reports",
          icon: FileDown,
        },
      ]}
      menuDescription="Use the composer menu to move between overview, listings, and report exports inside this workspace."
      actions={
        <>
          {isCompactWorkspace ? (
            <Dialog open={isBulkUploadOpen} onOpenChange={setIsBulkUploadOpen}>
              <DialogTrigger asChild>
                <Button type="button" variant="outline" size="sm" className="h-9">
                  <Plus className="mr-1.5 size-4" /> Bulk PDF
                </Button>
              </DialogTrigger>
              <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
                <DialogHeader>
                  <DialogTitle>Bulk upload {entryLabel.toLowerCase()}s</DialogTitle>
                  <DialogDescription>Upload multiple PDF scores as unpublished drafts.</DialogDescription>
                </DialogHeader>
                <BulkUploadWork type={isArrangementsView ? "arrangement" : "composition"} onClose={() => setIsBulkUploadOpen(false)} onComplete={() => void fetchComposerData()} />
              </DialogContent>
            </Dialog>
          ) : null}
          <Dialog open={isUploadOpen} onOpenChange={setIsUploadOpen}>
            <DialogTrigger asChild>
              <Button size="sm" className="h-9 gap-2">
                <Plus className="size-4" />
                Upload New {entryLabel}
              </Button>
            </DialogTrigger>
            <DialogContent className="max-h-[90vh] overflow-y-auto border-border/70 bg-card/95 sm:max-w-2xl">
              <DialogHeader>
                <DialogTitle>Upload New {entryLabel}</DialogTitle>
                <DialogDescription>
                  Add a new choral {entryLabel.toLowerCase()} to the marketplace
                </DialogDescription>
              </DialogHeader>
              <UploadWork
                onClose={() => setIsUploadOpen(false)}
                type={
                  isArrangementsView
                    ? "arrangement"
                    : isCompositionsView
                      ? "composition"
                      : "composition"
                }
              />
            </DialogContent>
          </Dialog>
        </>
      }
    >

        <div className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Composer work categories">
          <Button type="button" size="sm" variant={activeCategory === "arrangements" ? "secondary" : "outline"} className="h-9 shrink-0 rounded-full px-4" onClick={() => navigate("/composer?tab=arrangements")} aria-pressed={activeCategory === "arrangements"}>Arrangements</Button>
          <Button type="button" size="sm" variant={activeCategory === "compositions" ? "secondary" : "outline"} className="h-9 shrink-0 rounded-full px-4" onClick={() => navigate("/composer?tab=compositions")} aria-pressed={activeCategory === "compositions"}>Compositions</Button>
          <Button type="button" size="sm" variant={activeCategory === "all" ? "secondary" : "outline"} className="h-9 shrink-0 rounded-full px-4" onClick={() => navigate("/composer")} aria-pressed={activeCategory === "all"}>All works</Button>
        </div>

        <Dialog open={isViewOpen} onOpenChange={setIsViewOpen}>
          <DialogContent className="border-border/70 bg-card/95 sm:max-w-2xl">
            <DialogHeader>
              <DialogTitle>
                {selectedComposition?.title || "Composition"}
              </DialogTitle>
              <DialogDescription>
                Composition details and performance.
              </DialogDescription>
            </DialogHeader>
            {selectedComposition && (
              <div className="space-y-5">
                <p className="rounded-xl border border-border/60 bg-muted/45 p-4 text-sm leading-relaxed text-muted-foreground">
                  {selectedComposition.description || "No description provided."}
                </p>
                <div className="grid gap-3 text-sm sm:grid-cols-2">
                  <div className="rounded-lg border border-border/60 bg-card/60 p-3">
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Price
                    </p>
                    <p className="mt-1 text-base font-semibold">
                      {formatKesAmount(Number(selectedComposition.price || 0))}
                    </p>
                  </div>
                  <div className="rounded-lg border border-border/60 bg-card/60 p-3">
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Status
                    </p>
                    <p className="mt-1 text-base font-semibold">
                      {selectedComposition.is_published ? "Published" : "Draft"}
                    </p>
                  </div>
                  <div className="rounded-lg border border-border/60 bg-card/60 p-3">
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Difficulty
                    </p>
                    <p className="mt-1 text-base font-semibold">
                      {selectedComposition.difficulty || "-"}
                    </p>
                  </div>
                  <div className="rounded-lg border border-border/60 bg-card/60 p-3">
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Language
                    </p>
                    <p className="mt-1 text-base font-semibold">
                      {selectedComposition.language || "-"}
                    </p>
                  </div>
                  <div className="rounded-lg border border-border/60 bg-card/60 p-3">
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Views
                    </p>
                    <p className="mt-1 text-base font-semibold">
                      {selectedComposition.composition_stats?.[0]?.views || 0}
                    </p>
                  </div>
                  <div className="rounded-lg border border-border/60 bg-card/60 p-3">
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Purchases
                    </p>
                    <p className="mt-1 text-base font-semibold">
                      {selectedComposition.composition_stats?.[0]?.purchases || 0}
                    </p>
                  </div>
                </div>
                {selectedComposition.pdf_url && (
                  <Button variant="outline" onClick={() => void handleOpenPdf()}>
                    Open PDF Score
                  </Button>
                )}
              </div>
            )}
          </DialogContent>
        </Dialog>

        <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
          <DialogContent className="max-h-[90vh] overflow-y-auto border-border/70 bg-card/95 sm:max-w-2xl">
            <DialogHeader>
              <DialogTitle>Edit Composition</DialogTitle>
              <DialogDescription>Update listing details.</DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <p className="mb-1 text-sm font-medium text-muted-foreground">
                  Title
                </p>
                <Input
                  value={editForm.title}
                  onChange={(e) => updateEditField("title", e.target.value)}
                  disabled={saveLoading}
                  className="bg-background/80"
                />
              </div>
              <div>
                <p className="mb-1 text-sm font-medium text-muted-foreground">
                  Description
                </p>
                <Textarea
                  value={editForm.description}
                  onChange={(e) => updateEditField("description", e.target.value)}
                  disabled={saveLoading}
                  className="min-h-[7rem] bg-background/80"
                />
              </div>
              <div>
                <p className="mb-1 text-sm font-medium text-muted-foreground">
                  Price (KES)
                </p>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={editForm.price}
                  onChange={(e) => updateEditField("price", e.target.value)}
                  disabled={saveLoading}
                  className="bg-background/80"
                />
              </div>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <div>
                  <p className="mb-1 text-sm font-medium text-muted-foreground">
                    Difficulty
                  </p>
                  <Input
                    value={editForm.difficulty}
                    onChange={(e) => updateEditField("difficulty", e.target.value)}
                    disabled={saveLoading}
                    className="bg-background/80"
                  />
                </div>
                <div>
                  <p className="mb-1 text-sm font-medium text-muted-foreground">
                    Duration
                  </p>
                  <Input
                    value={editForm.duration}
                    onChange={(e) => updateEditField("duration", e.target.value)}
                    disabled={saveLoading}
                    className="bg-background/80"
                  />
                </div>
                <div>
                  <p className="mb-1 text-sm font-medium text-muted-foreground">
                    Language
                  </p>
                  <Input
                    value={editForm.language}
                    onChange={(e) => updateEditField("language", e.target.value)}
                    disabled={saveLoading}
                    className="bg-background/80"
                  />
                </div>
                <div>
                  <p className="mb-1 text-sm font-medium text-muted-foreground">
                    Accompaniment
                  </p>
                  <Input
                    value={editForm.accompaniment}
                    onChange={(e) =>
                      updateEditField("accompaniment", e.target.value)
                    }
                    disabled={saveLoading}
                    className="bg-background/80"
                  />
                </div>
              </div>
              <div>
                <p className="mb-1 text-sm font-medium text-muted-foreground">
                  Voice Parts (comma separated)
                </p>
                <Input
                  value={editForm.voice_parts.join(", ")}
                  onChange={(e) =>
                    updateEditField(
                      "voice_parts",
                      e.target.value
                        .split(",")
                        .map((part) => part.trim())
                        .filter(Boolean),
                    )
                  }
                  disabled={saveLoading}
                  className="bg-background/80"
                />
              </div>
              <label className="flex items-center gap-2 rounded-lg border border-border/70 bg-muted/45 px-3 py-2 text-sm">
                <input
                  type="checkbox"
                  checked={editForm.is_published}
                  onChange={(e) =>
                    updateEditField("is_published", e.target.checked)
                  }
                  disabled={saveLoading}
                  className="size-4 rounded border-border"
                />
                Published
              </label>
            </div>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => setIsEditOpen(false)}
                disabled={saveLoading}
              >
                Cancel
              </Button>
              <Button onClick={handleSaveEdit} disabled={saveLoading}>
                {saveLoading ? (
                  <>
                    <Loader className="mr-2 size-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  "Save Changes"
                )}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <section
          id="composer-overview"
          className={isCompactWorkspace ? "grid grid-cols-2 gap-2 sm:gap-3" : "grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3"}
        >
          <Card role="button" tabIndex={0} onClick={scrollToCompositions} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); scrollToCompositions(); } }} className={isCompactWorkspace ? "cursor-pointer border border-border/60 bg-card/70 shadow-none" : "texture-speckle lift-card hover:cursor-pointer border-0 bg-gradient-to-br from-[#0f766e] to-[#0b4a52] text-white shadow-[0_24px_40px_-34px_rgba(15,23,42,0.95)]"}>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className={isCompactWorkspace ? "text-xs font-medium text-muted-foreground" : "text-sm font-medium text-white/90"}>
                Revenue
              </CardTitle>
              <DollarSign className={isCompactWorkspace ? "size-4 text-muted-foreground" : "size-5 text-white/95"} />
            </CardHeader>
            <CardContent className={isCompactWorkspace ? "pt-0 pb-3" : undefined}>
              <div className={isCompactWorkspace ? "text-lg font-semibold tracking-tight sm:text-xl" : "text-2xl font-semibold tracking-tight"}>
                {formatKesAmount(totalRevenue)}
              </div>
              <p className={isCompactWorkspace ? "mt-0.5 text-[11px] text-muted-foreground" : "mt-1 text-xs text-white/80"}>From {totalSales} sales</p>
            </CardContent>
          </Card>

          <Card role="button" tabIndex={0} onClick={scrollToCompositions} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); scrollToCompositions(); } }} className={isCompactWorkspace ? "cursor-pointer border border-border/60 bg-card/70 shadow-none" : "texture-speckle lift-card hover:cursor-pointer border-0 bg-gradient-to-br from-[#174f3b] to-[#1f7a59] text-white shadow-[0_24px_40px_-34px_rgba(15,23,42,0.95)]"}>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className={isCompactWorkspace ? "text-xs font-medium text-muted-foreground" : "text-sm font-medium text-white/90"}>
                Published
              </CardTitle>
              <Music className={isCompactWorkspace ? "size-4 text-muted-foreground" : "size-5 text-white/95"} />
            </CardHeader>
            <CardContent className={isCompactWorkspace ? "pt-0 pb-3" : undefined}>
              <div className={isCompactWorkspace ? "text-lg font-semibold tracking-tight sm:text-xl" : "text-2xl font-semibold tracking-tight"}>
                {publishedCount}
              </div>
              <p className={isCompactWorkspace ? "mt-0.5 text-[11px] text-muted-foreground" : "mt-1 text-xs text-white/80"}>
                {filteredCompositions.length - publishedCount} draft
                {filteredCompositions.length - publishedCount === 1 ? "" : "s"}
              </p>
            </CardContent>
          </Card>

          {!isCompactWorkspace ? <Card role="button" tabIndex={0} onClick={() => jumpToSection("#composer-reports")} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); jumpToSection("#composer-reports"); } }} className="texture-speckle lift-card hover:cursor-pointer border-0 bg-gradient-to-br from-[#7c4a03] to-[#b45309] text-white shadow-[0_24px_40px_-34px_rgba(15,23,42,0.95)] sm:col-span-2 xl:col-span-1">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-white/90">
                Average Price
              </CardTitle>
              <TrendingUp className="size-5 text-white/95" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-semibold tracking-tight">
                {formatKesAmount(averagePrice)}
              </div>
              <p className="mt-1 text-xs text-white/80">
                Across {filteredCompositions.length} listing
                {filteredCompositions.length === 1 ? "" : "s"}
              </p>
            </CardContent>
          </Card> : null}
        </section>

        <Card id="composer-listings" ref={compositionsSectionRef} className={isCompactWorkspace ? "scroll-mt-24 overflow-hidden border border-border/60 bg-card/80 shadow-none" : "lift-card scroll-mt-28 overflow-hidden border border-border/70 bg-card/95 shadow-[0_24px_38px_-32px_rgba(15,23,42,0.85)]"}>
          <CardHeader className={isCompactWorkspace ? "border-b border-border/50 p-3" : "border-b border-border/60 bg-gradient-to-r from-primary/12 via-secondary/20 to-transparent"}>
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <CardTitle className={isCompactWorkspace ? "text-base" : undefined}>{activeCategoryTitle}</CardTitle>
                {!isCompactWorkspace ? <CardDescription>{activeCategoryDescription}</CardDescription> : null}
              </div>
              <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:items-center sm:justify-end">
                <div className={isCompactWorkspace ? "relative w-full sm:w-64" : "relative w-full sm:w-72"}>
                  <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={searchQuery}
                    onChange={(event) => setSearchQuery(event.target.value)}
                    placeholder={`Search ${entryLabel.toLowerCase()}s...`}
                    className={isCompactWorkspace ? "h-9 border-border/70 bg-background/70 pl-9 pr-8 text-sm" : "h-10 border-border/70 bg-background/70 pl-9 pr-8 text-sm"}
                  />
                  {searchQuery ? (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full border border-border/60 bg-background/70 p-1 text-muted-foreground transition hover:text-foreground"
                      aria-label="Clear search"
                    >
                      <X className="size-3.5" />
                    </button>
                  ) : null}
                </div>
                <Select value={sortMode} onValueChange={(value) => setSortMode(value as typeof sortMode)}>
                  <SelectTrigger className={isCompactWorkspace ? "h-9 w-full border-border/70 bg-background/70 text-sm sm:w-[170px]" : "h-10 w-full border-border/70 bg-background/70 text-sm sm:w-[190px]"}>
                    <SelectValue placeholder="Sort listings" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="newest">Newest First</SelectItem>
                    <SelectItem value="oldest">Oldest First</SelectItem>
                    <SelectItem value="title">Title A-Z</SelectItem>
                    <SelectItem value="price-low">Price: Low to High</SelectItem>
                    <SelectItem value="price-high">Price: High to Low</SelectItem>
                    <SelectItem value="views">Most Viewed</SelectItem>
                    <SelectItem value="purchases">Most Purchased</SelectItem>
                  </SelectContent>
                </Select>
                <div className="flex items-center gap-1 rounded-full border border-border/70 bg-background/70 p-1">
                  <Button
                    type="button"
                    variant={listingViewMode === "cards" ? "secondary" : "ghost"}
                    size="icon"
                    className="h-8 w-8 rounded-full"
                    onClick={() => setListingViewMode("cards")}
                    aria-label="Card view"
                  >
                    <Grid3x3 className="size-4" />
                  </Button>
                  <Button
                    type="button"
                    variant={listingViewMode === "table" ? "secondary" : "ghost"}
                    size="icon"
                    className="h-8 w-8 rounded-full"
                    onClick={() => setListingViewMode("table")}
                    aria-label="Table view"
                  >
                    <List className="size-4" />
                  </Button>
                </div>
              </div>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {loading ? (
              <div className="flex flex-col items-center justify-center py-14 text-center">
                <Loader className="mb-4 size-8 animate-spin text-muted-foreground" />
                <p className="text-sm text-muted-foreground">
                  Loading your compositions...
                </p>
              </div>
            ) : sortedFilteredCompositions.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-center">
                <div className="mb-4 rounded-full border border-border/70 bg-muted/50 p-5">
                  <Music className="size-8 text-muted-foreground" />
                </div>
                <p className="mb-5 max-w-md text-sm text-muted-foreground">
                  {emptyStateMessage}
                </p>
                <Button onClick={() => setIsUploadOpen(true)}>
                  <Plus className="mr-2 size-4" />
                  Upload Your First {entryLabel}
                </Button>
              </div>
            ) : listingViewMode === "cards" ? (
              <div className={isCompactWorkspace ? "divide-y divide-border/50" : "grid gap-4 p-4 md:grid-cols-2 xl:grid-cols-3"}>
                {sortedFilteredCompositions.map((comp) => {
                  const compStats = comp.composition_stats?.[0] || {
                    views: 0,
                    purchases: 0,
                  };
                  const description =
                    comp.description?.trim() || "No description provided.";
                  const descriptionPreview =
                    description.length > 110
                      ? `${description.slice(0, 110)}...`
                      : description;

                  if (isCompactWorkspace) {
                    return (
                      <div key={comp.id} className="group flex items-center gap-3 px-3 py-3 transition-colors hover:bg-muted/25 sm:gap-4 sm:px-4">
                        <div className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border/60 bg-muted/60 text-muted-foreground sm:size-14">
                          {comp.thumbnail_url ? <img src={comp.thumbnail_url} alt="" loading="lazy" className="h-full w-full object-cover" /> : <Music className="size-5" />}
                        </div>
                        <button type="button" className="min-w-0 flex-1 text-left" onClick={() => handleViewComposition(comp)}>
                          <span className="flex min-w-0 flex-wrap items-center gap-2">
                            <span className="max-w-full truncate text-sm font-semibold text-foreground">{comp.title}</span>
                            <Badge variant={comp.is_published ? "default" : "secondary"} className="shrink-0 text-[10px]">{comp.is_published ? "Published" : "Draft"}</Badge>
                          </span>
                          <span className="mt-1 block truncate text-xs text-muted-foreground">{descriptionPreview}</span>
                          <span className="mt-1 block text-xs text-muted-foreground">{formatKesAmount(comp.price)} <span aria-hidden="true">·</span> {compStats.views} views <span aria-hidden="true">·</span> {compStats.purchases} purchases</span>
                        </button>
                        <div className="flex shrink-0 items-center gap-0.5">
                          <Button variant="ghost" size="icon" className="size-8" title="View" aria-label={`View ${comp.title}`} onClick={() => handleViewComposition(comp)}><Eye className="size-4" /></Button>
                          <Button variant="ghost" size="icon" className="size-8" title="Edit" aria-label={`Edit ${comp.title}`} onClick={() => handleOpenEdit(comp)} disabled={actionLoadingId === comp.id || saveLoading}><Edit className="size-4" /></Button>
                          <Button variant="ghost" size="icon" className="size-8" title="Delete" aria-label={`Delete ${comp.title}`} onClick={() => handleDeleteComposition(comp)} disabled={actionLoadingId === comp.id || saveLoading}>{actionLoadingId === comp.id ? <Loader className="size-4 animate-spin" /> : <Trash2 className="size-4 text-destructive" />}</Button>
                        </div>
                      </div>
                    );
                  }
                  return (
                    <Card
                      key={comp.id}
                      className="border-border/60 bg-background/65 shadow-[0_18px_30px_-26px_rgba(15,23,42,0.7)]"
                    >
                      <CardContent className="p-4">
                        <div className="flex items-start gap-3">
                          <div className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border/60 bg-muted/60 text-muted-foreground">
                            {comp.thumbnail_url ? <img src={comp.thumbnail_url} alt="" loading="lazy" className="h-full w-full object-cover" /> : <Music className="size-5" />}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="min-w-0 truncate text-base font-semibold text-foreground">{comp.title}</p>
                              <Badge variant={comp.is_published ? "default" : "secondary"} className="shrink-0">{comp.is_published ? "Published" : "Draft"}</Badge>
                            </div>
                            <p className="mt-1 line-clamp-2 text-sm leading-5 text-muted-foreground">{descriptionPreview}</p>
                          </div>
                        </div>

                        <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                          <div className="rounded-xl border border-border/60 bg-muted/35 px-3 py-2">
                            <p className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                              Price
                            </p>
                            <p className="mt-1 font-semibold text-foreground">
                              {formatKesAmount(comp.price)}
                            </p>
                          </div>
                          <div className="rounded-xl border border-border/60 bg-muted/35 px-3 py-2">
                            <p className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                              Category
                            </p>
                            <p className="mt-1 font-semibold text-foreground">
                              {resolveCategoryName(comp) || "-"}
                            </p>
                          </div>
                          <div className="rounded-xl border border-border/60 bg-muted/35 px-3 py-2">
                            <p className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                              Views
                            </p>
                            <p className="mt-1 font-semibold text-foreground">
                              {compStats.views}
                            </p>
                          </div>
                          <div className="rounded-xl border border-border/60 bg-muted/35 px-3 py-2">
                            <p className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                              Purchases
                            </p>
                            <p className="mt-1 font-semibold text-foreground">
                              {compStats.purchases}
                            </p>
                          </div>
                        </div>

                        <div className="mt-4 flex items-center justify-between text-xs text-muted-foreground">
                          <span>{new Date(comp.created_at).toLocaleDateString()}</span>
                          <span>{comp.language || "No language set"}</span>
                        </div>

                        <div className="mt-4 flex flex-wrap gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleViewComposition(comp)}
                            disabled={actionLoadingId === comp.id || saveLoading}
                          >
                            <Eye className="mr-2 size-4" />
                            View
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleOpenEdit(comp)}
                            disabled={actionLoadingId === comp.id || saveLoading}
                          >
                            <Edit className="mr-2 size-4" />
                            Edit
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleDeleteComposition(comp)}
                            disabled={actionLoadingId === comp.id || saveLoading}
                          >
                            <Trash2 className="mr-2 size-4" />
                            Delete
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="border-border/60 bg-muted/35">
                      <TableHead className="min-w-56">Title</TableHead>
                      <TableHead>Price</TableHead>
                      <TableHead className="text-right">Views</TableHead>
                      <TableHead className="text-right">Purchases</TableHead>
                      <TableHead>Date Added</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {sortedFilteredCompositions.map((comp) => {
                      const compStats = comp.composition_stats?.[0] || {
                        views: 0,
                        purchases: 0,
                      };
                      const description =
                        comp.description?.trim() || "No description provided.";
                      const descriptionPreview =
                        description.length > 72
                          ? `${description.slice(0, 72)}...`
                          : description;

                      return (
                        <TableRow key={comp.id} className="border-border/45">
                          <TableCell>
                            <div>
                              <p className="font-semibold text-foreground">
                                {comp.title}
                              </p>
                              <p className="text-sm text-muted-foreground">
                                {descriptionPreview}
                              </p>
                            </div>
                          </TableCell>
                          <TableCell className="font-medium">
                            {formatKesAmount(comp.price)}
                          </TableCell>
                          <TableCell className="text-right">
                            {compStats.views}
                          </TableCell>
                          <TableCell className="text-right">
                            {compStats.purchases}
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-muted-foreground">
                            {new Date(comp.created_at).toLocaleDateString()}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={
                                comp.is_published ? "default" : "secondary"
                              }
                            >
                              {comp.is_published ? "Published" : "Draft"}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-1">
                              <Button
                                variant="ghost"
                                size="icon"
                                title="View"
                                onClick={() => handleViewComposition(comp)}
                                disabled={actionLoadingId === comp.id || saveLoading}
                              >
                                <Eye className="size-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                title="Edit"
                                onClick={() => handleOpenEdit(comp)}
                                disabled={actionLoadingId === comp.id || saveLoading}
                              >
                                <Edit className="size-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                title="Delete"
                                onClick={() => handleDeleteComposition(comp)}
                                disabled={actionLoadingId === comp.id || saveLoading}
                              >
                                {actionLoadingId === comp.id ? (
                                  <Loader className="size-4 animate-spin text-red-600" />
                                ) : (
                                  <Trash2 className="size-4 text-red-600" />
                                )}
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>

        <Card
          id="composer-reports"
          ref={reportsSectionRef}
          className="lift-card scroll-mt-28 overflow-hidden border border-border/70 bg-card/95"
        >
          <CardHeader className="border-b border-border/60 bg-gradient-to-r from-primary/12 via-secondary/20 to-transparent">
            <CardTitle>Reporting</CardTitle>
            <CardDescription>
              Export branded listing and sales reports using the same field-picking pattern as the admin dashboard.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 p-4 xl:grid-cols-2">
            <div className="rounded-2xl border border-border/70 bg-background/60 p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold">Listings Report</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Export the current filtered listing view with pricing, visibility, and engagement details.
                  </p>
                </div>
                <PdfFieldExportMenu
                  disabled={listingReportRows.length === 0}
                  fields={[...COMPOSER_LISTINGS_REPORT_FIELDS]}
                  storageKey="composer.listingsReportPdfFields"
                  buttonLabel="Export Listings"
                  menuLabel="Choose listing report fields"
                  exportLabel="Download Listings PDF"
                  onExport={(selectedKeys) => exportComposerListingsReport(selectedKeys)}
                />
              </div>
              <div className="mt-4 rounded-xl border border-border/60 bg-muted/30 px-3 py-2 text-sm text-muted-foreground">
                {listingReportRows.length} listing
                {listingReportRows.length === 1 ? "" : "s"} available in this report.
              </div>
            </div>

            <div className="rounded-2xl border border-border/70 bg-background/60 p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold">Sales Report</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Export revenue visibility by listing so arrangements and compositions can be reviewed offline.
                  </p>
                </div>
                <PdfFieldExportMenu
                  disabled={salesReportRows.length === 0}
                  fields={[...COMPOSER_SALES_REPORT_FIELDS]}
                  storageKey="composer.salesReportPdfFields"
                  buttonLabel="Export Sales"
                  menuLabel="Choose sales report fields"
                  exportLabel="Download Sales PDF"
                  onExport={(selectedKeys) => exportComposerSalesReport(selectedKeys)}
                />
              </div>
              <div className="mt-4 rounded-xl border border-border/60 bg-muted/30 px-3 py-2 text-sm text-muted-foreground">
                {formatKesAmount(totalRevenue)} total revenue across {totalSales} sale
                {totalSales === 1 ? "" : "s"} in view.
              </div>
            </div>
          </CardContent>
        </Card>
      </DashboardShell>
  );
}

