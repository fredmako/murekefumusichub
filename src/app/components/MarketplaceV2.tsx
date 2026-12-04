/**
 * MarketplaceV2
 * ------------------------------------------------------------------
 * Choral marketplace. Content-first, light-first, with full dark mode.
 *
 * Data flow unchanged: compositionService / arrangementService /
 * fypService + the existing filters, sorting, saved list, preview
 * dialog and checkout hand-off.
 *
 * Design system used here:
 *   - Cards use a consistent 4:3 cover, 16px radius, 16px padding.
 *   - KES prices are always prominent and never white-on-white.
 *   - Every control has a real label and a visible focus ring.
 *   - Loading / empty / error states are distinct.
 */
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  Bell,
  ChevronRight,
  Clock,
  Compass,
  Eye,
  Filter,
  Grid2x2,
  Heart,
  Home,
  LayoutGrid,
  List,
  Loader2,
  Music2,
  Play,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  TrendingUp,
  User,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { Button } from "@/app/components/ui/button";
import { Badge } from "@/app/components/ui/badge";
import { Input } from "@/app/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/app/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/app/components/ui/sheet";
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
} from "@/app/components/ui/card";
import { MidiPreviewPlayer } from "@/app/components/MidiPreviewPlayer";
import {
  arrangementService,
  categoryService,
  compositionService,
  fypService,
} from "@/services/api";
import { ensureArray } from "@/lib/ensureArray";
import { formatKesAmount } from "@/lib/currency";
import { buildApiUrl } from "@/lib/apiBase";
import { parseAccompanimentList } from "@/lib/compositionMeta";
import { getOptimizedProfileImageUrl } from "@/services/profileImageService";

/* ------------------------------------------------------------------ */
/* Types                                                              */
/* ------------------------------------------------------------------ */

export interface MarketplaceItem {
  id: string;
  title: string;
  composerName: string;
  price: number;
  priceCurrency?: string | null;
  description?: string;
  difficulty?: string;
  duration?: string;
  language?: string;
  accompaniment: string[];
  voiceParts: string[];
  pdfUrl?: string;
  midiUrl?: string;
  thumbnailUrl?: string;
  createdAt?: string;
  categoryId?: number | null;
  categoryName?: string;
  isArrangement: boolean;
  stats: {
    views: number;
    purchases: number;
  };
}

interface CategoryOption {
  id: number;
  name: string;
  description?: string | null;
}

type SortMode =
  | "popular"
  | "newest"
  | "oldest"
  | "title"
  | "price-low"
  | "price-high";

type ViewMode = "grid" | "list";
type ViewSize = "compact" | "comfortable" | "large";
type ChipId = "all" | "arrangements" | "compositions";

interface MarketplaceV2Props {
  onAddToCart?: (composition: MarketplaceItem) => void;
}

/* ------------------------------------------------------------------ */
/* Constants & helpers                                                */
/* ------------------------------------------------------------------ */

const ALLOWED_CATEGORY_NAMES = new Set(["arrangements", "compositions"]);

const isAllowedCategory = (
  category: Partial<CategoryOption> | null | undefined,
) =>
  ALLOWED_CATEGORY_NAMES.has(
    String(category?.name || "").trim().toLowerCase(),
  );

/** Neutral, on-brand cover gradient used only when a work has no art. */
const FALLBACK_COVER = [
  "from-brand-50 via-white to-brand-soft",
  "from-premium-50 via-white to-premium-100",
];

const LANGUAGE_OPTIONS = [
  "English",
  "Latin",
  "German",
  "French",
  "Swahili",
  "Italian",
  "Spanish",
];

const TYPE_OPTIONS = [
  "A cappella",
  "Piano",
  "Organ",
  "String Quartet",
  "Orchestra",
  "Guitar",
  "Brass",
];

const SAVED_STORAGE_KEY = "murekefu_marketplace_saved";

const CHIPS: Array<{ id: ChipId; label: string }> = [
  { id: "all", label: "All" },
  { id: "arrangements", label: "Arrangements" },
  { id: "compositions", label: "Compositions" },
];

/* ------------------------------------------------------------------ */
/* Data mapping                                                       */
/* ------------------------------------------------------------------ */

export function mapComposition(comp: any): MarketplaceItem {
  const hasMidi = Boolean(comp?.midi_url);
  const id = comp?.id || comp?.composition_id || "";
  return {
    id: String(id),
    title: comp?.title || "Untitled",
    composerName:
      comp?.composer_name ||
      comp?.composers?.users?.display_name ||
      "Unknown Composer",
    price: Number(comp?.price || 0),
    priceCurrency: comp?.price_currency || "KES",
    description: comp?.description || "",
    difficulty: comp?.difficulty || "",
    duration: comp?.duration || "",
    language: comp?.language || "",
    accompaniment: parseAccompanimentList(comp?.accompaniment),
    voiceParts: Array.isArray(comp?.voice_parts) ? comp.voice_parts : [],
    pdfUrl: comp?.pdf_url || undefined,
    midiUrl: hasMidi ? buildApiUrl(`/compositions/${id}/midi`) : undefined,
    thumbnailUrl: comp?.thumbnail_url || comp?.thumbnailUrl || undefined,
    createdAt: comp?.created_at || "",
    categoryId:
      typeof comp?.category_id === "number" ? comp.category_id : null,
    categoryName:
      comp?.categories?.name || comp?.category_name || "compositions",
    isArrangement: false,
    stats: comp?.composition_stats?.[0] || { views: 0, purchases: 0 },
  };
}

