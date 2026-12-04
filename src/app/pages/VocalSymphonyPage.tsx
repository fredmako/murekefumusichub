import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Camera, Images, MapPin, Music2, Users } from "lucide-react";
import { Button } from "@/app/components/ui/button";
import { Card, CardContent } from "@/app/components/ui/card";

import dsc0001 from "@/app/components/images/vocal-symphony/dsc_0001.jpg";
import dsc0003 from "@/app/components/images/vocal-symphony/dsc_0003.jpg";
import dsc0012 from "@/app/components/images/vocal-symphony/dsc_0012.jpg";
import dsc0019 from "@/app/components/images/vocal-symphony/dsc_0019.jpg";
import dsc0032 from "@/app/components/images/vocal-symphony/dsc_0032.jpg";
import dsc0038 from "@/app/components/images/vocal-symphony/dsc_0038.jpg";
import dsc0045 from "@/app/components/images/vocal-symphony/dsc_0045.jpg";
import dsc0052 from "@/app/components/images/vocal-symphony/dsc_0052.jpg";
import dsc0056 from "@/app/components/images/vocal-symphony/dsc_0056.jpg";
import dsc0061 from "@/app/components/images/vocal-symphony/dsc_0061.jpg";

interface GalleryPhoto {
  src: string;
  title: string;
  caption: string;
  scene: "stage" | "mall";
}

const gallery: GalleryPhoto[] = [
  {
    src: dsc0001,
    title: "On stage",
    caption: "The ensemble performing together on stage in matching white shirts.",
    scene: "stage",
  },
  {
    src: dsc0003,
    title: "The full ensemble",
    caption: "A wider view of the group performing together on stage.",
    scene: "stage",
  },
  {
    src: dsc0012,
    title: "With percussion",
    caption: "Singers performing with hand drums at a Village Market event.",
    scene: "stage",
  },
  {
    src: dsc0019,
    title: "Rhythm and voices",
    caption: "A performance moment with drums and voices together.",
    scene: "stage",
  },
  {
    src: dsc0032,
    title: "Percussion section",
    caption: "Close-up of the drummers during a live performance.",
    scene: "stage",
  },
  {
    src: dsc0038,
    title: "Together in the concourse",
    caption: "The group gathered in a shopping-mall concourse during a public performance.",
    scene: "mall",
  },
  {
    src: dsc0045,
    title: "Group in the mall",
    caption: "A wide view of the ensemble in white shirts in the mall.",
    scene: "mall",
  },
  {
    src: dsc0052,
    title: "Public performance",
    caption: "The ensemble singing together in a public venue.",
    scene: "mall",
  },
  {
    src: dsc0056,
    title: "A shared moment",
    caption: "Members of the group performing together in the mall.",
    scene: "mall",
  },
  {
    src: dsc0061,
    title: "Voices up close",
    caption: "A closer view of the singers during the performance.",
    scene: "mall",
  },
];

const filters = [
  { id: "all", label: "All photos" },
  { id: "stage", label: "Stage" },
  { id: "mall", label: "Public performances" },
] as const;

type Filter = (typeof filters)[number]["id"];

export const VocalSymphonyPage: React.FC = () => {
  const [filter, setFilter] = useState<Filter>("all");
  const [active, setActive] = useState<GalleryPhoto | null>(null);

  useEffect(() => {
    if (!active) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setActive(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active]);

  const visible = filter === "all" ? gallery : gallery.filter((photo) => photo.scene === filter);

  return (
    <main className="texture-linen relative min-h-screen overflow-hidden pb-20">
      <section className="section-shell route-backdrop-panel texture-speckle motion-reveal relative overflow-hidden rounded-3xl border border-white/45 bg-card/35 shadow-[0_28px_60px_-38px_rgba(15,23,42,0.7)] dark:border-white/10 dark:bg-card/30">
        <div
          className="pointer-events-none absolute inset-0 opacity-50"
          style={{
            background:
              "radial-gradient(circle at 18% 22%, rgba(15,118,110,0.18), transparent 42%), radial-gradient(circle at 84% 12%, rgba(249,115,22,0.16), transparent 48%)",
          }}
          aria-hidden="true"
        />
        <div className="relative z-10 grid gap-8 p-6 sm:p-8 lg:grid-cols-[1.1fr_0.9fr] lg:items-center">
          <div>
            <Link to="/about" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
              <ArrowLeft className="size-4" /> Back to About
            </Link>
            <span className="soft-kicker mt-6 block">Documentation & Gallery</span>
            <h1 className="mt-4 text-5xl font-semibold leading-[1.1] tracking-tight text-foreground sm:text-6xl">
              Vocal Symphony
            </h1>
            <p className="mt-6 max-w-2xl text-base text-muted-foreground sm:text-lg">
              A visual record of the ensemble at work — on stage and in public
              spaces. The photographs below are documentation of live
              performances and rehearsals; no event dates or names are claimed
              beyond what the images show.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link to="/contact">
                <Button size="lg">Book a performance</Button>
              </Link>
              <Link to="/about">
                <Button size="lg" variant="outline">
                  About the hub
                </Button>
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <button type="button" onClick={() => setActive(gallery[2])} className="overflow-hidden rounded-2xl">
              <img
                src={gallery[2].src}
                alt={gallery[2].title}
                className="h-56 w-full rounded-2xl object-cover transition-transform duration-500 hover:scale-105"
              />
            </button>
            <button type="button" onClick={() => setActive(gallery[5])} className="mt-8 overflow-hidden rounded-2xl">
              <img
                src={gallery[5].src}
                alt={gallery[5].title}
                className="h-56 w-full rounded-2xl object-cover transition-transform duration-500 hover:scale-105"
              />
            </button>
          </div>
        </div>
      </section>

      <section className="section-shell motion-reveal pt-10">
        <div className="mb-8">
          <span className="soft-kicker">Documentation</span>
          <h2 className="section-title">What the photographs show</h2>
        </div>
        <div className="grid gap-5 md:grid-cols-3">
          {[
            {
              icon: <Users className="size-5 text-primary" />,
              title: "An ensemble",
              text: "Singers performing together in coordinated white shirts, with a percussion section in several photographs.",
            },
            {
              icon: <Music2 className="size-5 text-primary" />,
              title: "Live performance",
              text: "Stage performances with event banners, and public performances in a shopping-mall concourse.",
            },
            {
              icon: <MapPin className="size-5 text-primary" />,
              title: "Public venues",
              text: "The images document appearances at Village Market and a mall venue, captured in an informal, candid style.",
            },
          ].map((item) => (
            <Card key={item.title} className="lift-card texture-speckle border-border/70">
              <CardContent className="p-6">
                <div className="mb-4 inline-flex rounded-full bg-primary/10 p-2">{item.icon}</div>
                <h3 className="text-xl font-semibold">{item.title}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{item.text}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      <section className="section-shell pt-6">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="soft-kicker"><Images className="mr-1 inline size-4" /> Photo gallery</span>
            <h2 className="section-title">Selected photographs</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {gallery.length} photographs from the collection. Select any image to view it larger.
            </p>
          </div>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter photographs">
            {filters.map((item) => (
              <Button
                key={item.id}
                size="sm"
                variant={filter === item.id ? "default" : "outline"}
                onClick={() => setFilter(item.id)}
              >
                {item.label}
              </Button>
            ))}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((photo, index) => (
            <button
              type="button"
              key={photo.src}
              onClick={() => setActive(photo)}
              className="lift-card motion-reveal group overflow-hidden rounded-2xl border border-border/70 bg-card/90 text-left"
              style={{ animationDelay: `${index * 60}ms` }}
            >
              <img
                src={photo.src}
                alt={photo.title}
                loading="lazy"
                className="h-52 w-full object-cover transition-transform duration-500 group-hover:scale-105"
              />
              <div className="p-4">
                <h3 className="font-semibold text-foreground">{photo.title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{photo.caption}</p>
              </div>
            </button>
          ))}
        </div>
      </section>

      <section className="section-shell pt-10">
        <Card className="motion-float-delayed texture-speckle overflow-hidden border-0 bg-gradient-to-r from-[#0b3f45] to-primary text-white">
          <CardContent className="flex flex-col items-start justify-between gap-6 p-8 sm:flex-row sm:items-center sm:p-10">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full bg-white/20 px-3 py-1 text-xs font-semibold tracking-wide">
                <Camera className="size-4" /> More photographs available
              </div>
              <h2 className="mt-4 text-3xl font-semibold tracking-tight">Interested in the full collection?</h2>
              <p className="mt-2 max-w-2xl text-sm text-white/85">
                This page shows a selection. Contact the team to request the complete set or to discuss a performance.
              </p>
            </div>
            <Link to="/contact">
              <Button size="lg" variant="secondary">Get in touch</Button>
            </Link>
          </CardContent>
        </Card>
      </section>

      {active && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={active.title}
          onClick={() => setActive(null)}
        >
          <div className="max-h-full max-w-4xl overflow-auto rounded-2xl bg-card p-3 shadow-2xl" onClick={(event) => event.stopPropagation()}>
            <img src={active.src} alt={active.title} className="max-h-[75vh] w-auto rounded-xl" />
            <div className="flex items-start justify-between gap-6 p-3">
              <div>
                <h3 className="text-lg font-semibold text-foreground">{active.title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{active.caption}</p>
              </div>
              <Button size="sm" variant="outline" onClick={() => setActive(null)}>Close</Button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
};

export default VocalSymphonyPage;