export function mapArrangement(arr: any): MarketplaceItem {
  return {
    id: String(arr?.id || ""),
    title: arr?.title || "Untitled",
    composerName:
      arr?.arranger_name ||
      arr?.arrangers?.users?.display_name ||
      arr?.arranger ||
      "Arranger",
    price: Number(arr?.price || 0),
    priceCurrency: arr?.price_currency || "KES",
    description: arr?.description || "",
    difficulty: arr?.difficulty || "",
    duration: arr?.duration || "",
    language: arr?.language || "",
    accompaniment: parseAccompanimentList(arr?.accompaniment),
    voiceParts: Array.isArray(arr?.voice_parts) ? arr.voice_parts : [],
    pdfUrl: arr?.file_url || arr?.pdf_url || undefined,
    midiUrl: arr?.midi_url
      ? buildApiUrl(`/arrangements/${arr.id}/midi`)
      : undefined,
    thumbnailUrl: arr?.thumbnail_url || arr?.thumbnailUrl || undefined,
    createdAt: arr?.created_at || "",
    categoryId:
      typeof arr?.category_id === "number" ? arr.category_id : null,
    categoryName: arr?.categories?.name || arr?.category_name || "arrangements",
    isArrangement: true,
    stats: arr?.arrangement_stats?.[0] || {
      views: Number(arr?.views || 0),
      purchases: Number(arr?.purchases || 0),
    },
  };
}

function readSavedIds(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(SAVED_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

/* ------------------------------------------------------------------ */
/* Cover art                                                          */
/* ------------------------------------------------------------------ */

function CoverArt({
  item,
  index,
  className,
  iconClassName,
  priority = false,
}: {
  item: MarketplaceItem;
  index: number;
  className?: string;
  iconClassName?: string;
  priority?: boolean;
}) {
  if (item.thumbnailUrl) {
    return (
      <img
        src={item.thumbnailUrl}
        alt={`${item.title} cover art`}
        loading={priority ? "eager" : "lazy"}
        decoding="async"
        className={`h-full w-full object-cover ${className ?? ""}`}
      />
    );
  }
  return (
    <div
      className={`flex h-full w-full items-center justify-center bg-gradient-to-br ${FALLBACK_COVER[Math.abs(index) % FALLBACK_COVER.length]} ${className ?? ""}`}
    >
      <Music2
        className={`size-10 text-brand/70 ${iconClassName ?? ""}`}
        aria-hidden="true"
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Arrangement / composition card                                     */
/* ------------------------------------------------------------------ */

function ItemCard({
  item,
  index,
  saved,
  onToggleSaved,
  onPreview,
  onView,
  layout = "grid",
  onCheckout,
}: {
  item: MarketplaceItem;
  index: number;
  saved: boolean;
  onToggleSaved: (item: MarketplaceItem) => void;
  onPreview: (item: MarketplaceItem) => void;
  onView: (item: MarketplaceItem) => void;
  onCheckout: (item: MarketplaceItem) => void;
  layout?: ViewMode;
}) {
  const priceLabel = formatKesAmount(item.price);

  if (layout === "list") {
    return (
      <Card className="group flex flex-col gap-3 p-3 transition-colors hover:border-brand/40 hover:shadow-[0_18px_34px_-28px_rgba(20,43,59,0.35)] sm:flex-row sm:items-center">
        <button
          type="button"
          onClick={() => onView(item)}
          className="relative h-20 w-24 shrink-0 overflow-hidden rounded-lg border border-border bg-muted sm:h-24 sm:w-28"
          aria-label={`View ${item.title}`}
        >
          <CoverArt item={item} index={index} iconClassName="size-6" />
        </button>

        <div className="min-w-0 flex-1">
          <button
            type="button"
            onClick={() => onView(item)}
            className="block max-w-full text-left"
          >
            <h3 className="truncate text-base font-semibold text-foreground">
              {item.title}
            </h3>
            <p className="mt-0.5 truncate text-sm text-muted-foreground">
              {item.composerName}
            </p>
          </button>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <span className="font-semibold text-brand">{priceLabel}</span>
            {item.stats?.views > 0 ? (
              <span className="inline-flex items-center gap-1">
                <Eye className="size-3.5" aria-hidden="true" />
                {item.stats.views.toLocaleString()}
              </span>
            ) : null}
            {item.language ? <span>{item.language}</span> : null}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="h-10 w-10 rounded-full"
            onClick={() => onToggleSaved(item)}
            aria-label={
              saved
                ? `Remove ${item.title} from saved`
                : `Save ${item.title}`
              }
            aria-pressed={saved}
          >
            <Heart
              className={`size-4 ${saved ? "fill-premium text-premium" : ""}`}
            />
          </Button>
          <Button
            type="button"
            size="icon"
            variant="outline"
            className="h-10 w-10 rounded-full"
            onClick={() => onPreview(item)}
            aria-label={`Preview ${item.title}`}
          >
            <Play className="size-4" />
          </Button>
          <Button
            type="button"
            size="sm"
            className="h-10 rounded-full px-4"
            onClick={() => onCheckout(item)}
          >
            Buy
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <Card className="group flex flex-col overflow-hidden transition-colors hover:border-brand/40 hover:shadow-[0_22px_40px_-30px_rgba(20,43,59,0.4)]">
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-muted">
        <button
          type="button"
          onClick={() => onView(item)}
          className="block h-full w-full"
          aria-label={`View ${item.title}`}
        >
          <CoverArt item={item} index={index} />
        </button>

        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />

        <button
          type="button"
          onClick={() => onToggleSaved(item)}
          className="absolute right-2 top-2 flex size-10 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur transition hover:bg-black/70 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
          aria-label={
            saved
              ? `Remove ${item.title} from saved`
              : `Save ${item.title}`
            }
          aria-pressed={saved}
        >
          <Heart
            className={`size-4 ${saved ? "fill-premium text-premium" : ""}`}
          />
        </button>

        <span className="pointer-events-none absolute bottom-2 left-2 inline-flex items-center gap-1.5 rounded-full bg-black/55 px-2.5 py-1 text-xs font-medium text-white backdrop-blur">
          <Play className="size-3 fill-white" aria-hidden="true" />
          Preview
        </span>
      </div>

      <CardContent className="flex flex-1 flex-col gap-2 p-3.5">
        <div className="min-w-0">
          <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-foreground">
            <button
              type="button"
              onClick={() => onView(item)}
              className="text-left hover:text-brand focus-visible:underline"
            >
              {item.title}
            </button>
          </h3>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">
            {item.composerName}
          </p>
        </div>

        <div className="mt-auto flex items-end justify-between gap-2 pt-1">
          <span className="text-base font-bold tracking-tight text-brand">
            {priceLabel}
          </span>
          {item.stats?.views > 0 ? (
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              <Eye className="size-3.5" aria-hidden="true" />
              {item.stats.views.toLocaleString()}
            </span>
          ) : null}
        </div>

        <div className="mt-1 flex items-center gap-2">
          <Button
            type="button"
            size="sm"
            className="h-9 flex-1 rounded-full bg-brand text-primary-foreground hover:bg-brand-strong"
            onClick={() => onPreview(item)}
          >
            <Play className="size-3.5 fill-white" aria-hidden="true" />
            Preview
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-9 flex-1 rounded-full"
            onClick={() => onCheckout(item)}
          >
            Buy
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Featured arrangement card                                          */
/* ------------------------------------------------------------------ */

function FeaturedCard({
  item,
  saved,
  onToggleSaved,
  onPreview,
  onCheckout,
}: {
  item: MarketplaceItem;
  saved: boolean;
  onToggleSaved: (item: MarketplaceItem) => void;
  onPreview: (item: MarketplaceItem) => void;
  onCheckout: (item: MarketplaceItem) => void;
}) {
  return (
    <Card className="relative overflow-hidden sm:grid sm:grid-cols-2 sm:items-center">
      <div className="relative aspect-[16/10] overflow-hidden sm:aspect-auto sm:min-h-[240px] sm:h-full">
        <CoverArt item={item} index={0} iconClassName="size-14" priority />
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent sm:bg-gradient-to-r" />
        <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-white/90 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-brand-strong backdrop-blur">
          <Sparkles className="size-3.5" aria-hidden="true" />
          Featured
        </span>
      </div>

      <CardContent className="flex flex-col gap-3 p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-xl font-semibold leading-tight text-foreground sm:text-2xl">
              {item.title}
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">
              {item.isArrangement ? "Choral Arrangement" : "Choral Composition"}
              {item.composerName
                ? ` • ${item.composerName}`
                : ""}
            </p>
          </div>
          <Badge
            variant="premium"
            className="shrink-0"
          >
            <Sparkles className="size-3" aria-hidden="true" />
            Featured
          </Badge>
        </div>

        {item.description ? (
          <p className="line-clamp-3 text-sm leading-relaxed text-muted-foreground">
            {item.description}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          <span className="text-xl font-bold tracking-tight text-brand">
            {formatKesAmount(item.price)}
          </span>
          {item.stats?.views > 0 ? (
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              <Eye className="size-3.5" aria-hidden="true" />
              {item.stats.views.toLocaleString()} views
            </span>
          ) : null}
          {item.language ? (
            <span className="text-xs text-muted-foreground">
              {item.language}
            </span>
          ) : null}
        </div>

        <div className="mt-1 flex flex-wrap items-center gap-2">
          <Button
            type="button"
            className="rounded-full bg-brand text-primary-foreground hover:bg-brand-strong"
            onClick={() => onPreview(item)}
          >
            <Play className="size-4 fill-white" aria-hidden="true" />
            Preview
          </Button>
          <Button
            type="button"
            variant="outline"
            className="rounded-full"
            onClick={() => onCheckout(item)}
          >
            Buy Now
            <ChevronRight className="size-4" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="rounded-full"
            onClick={() => onToggleSaved(item)}
            aria-label={
              saved
                ? "Remove featured item from saved"
                : "Save featured item"
            }
            aria-pressed={saved}
          >
            <Heart
              className={`size-5 ${saved ? "fill-premium text-premium" : ""}`}
            />
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Section shell                                                      */
/* ------------------------------------------------------------------ */

function Section({
  title,
  icon,
  count,
  children,
}: {
  title: string;
  icon: ReactNode;
  count?: number;
  children: ReactNode;
}) {
  return (
    <section className="space-y-3" aria-label={title}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <span className="text-brand">{icon}</span>
          <h2 className="text-lg font-semibold tracking-tight text-foreground sm:text-xl">
            {title}
          </h2>
          {typeof count === "number" ? (
            <Badge variant="secondary" className="ml-1">
              {count}
            </Badge>
          ) : null}
        </div>
      </div>
      {children}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Main component                                                     */
/* ------------------------------------------------------------------ */

export function MarketplaceV2({ onAddToCart }: MarketplaceV2Props) {
  const navigate = useNavigate();
  const location = useLocation();
  const { appUser } = useAuth();
  const { mode, setMode } = useTheme();

  const forcedCategoryName = useMemo(() => {
    if (location.pathname === "/marketplace/arrangements") return "arrangements";
    if (location.pathname === "/marketplace/compositions") return "compositions";
    return null;
  }, [location.pathname]);

  const [compositions, setCompositions] = useState<MarketplaceItem[]>([]);
  const [arrangements, setArrangements] = useState<MarketplaceItem[]>([]);
  const [recommended, setRecommended] = useState<MarketplaceItem[]>([]);
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [recommendationsLoading, setRecommendationsLoading] = useState(false);

  const [searchTerm, setSearchTerm] = useState("");
  const [activeChip, setActiveChip] = useState<ChipId>("all");
  const [languageFilter, setLanguageFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [sortMode, setSortMode] = useState<SortMode>("popular");
  const [viewMode, setViewMode] = useState<ViewMode>("grid");
  const [viewSize, setViewSize] = useState<ViewSize>("comfortable");
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);

  const [savedIds, setSavedIds] = useState<string[]>(() => readSavedIds());
  const [detailItem, setDetailItem] = useState<MarketplaceItem | null>(null);
  const [detailFocus, setDetailFocus] = useState<"preview" | "detail">("detail");

  const itemLabelPlural = forcedCategoryName ?? "choral works";

  /* -------------------- data fetching -------------------- */

  useEffect(() => {
    let cancelled = false;

    const fetchMarketplaceData = async () => {
      try {
        setLoading(true);
        setError(null);

        // Each service call is independently tracked. A failing call must not be
        // silently treated as an empty catalog (that would show "no items" for a
        // server outage). A call that returns rows is trustworthy; a call that
        // fails is recorded so the empty/error states stay honest.
        const [compositionsResult, categoriesResult, arrangementsResult] =
          await Promise.allSettled([
            compositionService.getAll(),
            categoryService.getAll(),
            arrangementService.getAll(),
          ]);

        if (cancelled) return;

        const compositionRows: MarketplaceItem[] = [];
        const arrangementRows: MarketplaceItem[] = [];
        const failed: string[] = [];

        const pushCompositions = (value: unknown) =>
          ensureArray<any>(value, ["compositions"]).forEach((row) =>
            compositionRows.push(mapComposition(row)),
          );
        const pushArrangements = (value: unknown) =>
          ensureArray<any>(value, ["arrangements"]).forEach((row) =>
            arrangementRows.push(mapArrangement(row)),
          );

        if (compositionsResult.status === "fulfilled") {
          pushCompositions(compositionsResult.value);
        } else {
          failed.push("compositions");
        }
        if (arrangementsResult.status === "fulfilled") {
          pushArrangements(arrangementsResult.value);
        } else {
          failed.push("arrangements");
        }
        if (categoriesResult.status === "fulfilled") {
          // Categories only drive the filter chips; a missing category list
          // degrades to the chip set rather than an empty marketplace.
        } else {
          failed.push("categories");
        }

        if (failed.includes("compositions") && failed.includes("arrangements")) {
          setCompositions([]);
          setArrangements([]);
          setCategories(
            categoriesResult.status === "fulfilled"
              ? ensureArray<CategoryOption>(categoriesResult.value).filter(
                  isAllowedCategory,
                )
              : [],
          );
          setError(
            "We couldn't reach the catalogue. Check your connection and try again.",
          );
          toast.error("Failed to load marketplace");
          return;
        }

        setCompositions(compositionRows);
        setArrangements(arrangementRows);


      } catch (err: any) {
        if (cancelled) return;
        console.error("[MarketplaceV2] marketplace fetch failed:", err);
        setError("We couldn't load the marketplace right now.");
        toast.error("Failed to load marketplace");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void fetchMarketplaceData();
    return () => {
      cancelled = true;
    };
  }, [forcedCategoryName]);

  useEffect(() => {
    if (!appUser?.id) {
      setRecommended([]);
      return;
    }
    let cancelled = false;

    const fetchRecommendations = async () => {
      try {
        setRecommendationsLoading(true);
        const payload = (await fypService.getRecommendations(
          appUser.id,
          6,
        )) as any;
        if (cancelled) return;
        const rows = ensureArray<any>(payload, ["recommendations"]).map(
          mapComposition,
        );
        setRecommended(rows);
      } catch (err) {
        if (cancelled) return;
        console.warn("[MarketplaceV2] recommendations unavailable:", err);
        setRecommended([]);
      } finally {
        if (!cancelled) setRecommendationsLoading(false);
      }
    };

    void fetchRecommendations();
    return () => {
      cancelled = true;
    };
  }, [appUser?.id]);

  /* -------------------- saved (favorites) -------------------- */

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(
        SAVED_STORAGE_KEY,
        JSON.stringify(savedIds),
      );
    } catch {
      /* ignore quota / privacy errors */
    }
  }, [savedIds]);

  const toggleSaved = (item: MarketplaceItem) => {
    setSavedIds((prev) =>
      prev.includes(item.id)
        ? prev.filter((id) => id !== item.id)
        : [...prev, item.id],
    );
  };

  /* -------------------- derived pools -------------------- */

  const categoryRestricted = useMemo(() => {
    const source = forcedCategoryName === "arrangements" ? arrangements : compositions;
    if (!forcedCategoryName) {
      // /marketplace shows everything available.
      return [...arrangements, ...compositions];
    }
    return source.filter((item) => {
      const normalized = String(item.categoryName || "").trim().toLowerCase();
      return normalized === forcedCategoryName;
    });
  }, [arrangements, compositions, forcedCategoryName]);

  const filteredItems = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return categoryRestricted.filter((item) => {
      const matchesSearch =
        !term ||
        item.title.toLowerCase().includes(term) ||
        item.composerName.toLowerCase().includes(term) ||
        (item.description || "").toLowerCase().includes(term) ||
        (item.categoryName || "").toLowerCase().includes(term);

      const matchesLanguage =
        languageFilter === "all" || item.language === languageFilter;

      const matchesType =
        typeFilter === "all" || item.accompaniment.includes(typeFilter);

      const matchesCategory =
        categoryFilter === "all" ||
        String(item.categoryId || "") === categoryFilter;

      return matchesSearch && matchesLanguage && matchesType && matchesCategory;
    });
  }, [
    categoryRestricted,
    searchTerm,
    languageFilter,
    typeFilter,
    categoryFilter,
  ]);

  const sortedItems = useMemo(() => {
    const rows = [...filteredItems];
    switch (sortMode) {
      case "newest":
        return rows.sort(
          (a, b) =>
            new Date(b.createdAt || 0).getTime() -
            new Date(a.createdAt || 0).getTime(),
        );
      case "oldest":
        return rows.sort(
          (a, b) =>
            new Date(a.createdAt || 0).getTime() -
            new Date(b.createdAt || 0).getTime(),
        );
      case "title":
        return rows.sort((a, b) => a.title.localeCompare(b.title));
      case "price-low":
        return rows.sort((a, b) => a.price - b.price);
      case "price-high":
        return rows.sort((a, b) => b.price - a.price);
      case "popular":
      default:
        return rows.sort(
          (a, b) =>
            (b.stats?.purchases ?? 0) - (a.stats?.purchases ?? 0) ||
            (b.stats?.views ?? 0) - (a.stats?.views ?? 0),
        );
    }
  }, [filteredItems, sortMode]);

  const hasActiveFilters =
    Boolean(searchTerm.trim()) ||
    languageFilter !== "all" ||
    typeFilter !== "all" ||
    categoryFilter !== "all";

  // Product type chips (Arrangements / Compositions) filter the pool.
  const chipItems = useMemo(() => {
    if (activeChip === "all") return sortedItems;
    if (activeChip === "arrangements") return sortedItems.filter((item) => item.isArrangement);
    if (activeChip === "compositions") return sortedItems.filter((item) => !item.isArrangement);
    return sortedItems;
  }, [sortedItems, activeChip]);

  const showCuratedSections = !hasActiveFilters && activeChip === "all";

  /* -------------------- curated sections -------------------- */

  const featuredItem = useMemo(() => {
    if (chipItems.length === 0) return null;
    if (recommended.length > 0 && !hasActiveFilters) {
      const match = chipItems.find((item) =>
        recommended.some((rec) => rec.id === item.id),
      );
      if (match) return match;
    }
    return [...chipItems].sort(
      (a, b) =>
        (b.stats?.purchases ?? 0) - (a.stats?.purchases ?? 0) ||
        (b.stats?.views ?? 0) - (a.stats?.views ?? 0),
    )[0];
  }, [chipItems, recommended, hasActiveFilters]);

  const popularItems = useMemo(() => {
    const pool = chipItems.filter((item) => item.id !== featuredItem?.id);
    return [...pool]
      .sort(
        (a, b) =>
          (b.stats?.views ?? 0) - (a.stats?.views ?? 0) ||
          (b.stats?.purchases ?? 0) - (a.stats?.purchases ?? 0),
      )
      .slice(0, 8);
  }, [chipItems, featuredItem?.id]);

  const recentItems = useMemo(() => {
    const used = new Set([
      featuredItem?.id,
      ...popularItems.map((item) => item.id),
    ]);
    return chipItems
      .filter((item) => !used.has(item.id))
      .sort(
        (a, b) =>
          new Date(b.createdAt || 0).getTime() -
          new Date(a.createdAt || 0).getTime(),
      )
      .slice(0, 8);
  }, [chipItems, featuredItem?.id, popularItems]);

  const remainingItems = useMemo(() => {
    const used = new Set([
      featuredItem?.id,
      ...popularItems.map((item) => item.id),
      ...recentItems.map((item) => item.id),
    ]);
    return chipItems.filter((item) => !used.has(item.id));
  }, [chipItems, featuredItem?.id, popularItems, recentItems]);

  /* -------------------- chip handling -------------------- */

  const handleChipSelect = (chip: ChipId) => {
    setActiveChip(chip);
    setSortMode("popular");
  };

  /* -------------------- actions -------------------- */

  const handlePreview = (item: MarketplaceItem) => {
    setDetailFocus("preview");
    setDetailItem(item);
  };

  const handleView = (item: MarketplaceItem) => {
    setDetailFocus("detail");
    setDetailItem(item);
  };

  const handlePurchase = (item: MarketplaceItem) => {
    flushSync(() => {
      setDetailItem(null);
      if (onAddToCart) onAddToCart(item);
    });
    navigate("/checkout");
  };

  const clearAllFilters = () => {
    setSearchTerm("");
    setLanguageFilter("all");
    setTypeFilter("all");
    setCategoryFilter("all");
    setActiveChip("all");
  };

  const activeFilterCount =
    (languageFilter !== "all" ? 1 : 0) +
    (typeFilter !== "all" ? 1 : 0) +
    (categoryFilter !== "all" ? 1 : 0);

  const gridClass = useMemo(() => {
    if (viewMode === "list") return "grid grid-cols-1 gap-3";
    if (viewSize === "compact")
      return "grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4";
    if (viewSize === "large")
      return "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3";
    return "grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4";
  }, [viewMode, viewSize]);

  const renderGrid = (items: MarketplaceItem[], startIndex = 0) => (
    <div className={gridClass}>
      {items.map((item, i) => (
        <ItemCard
          key={item.id}
          item={item}
          index={startIndex + i}
          saved={savedIds.includes(item.id)}
          onToggleSaved={toggleSaved}
          onPreview={handlePreview}
          onView={handleView}
          onCheckout={handlePurchase}
          layout={viewMode}
        />
      ))}
    </div>
  );

  const avatarUrl = getOptimizedProfileImageUrl(appUser?.avatar_url ?? null, {
    width: 80,
    height: 80,
  });

  const totalAvailable = categoryRestricted.length;
  const isDark = mode === "dark";

  /* -------------------- render -------------------- */

  return (
    <main className="min-h-screen bg-background text-foreground">
      {/* Thin brand bar */}
      <div className="bg-brand text-primary-foreground">
        <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-3 px-4 py-1.5 text-xs font-medium sm:px-6">
          <p className="truncate">
            Choral arrangements &amp; compositions · Preview before you buy
          </p>
          <button
            type="button"
            onClick={() => setMode(isDark ? "light" : "dark")}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 font-semibold text-white/95 transition hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
            aria-label={
              isDark ? "Switch to light theme" : "Switch to dark theme"
            }
          >
            {isDark ? (
              <>
                <span aria-hidden="true">☀</span> Light
              </>
            ) : (
              <>
                <span aria-hidden="true">☾</span> Dark
              </>
            )}
          </button>
        </div>
      </div>

      <div className="mx-auto w-full max-w-7xl px-3 pb-28 pt-4 sm:px-6 lg:pb-10">
        {/* ---------------- HEADER ---------------- */}
        <header className="rounded-2xl border border-border bg-card/95 p-3 shadow-[0_12px_28px_-28px_rgba(20,43,59,0.35)] backdrop-blur sm:p-4">
          <div className="flex items-center justify-between gap-3">
            <Link
              to="/marketplace"
              className="flex min-w-0 items-center gap-2"
              aria-label="Music Hub home"
            >
              <span
                className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand text-primary-foreground"
                aria-hidden="true"
              >
                <Music2 className="size-5" />
              </span>
              <span className="truncate text-base font-bold tracking-tight text-foreground sm:text-lg">
                Music Hub
              </span>
            </Link>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  appUser
                    ? navigate("/messenger")
                    : toast.info("Sign in to view notifications.")
                }
                className="relative inline-flex size-10 items-center justify-center rounded-full border border-border bg-background text-muted-foreground transition hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                aria-label="Messages"
              >
                <Bell className="size-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() =>
                  appUser
                    ? navigate("/manage-account")
                    : navigate("/login")
                }
                className="flex size-10 items-center justify-center overflow-hidden rounded-full border border-border bg-background text-muted-foreground transition hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                aria-label="Profile"
              >
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt="Profile"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <User className="size-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {/* Search bar */}
          <div className="relative mt-3">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Search arrangements, songs, or arrangers..."
              className="h-11 rounded-full border-border bg-background pr-10 pl-10 text-sm"
              aria-label="Search arrangements, songs, or arrangers"
            />
            {searchTerm ? (
              <button
                type="button"
                onClick={() => setSearchTerm("")}
                className="absolute right-2 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground transition hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                aria-label="Clear search"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </header>

        {/* ---------------- CATEGORY CHIPS ---------------- */}
        <div className="mt-3 flex items-center gap-2">
          <div
            className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            data-h-scroll
          >
            {CHIPS.map((chip) => {
              const active = activeChip === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => handleChipSelect(chip.id)}
                  aria-pressed={active}
                  className={`shrink-0 rounded-full border px-3.5 py-2 text-xs font-semibold transition focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none ${
                    active
                      ? "border-brand bg-brand text-primary-foreground"
                      : "border-border bg-card text-muted-foreground hover:bg-accent hover:text-foreground"
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>

          {/* Filter & Sort */}
          <button
            type="button"
            onClick={() => setFilterSheetOpen(true)}
            className="inline-flex shrink-0 items-center gap-2 rounded-full border border-border bg-card px-3.5 py-2 text-xs font-semibold text-foreground transition hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            aria-label={`Filter and sort, ${activeFilterCount} active filters`}
          >
            <SlidersHorizontal className="size-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Filter &amp; Sort</span>
            {activeFilterCount > 0 ? (
              <span className="flex size-4 items-center justify-center rounded-full bg-premium text-[10px] font-bold text-premium-foreground">
                {activeFilterCount}
              </span>
            ) : null}
          </button>
        </div>

        {/* ---------------- CONTENT ---------------- */}
        <div className="mt-4 space-y-8">
          {loading ? (
            <div className="space-y-3" role="status" aria-live="polite">
              <p className="sr-only">Loading works</p>
              <div className={gridClass}>
                {Array.from({ length: 8 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-72 animate-pulse rounded-2xl border border-border bg-muted/60"
                  />
                ))}
              </div>
            </div>
          ) : error ? (
            <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-6 text-center">
              <p className="text-sm font-medium text-destructive">{error}</p>
              <Button
                type="button"
                variant="outline"
                className="mt-3 rounded-full"
                onClick={() => setError(null)}
              >
                Retry
              </Button>
            </div>
          ) : totalAvailable === 0 ? (
            <div className="rounded-2xl border border-border bg-card p-10 text-center">
              <Music2
                className="mx-auto size-10 text-muted-foreground/60"
                aria-hidden="true"
              />
              <p className="mt-3 text-sm text-muted-foreground">
                No {itemLabelPlural} available yet. Check back soon.
              </p>
            </div>
          ) : sortedItems.length === 0 ? (
            <div className="rounded-2xl border border-border bg-card p-10 text-center">
              <Search
                className="mx-auto size-9 text-muted-foreground/60"
                aria-hidden="true"
              />
              <p className="mt-3 text-sm text-muted-foreground">
                No {itemLabelPlural} found matching your criteria.
              </p>
              <Button
                type="button"
                variant="link"
                className="mt-1"
                onClick={clearAllFilters}
              >
                Clear all filters
              </Button>
            </div>
          ) : showCuratedSections ? (
            <>
              {/* Featured */}
              {featuredItem ? (
                <FeaturedCard
                  item={featuredItem}
                  saved={savedIds.includes(featuredItem.id)}
                  onToggleSaved={toggleSaved}
                  onPreview={handlePreview}
                  onCheckout={handlePurchase}
                />
              ) : null}

              {/* Popular */}
              {popularItems.length > 0 ? (
                <Section
                  title="Trending now"
                  icon={<TrendingUp className="size-5" aria-hidden="true" />}
                  count={popularItems.length}
                >
                  {renderGrid(popularItems, 1)}
                </Section>
              ) : null}

              {/* Recently added */}
              {recentItems.length > 0 ? (
                <Section
                  title="Recently added"
                  icon={<Clock className="size-5" aria-hidden="true" />}
                  count={recentItems.length}
                >
                  {renderGrid(recentItems, 5)}
                </Section>
              ) : null}

              {/* More / All */}
              {remainingItems.length > 0 ? (
                <Section
                  title={`All ${itemLabelPlural}`}
                  icon={<LayoutGrid className="size-5" aria-hidden="true" />}
                  count={remainingItems.length}
                >
                  {renderGrid(remainingItems, 9)}
                </Section>
              ) : null}
            </>
          ) : (
            <>
              <Section
                title="Search results"
                icon={<Filter className="size-5 text-brand" aria-hidden="true" />}
                count={chipItems.length}
              >
                {chipItems.length > 0 ? (
                  renderGrid(chipItems)
                ) : (
                  <div className="rounded-2xl border border-border bg-card p-10 text-center">
                    <Search
                      className="mx-auto size-9 text-muted-foreground/60"
                      aria-hidden="true"
                    />
                    <p className="mt-3 text-sm text-muted-foreground">
                      No {itemLabelPlural} match your criteria.
                    </p>
                    <Button
                      type="button"
                      variant="link"
                      className="mt-1"
                      onClick={clearAllFilters}
                    >
                      Clear all filters
                    </Button>
                  </div>
                )}
              </Section>
            </>
          )}

          {/* Recommendation hint */}
          {!loading && appUser && recommendationsLoading ? (
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              Personalising your marketplace…
            </p>
          ) : null}
        </div>
      </div>

      {/* ---------------- FILTER & SORT SHEET ---------------- */}
      <Sheet open={filterSheetOpen} onOpenChange={setFilterSheetOpen}>
        <SheetContent
          side="bottom"
          className="max-h-[85vh] overflow-y-auto rounded-t-2xl border-border bg-card pb-8"
        >
          <SheetHeader>
            <SheetTitle className="flex items-center gap-2 text-foreground">
              <SlidersHorizontal className="size-4" aria-hidden="true" />
              Filter &amp; Sort
            </SheetTitle>
          </SheetHeader>

          <div className="space-y-5 px-4">
            {/* Category (only when not on a forced category route) */}
            {!forcedCategoryName && categories.length > 0 ? (
              <div className="space-y-1.5">
                <label
                  htmlFor="filter-category"
                  className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
                >
                  Category
                </label>
                <Select
                  value={categoryFilter}
                  onValueChange={setCategoryFilter}
                >
                  <SelectTrigger id="filter-category" className="bg-background">
                    <SelectValue placeholder="All Categories" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Categories</SelectItem>
                    {categories.map((category) => (
                      <SelectItem key={category.id} value={String(category.id)}>
                        {category.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}

            {/* Language */}
            <div className="space-y-1.5">
              <label
                htmlFor="filter-language"
                className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
              >
                Language
              </label>
              <Select
                value={languageFilter}
                onValueChange={setLanguageFilter}
              >
                <SelectTrigger id="filter-language" className="bg-background">
                  <SelectValue placeholder="All Languages" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Languages</SelectItem>
                  {LANGUAGE_OPTIONS.map((language) => (
                    <SelectItem key={language} value={language}>
                      {language}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Type */}
            <div className="space-y-1.5">
              <label
                htmlFor="filter-type"
                className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
              >
                Type
              </label>
              <Select
                value={typeFilter}
                onValueChange={setTypeFilter}
              >
                <SelectTrigger id="filter-type" className="bg-background">
                  <SelectValue placeholder="All Types" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Types</SelectItem>
                  {TYPE_OPTIONS.map((type) => (
                    <SelectItem key={type} value={type}>
                      {type}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Sort */}
            <div className="space-y-1.5">
              <label
                htmlFor="filter-sort"
                className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
              >
                Sort by
              </label>
              <Select
                value={sortMode}
                onValueChange={(value) => setSortMode(value as SortMode)}
              >
                <SelectTrigger id="filter-sort" className="bg-background">
                  <SelectValue placeholder="Sort results" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="popular">Most Popular</SelectItem>
                  <SelectItem value="newest">Newest First</SelectItem>
                  <SelectItem value="oldest">Oldest First</SelectItem>
                  <SelectItem value="title">Title A-Z</SelectItem>
                  <SelectItem value="price-low">Price: Low to High</SelectItem>
                  <SelectItem value="price-high">Price: High to Low</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* View */}
            <div className="space-y-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                View
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 rounded-full border border-border bg-background p-1">
                  <Button
                    type="button"
                    size="icon"
                    variant={viewMode === "list" ? "secondary" : "ghost"}
                    className="h-9 w-9 rounded-full"
                    onClick={() => setViewMode("list")}
                    aria-label="List view"
                    aria-pressed={viewMode === "list"}
                  >
                    <List className="size-4" aria-hidden="true" />
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant={viewMode === "grid" ? "secondary" : "ghost"}
                    className="h-9 w-9 rounded-full"
                    onClick={() => setViewMode("grid")}
                    aria-label="Grid view"
                    aria-pressed={viewMode === "grid"}
                  >
                    <LayoutGrid className="size-4" aria-hidden="true" />
                  </Button>
                </div>

                {viewMode === "grid" ? (
                  <div className="flex items-center gap-1 rounded-full border border-border bg-background p-1">
                    <Button
                      type="button"
                      size="icon"
                      variant={viewSize === "compact" ? "secondary" : "ghost"}
                      className="h-9 w-9 rounded-full"
                      onClick={() => setViewSize("compact")}
                      aria-label="Compact grid"
                      aria-pressed={viewSize === "compact"}
                    >
                      <Grid2x2 className="size-4" aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant={viewSize === "comfortable" ? "secondary" : "ghost"}
                      className="h-9 w-9 rounded-full"
                      onClick={() => setViewSize("comfortable")}
                      aria-label="Comfortable grid"
                      aria-pressed={viewSize === "comfortable"}
                    >
                      <LayoutGrid className="size-4" aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant={viewSize === "large" ? "secondary" : "ghost"}
                      className="h-9 w-9 rounded-full"
                      onClick={() => setViewSize("large")}
                      aria-label="Large grid"
                      aria-pressed={viewSize === "large"}
                    >
                      <Grid2x2 className="size-4 rotate-45" aria-hidden="true" />
                    </Button>
                  </div>
                ) : null}
              </div>
            </div>

            <div className="flex items-center gap-3 pt-1">
              <Button
                type="button"
                variant="outline"
                className="h-11 flex-1 rounded-full"
                onClick={clearAllFilters}
              >
                Reset
              </Button>
              <Button
                type="button"
                className="h-11 flex-1 rounded-full"
                onClick={() => setFilterSheetOpen(false)}
              >
                Show {sortedItems.length} result
                {sortedItems.length === 1 ? "" : "s"}
              </Button>
            </div>
          </div>
        </SheetContent>
      </Sheet>

      {/* ---------------- DETAIL / PREVIEW DIALOG ---------------- */}
      <Dialog
        open={Boolean(detailItem)}
        onOpenChange={(open) => {
          if (!open) setDetailItem(null);
        }}
      >
        <DialogContent className="max-h-[88vh] w-[min(94vw,52rem)] max-w-[min(94vw,52rem)] overflow-y-auto rounded-2xl border-border bg-card text-foreground">
          {detailItem ? (
            <>
              <DialogHeader className="space-y-1 text-left">
                <DialogTitle className="text-xl font-semibold">
                  {detailItem.title}
                </DialogTitle>
                <p className="text-sm text-muted-foreground">
                  {detailItem.composerName}
                </p>
              </DialogHeader>

              <div className="grid gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
                <div className="space-y-4">
                  <div className="relative aspect-[16/9] overflow-hidden rounded-xl border border-border bg-muted">
                    <CoverArt
                      item={detailItem}
                      index={0}
                      iconClassName="size-14"
                    />
                  </div>

                  {detailItem.midiUrl ? (
                    <div className="rounded-xl border border-border bg-muted/40 p-4">
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Preview
                      </p>
                      <MidiPreviewPlayer
                        midiUrl={detailItem.midiUrl}
                        previewRatio={0.33}
                        className="mt-3"
                      />
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      {detailFocus === "preview"
                        ? "Audio preview isn't available for this item yet."
                        : "MIDI preview not available for this item."}
                    </p>
                  )}
                </div>

                <div className="space-y-4">
                  <div className="rounded-xl border border-border bg-muted/40 p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Details
                    </p>
                    <dl className="mt-3 grid gap-2 text-sm">
                      <div className="flex items-center justify-between gap-3">
                        <dt className="text-muted-foreground">Price</dt>
                        <dd className="font-semibold text-brand">
                          {formatKesAmount(detailItem.price)}
                        </dd>
                      </div>
                      {detailItem.language ? (
                        <div className="flex items-center justify-between gap-3">
                          <dt className="text-muted-foreground">Language</dt>
                          <dd>{detailItem.language}</dd>
                        </div>
                      ) : null}
                      {detailItem.duration ? (
                        <div className="flex items-center justify-between gap-3">
                          <dt className="text-muted-foreground">Duration</dt>
                          <dd>{detailItem.duration}</dd>
                        </div>
                      ) : null}
                      {detailItem.difficulty ? (
                        <div className="flex items-center justify-between gap-3">
                          <dt className="text-muted-foreground">
                            Difficulty
                          </dt>
                          <dd>{detailItem.difficulty}</dd>
                        </div>
                      ) : null}
                      {detailItem.voiceParts?.length ? (
                        <div className="flex items-start justify-between gap-3">
                          <dt className="text-muted-foreground">
                            Voice Parts
                          </dt>
                          <dd className="text-right">
                            {detailItem.voiceParts.join(", ")}
                          </dd>
                        </div>
                      ) : null}
                      <div className="flex items-center justify-between gap-3">
                        <dt className="text-muted-foreground">Views</dt>
                        <dd>
                          {(detailItem.stats?.views ?? 0).toLocaleString()}
                        </dd>
                      </div>
                    </dl>
                  </div>

                  {detailItem.description ? (
                    <div className="rounded-xl border border-border bg-muted/40 p-4">
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Description
                      </p>
                      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                        {detailItem.description}
                      </p>
                    </div>
                  ) : null}

                  <Badge variant="secondary" className="self-start">
                    {detailItem.isArrangement
                      ? "Choral Arrangement"
                      : "Choral Composition"}
                  </Badge>
                </div>
              </div>

              <DialogFooter className="gap-2 sm:justify-between">
                <Button
                  type="button"
                  variant="outline"
                  className="h-11 rounded-full"
                  onClick={() => setDetailItem(null)}
                >
                  Close
                </Button>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-11 w-11 rounded-full"
                    onClick={() => toggleSaved(detailItem)}
                    aria-label={
                      savedIds.includes(detailItem.id)
                        ? "Remove from saved"
                        : "Save"
                    }
                    aria-pressed={savedIds.includes(detailItem.id)}
                  >
                    <Heart
                      className={`size-5 ${
                        savedIds.includes(detailItem.id)
                          ? "fill-premium text-premium"
                          : ""
                      }`}
                    />
                  </Button>
                  <Button
                    type="button"
                    className="h-11 gap-2 rounded-full"
                    onClick={() => handlePurchase(detailItem)}
                  >
                    <ShoppingBag className="size-4" aria-hidden="true" />
                    Purchase &amp; Checkout
                  </Button>
                </div>
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* ---------------- MOBILE BOTTOM NAV ---------------- */}
      <nav
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 backdrop-blur lg:hidden"
        aria-label="Primary"
      >
        <div className="mx-auto grid max-w-md grid-cols-4">
          {[
            { label: "Home", icon: Home, path: "/marketplace" },
            { label: "Arrangements", icon: Compass, path: "/marketplace/arrangements" },
            { label: "Saved", icon: Heart, path: "/my-arrangements" },
            { label: "Profile", icon: User, path: "/manage-account" },
          ].map((entry) => {
            const Icon = entry.icon;
            const active =
              location.pathname === entry.path ||
              (entry.path === "/marketplace" &&
                location.pathname.startsWith("/marketplace/") &&
                location.pathname !== "/marketplace/arrangements");
            return (
              <Link
                key={entry.path}
                to={entry.path}
                className={`flex flex-col items-center gap-1 py-2.5 text-xs font-medium transition ${
                  active
                    ? "text-brand"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Icon className="size-5" aria-hidden="true" />
                {entry.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </main>
  );
}

export default MarketplaceV2;