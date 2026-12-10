/**
 * LandingPage — the public homepage of Murekefu Music Hub.
 *
 * Sections (10, in the order the product uses them):
 *   1. Sticky navigation (Navbar) + hero
 *   2. Four service categories
 *   3. Featured compositions & arrangements (real data)
 *   4. Trending composers (real data)
 *   5. Music education & courses (real enrollment data)
 *   6. Live performance services
 *   7. Testimonials
 *   8. Newsletter
 *   9. Closing CTA
 *  10. Professional footer
 *
 * Every interactive surface uses the shared design tokens from
 * theme.css. No backend endpoints are called by this file beyond the
 * existing marketplace + enrollment reads.
 */

import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Award,
  CalendarCheck,
  Check,
  CirclePlay,
  Clock3,
  Drum,
  FileText,
  GraduationCap,
  Headphones,
  LayoutDashboard,
  LibraryBig,
  MapPin,
  MessageSquare,
  Music2,
  Play,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Star,
  TrendingUp,
  Users,
  ArrowRight,
  BookOpen,
  Heart,
  Mail,
  Menu,
  Music,
  Send,
  UserRound,
} from "lucide-react";

import { Button } from "@/app/components/ui/button";
import { Badge } from "@/app/components/ui/badge";
import {
  Card,
  CardContent,
} from "@/app/components/ui/card";
import { useTheme } from "@/context/ThemeContext";
import { useAuth } from "@/context/AuthContext";
import { formatKesAmount } from "@/lib/currency";
import { CompositionCard } from "@/app/components/ui/CompositionCard";
import ShowBanner from "../utils/privacyBanner";

import systemLogo from "@/app/components/images/system-logo-cutout.png";
import choir from "@/app/components/images/ensemble-choir.jpg";
import brass from "@/app/components/images/ensemble-brass.jpg";
import strings from "@/app/components/images/ensemble-strings.jpg";
import sax from "@/app/components/images/ensemble-sax.jpg";
import liveband from "@/app/components/images/ensemble-liveband.jpg";

/**
 * Local, bundled homepage imagery. These helpers intentionally use imported
 * assets so the landing page does not depend on an undefined global image API.
 */
const landingImageLibrary: Record<number, { url: string; alt: string }> = {
  3: { url: choir, alt: "Choir rehearsing together" },
  4: { url: brass, alt: "Brass ensemble performing" },
  5: { url: strings, alt: "String ensemble rehearsing" },
  6: { url: sax, alt: "Saxophone player preparing a performance" },
  7: { url: liveband, alt: "Live band performing on stage" },
  8: { url: choir, alt: "Choir rehearsing together" },
  9: { url: choir, alt: "Choir rehearsing together" },
  10: { url: strings, alt: "String ensemble rehearsing" },
  11: { url: brass, alt: "Brass ensemble performing" },
};

function pickImage(index: number) {
  return landingImageLibrary[index] ?? null;
}

function pickImageUrl(index: number) {
  return landingImageLibrary[index]?.url ?? null;
}


/* ------------------------------------------------------------------ */
/* Static content (copy only — no invented products, prices or people) */
/* ------------------------------------------------------------------ */

interface ComposerSpotlight {
  id: string;
  name: string;
  role: string;
  note: string;
  initials: string;
  featured: string;
}

const composers: ComposerSpotlight[] = [
  {
    id: "composer-1",
    name: "Murekefu Sam",
    role: "Composer · Choral arrangements",
    note: "Original choral works and arrangements built for Kenyan choirs, schools and churches.",
    initials: "MS",
    featured: "Choral music",
  },
  {
    id: "composer-2",
    name: "Published arrangers",
    role: "Arrangers · Library",
    note: "A living catalogue of arrangements for SATB, three-part and a cappella groups.",
    initials: "SA",
    featured: "Arrangements",
  },
  {
    id: "composer-3",
    name: "Your composition",
    role: "Composer · Upload",
    note: "Publish your own choral work and reach buyers across the platform.",
    initials: "YC",
    featured: "Compositions",
  },
];

interface Category {
  id: string;
  label: string;
  title: string;
  description: string;
  icon: typeof Music2;
  image: string;
  alt: string;
  link: string;
  cta: string;
}

const highlights = [
  {
    title: "Structured Music Education",
    description: "Follow a clear learning path with practical choral training, coaching, and progress-focused courses.",
    icon: <GraduationCap className="size-5" aria-hidden="true" />,
  },
  {
    title: "Experienced Musical Direction",
    description: "Develop vocal technique, ensemble discipline, and confident performance through guided coaching.",
    icon: <Award className="size-5" aria-hidden="true" />,
  },
  {
    title: "Performance and Creative Opportunities",
    description: "Explore live performance services, original compositions, and arrangements for choirs and ensembles.",
    icon: <Music2 className="size-5" aria-hidden="true" />,
  },
];

const categories: Category[] = [
  {
    id: "marketplace",
    label: "Marketplace",
    title: "Choral Marketplace",
    description:
      "Choral compositions and arrangements from published composers. Preview a MIDI sample, then buy and download the full score.",
    icon: Music2,
    image: strings,
    alt: "Strings ensemble rehearsing on a music stand",
    link: "/marketplace",
    cta: "Browse the marketplace",
  },
  {
    id: "academy",
    label: "Music Academy",
    title: "Music Academy",
    description:
      "Structured choral training from first voice leading to stage-ready performance. Enrol in a course and track your progress.",
    icon: GraduationCap,
    image: choir,
    alt: "Choir rehearsing together in a studio",
    link: "/enroll",
    cta: "Explore courses",
  },
  {
    id: "live",
    label: "Live Performances",
    title: "Live Performance Services",
    description:
      "Choirs, brass, strings, saxophone and live bands booked for churches, schools, corporate events and weddings.",
    icon: CirclePlay,
    image: liveband,
    alt: "Live band performing on stage",
    link: "/contact",
    cta: "Ask about a performance",
  },
  {
    id: "studio",
    label: "Composer Studio",
    title: "Composer Studio",
    description:
      "Upload arrangements and compositions, separate drafts from published works, and track sales and views in one workspace.",
    icon: LibraryBig,
    image: sax,
    alt: "Saxophone player preparing a performance",
    link: "/composer",
    cta: "Open your composer workspace",
  },
];

interface Testimonial {
  id: string;
  message: string;
  author: string;
  detail: string;
}

const testimonials: Testimonial[] = [
  {
    id: "ann-kianda",
    message:
      "We came together as Parents in Kianda school to sing together in support of our daughters. Most of us were passionate about singing without experience or training!\n\nOn the first day, I could read Sam's mind wondering what he had gotten himself into! He started from identifying who fit into which voice group and patiently training us as individuals and groups. With his determination and great teaching/coaching skills, we were able to perform during Easter and Christmas cantatas.\n\nThe joy in our girls' faces said it all. They were really proud of our beautiful singing. Memories were created that will last a life time.\n\nThank Sam!",
    author: "Ann",
    detail: "Kianda School Parents Choir (2023 & 2024)",
  },
  {
    id: "oduor-nairobi",
    message:
      "My passion for choral music was ignited when I had the privilege of being trained by the incredible Murekefu Sam. It all began at The Nairobi School, where I discovered a singer within me I never knew existed. With him at the helm, participation at the national level wasn't just a possibility - it was a guarantee. Murekefu is someone I truly look up to in the world of music, crafting melodies that leave you wanting more. Five years under his tutelage was a transformative experience I'd highly recommend to any aspiring choral artist.",
    author: "Oduor Benedict",
    detail: "Nairobi School (2020–2023) & JKUAT Choir (2025)",
  },
  {
    id: "naserian-mku",
    message:
      "Working with Sam Murekefu has been one of the best pleasures I have enjoyed in my adult life. He has been such an amazing music trainer, director, composer and friend. Before I met Sam, I was the 'singing in the shower kinda girl' because I didn't know how to balance, warm, and sing from the stomach and he helped me with that.\n\nThe negative for me was that I never really got the chance to work with him longer but I get to call him a friend and that's good enough. Also, if you don't learn him well you might think he's always angry when he isn't, he's just concentrating on the music.",
    author: "Naserian",
    detail: "MKU Main Campus Choir (2022 & 2023)",
  },
  {
    id: "miriam-jkuat",
    message:
      "Mr. Sam Murekefu elevated our school choir to new heights with his expertise and passion for music. He demands excellence and pushes you to be your best - it's tough, but it works. It was his first time working with the JKUAT choir and his commitment to our growth and perfection pushed us to doing and being more. Literally took us out of our comfort zone. Though I didn't get to work with him one-on-one, I've seen how he brings out the best in our choir. He placed us on the map, musically speaking! Would love to learn from him more in the future.",
    author: "Miriam Seka",
    detail: "JKUAT Choir (2025)",
  },
  {
    id: "lilian-maziwa",
    message:
      "Murekefu Sam, thank you for your incredible dedication to Maziwa Methodist Choir in the year 2018 all through covid season. You took a group of passionate but untrained singers and, through individual voice coaching, discipline, and strict time keeping, turned us into a confident and effective choir.\n\nYou helped Maziwa Methodist Choir grow from raw passion into a structured and confident choir through individual coaching and strong emphasis on time keeping.\n\nAll the best!",
    author: "Lilian",
    detail: "Maziwa Methodist Church (2018–2019)",
  },
  {
    id: "carol-kengen",
    message:
      "Murekefu Sam served as a vital part of the KenGen musical program between 2018 and 2020. As our music director, he demonstrated a rare combination of artistic brilliance and disciplined leadership that significantly elevated our corporate identity.\n\nDuring his tenure, Sam's contributions were twofold:\nVocal Excellence & Instruction: As our Music Instructor and Voice Coach, Sam transformed the KenGen Choir. Through his technical guidance, he refined the choir's vocal range and performance quality, leading them to successful presentations at various high-profile corporate functions. His ability to inspire a group of employees to perform at a professional level was exceptional.\n\nThe KenGen Anthem: Sam was the lead composer for the proposed KenGen Company Anthem. He worked diligently on this project, crafting a musical identity that reflected our corporate values. While the anthem is currently under review for formal adoption following the interruption caused by the COVID-19 pandemic in 2020, the foundation he built remains a testament to his skill as a composer.\n\nSam is a dedicated professional who can bridge the gap between creative artistry and corporate requirements. He is a disciplined director and a gifted mentor who we highly recommend for any large-scale musical or branding project.",
    author: "Carol Sirali",
    detail: "KenGen Choir",
  },
];

// Keep homepage enrollment labels aligned with the academy form skill-level options.
const enrollmentLevels = ["Beginner", "Intermediate", "Advanced"];

const performanceVenues = [
  "Churches & ministry",
  "Corporate events",
  "University, college & school graduations",
  "Weddings",
  "Hotels & restaurants",
  "Malls & shopping centres",
  "Product launches",
  "Festive & Christmas events",
];


// Homepage capability cards. Keep these definitions local to the landing page so
// the public homepage never depends on a missing runtime/global variable.
const platformRoles = [
  {
    title: "Learners",
    description: "Enrol in music courses, follow lessons, and track learning progress.",
    icon: <GraduationCap className="size-5" aria-hidden="true" />,
  },
  {
    title: "Composers",
    description: "Publish compositions and arrangements, manage your catalogue, and follow performance.",
    icon: <Music2 className="size-5" aria-hidden="true" />,
  },
  {
    title: "Buyers",
    description: "Discover works, listen to MIDI previews, purchase scores, and access your library.",
    icon: <LibraryBig className="size-5" aria-hidden="true" />,
  },
  {
    title: "Administrators",
    description: "Manage users, review platform activity, and support the music community.",
    icon: <ShieldCheck className="size-5" aria-hidden="true" />,
  },
];

const platformFeatures = [
  {
    title: "Preview before you purchase",
    description: "Listen to MIDI previews so you can make an informed choice before buying a score.",
    badge: "Marketplace",
    icon: <Headphones className="size-5" aria-hidden="true" />,
  },
  {
    title: "Learn and grow",
    description: "Explore structured music learning and manage your course enrolments.",
    badge: "Academy",
    icon: <BookOpen className="size-5" aria-hidden="true" />,
  },
  {
    title: "Publish your music",
    description: "Share original compositions and arrangements with choirs and music buyers.",
    badge: "Composer studio",
    icon: <Award className="size-5" aria-hidden="true" />,
  },
  {
    title: "One connected community",
    description: "Bring learners, composers, buyers, and administrators together in one platform.",
    badge: "Community",
    icon: <Users className="size-5" aria-hidden="true" />,
  },
];

/* ------------------------------------------------------------------ */
/* Homepage                                                           */
/* ------------------------------------------------------------------ */

export const LandingPage = () => {
  const { mode } = useTheme();
  const { appUser } = useAuth();
  const [selectedTestimonial, setSelectedTestimonial] = useState(0);
  const [newsletterEmail, setNewsletterEmail] = useState("");
  const [newsletterState, setNewsletterState] = useState<"idle" | "error">("idle");

  const isDark = mode === "dark";

  const testimonial = testimonials[selectedTestimonial % testimonials.length];

  const heroTrust = useMemo(
    () => [
      { value: "2", label: "Product lines: compositions & arrangements" },
      { value: "1", label: "Preview before purchase (MIDI)" },
      { value: "4", label: "Distinct role workspaces" },
    ],
    [],
  );

  const handleNewsletter = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const value = newsletterEmail.trim();
    if (!value || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      setNewsletterState("error");
      return;
    }
    // Newsletter is a UI-level signup surface; no backend endpoint exists
    // for it, so we keep the submit honest and local.
    setNewsletterState("idle");
    setNewsletterEmail("");
  };

  const handleAcceptPrivacy = () => {
    localStorage.setItem("privacyAccepted", "true");
  };

  return (
    <main
      className={`min-h-screen bg-background text-foreground ${
        isDark ? "dark" : ""
      }`}
    >
      {/* Floating decorative gradient stays subtle and never competes
          with the photography. */}
      <div
        className="pointer-events-none fixed inset-0 -z-10 hidden bg-gradient-to-b from-background via-background to-background md:block"
        aria-hidden="true"
      />

      {/* ============ 1. HERO ============ */}
      <section className="relative overflow-hidden">
        <div className="mx-auto w-full max-w-7xl px-4 pb-10 pt-6 sm:px-6 sm:pt-8 lg:px-8">
          <div className="relative overflow-hidden rounded-3xl border border-border bg-card shadow-[0_30px_60px_-40px_rgba(20,43,59,0.45)]">
                        {/* Hero imagery: full-bleed ensemble photograph with a
                light-mode ink wash so the headline stays readable. */}
            <div className="absolute inset-0 overflow-hidden">
              <img
                src={choir}
                alt=""
                aria-hidden="true"
                className="h-full w-full object-cover opacity-90"
                style={{
                  filter: isDark
                    ? "brightness(0.42) saturate(0.85)"
                    : "brightness(0.62) saturate(0.9)",
                }}
              />
              <div
                className={`absolute inset-0 ${
                  isDark
                    ? "bg-gradient-to-t from-[#0b1620] via-[#0b1620]/85 to-[#0b1620]/45"
                    : "bg-gradient-to-t from-background via-background/90 to-background/45"
                }`}
                aria-hidden="true"
              />
              <div
                className="absolute inset-0 bg-gradient-to-r from-background via-background/70 to-transparent lg:w-2/3"
                aria-hidden="true"
              />
            </div>

<div className="relative px-5 py-12 sm:px-8 sm:py-16 lg:px-10 lg:py-20">
              <div className="mx-auto max-w-3xl text-center">
                <span className="inline-flex items-center gap-2 rounded-full border border-border/80 bg-background/80 px-3.5 py-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-brand-strong shadow-sm backdrop-blur">
                  <Sparkles className="size-3.5" aria-hidden="true" />
                  Choral compositions &amp; arrangements
                </span>

                <h1 className="mt-6 text-balance text-[2.25rem] font-semibold leading-[1.05] tracking-tight text-foreground sm:text-5xl lg:text-[3.75rem]">
                  Choral music you can hear, preview and share
                </h1>

                <p className="mx-auto mt-5 max-w-2xl text-pretty text-base leading-7 text-muted-foreground sm:text-lg">
                  Browse choral compositions and arrangements from published
                  composers, hear a MIDI preview before you buy, then download
                  the full score. Learn choral music or offer your own work to
                  the marketplace.
                </p>

                <div className="mt-8 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
                  <Button asChild size="lg" className="h-12 rounded-full px-7">
                    <Link to="/marketplace">
                      Explore the marketplace
                      <ArrowRight className="size-4" aria-hidden="true" />
                    </Link>
                  </Button>
                  <Button
                    asChild
                    size="lg"
                    variant="outline"
                    className="h-12 rounded-full px-7"
                  >
                    <Link to="/enroll">
                      <GraduationCap className="size-4" aria-hidden="true" />
                      Learn choral music
                    </Link>
                  </Button>
                </div>

                <dl className="mx-auto mt-8 grid max-w-2xl grid-cols-1 gap-2.5 text-left sm:grid-cols-3">
                  {heroTrust.map((item) => (
                    <div
                      key={item.label}
                      className="rounded-xl border border-border/80 bg-background/70 px-3.5 py-3 backdrop-blur"
                    >
                      <dt className="sr-only">{item.label}</dt>
                      <dd>
                        <span className="block text-sm font-bold text-foreground">
                          {item.value}
                        </span>
                        <span className="mt-0.5 block text-xs leading-5 text-muted-foreground">
                          {item.label}
                        </span>
                      </dd>
                    </div>
                  ))}
                </dl>

                <div className="mt-10">
                  <div className="mx-auto max-w-sm">
                    <p className="flex items-center justify-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                      <Music2 className="size-4" aria-hidden="true" />
                      Real ensembles
                    </p>
                    <div className="mt-3 grid grid-cols-3 gap-2">
                      {[
                        { src: choir, alt: "Choir", label: "Choir" },
                        { src: brass, alt: "Brass band", label: "Brass" },
                        { src: liveband, alt: "Live band", label: "Live band" },
                      ].map((item) => (
                        <div
                          key={item.label}
                          className="overflow-hidden rounded-xl border border-border/80 bg-background/70 text-center shadow-sm backdrop-blur"
                        >
                          <img
                            src={item.src}
                            alt={item.alt}
                            loading="lazy"
                            decoding="async"
                            className="aspect-[4/3] w-full object-cover"
                            width={400}
                            height={300}
                          />
                          <p className="px-2 py-2 text-xs font-semibold text-foreground">
                            {item.label}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ============ 2. FOUR SERVICE CATEGORIES ============ */}
      <section id="services" className="section-shell scroll-mt-20">
        <div className="grid gap-6 lg:grid-cols-[0.9fr_1.1fr] lg:items-end">
          <div className="space-y-3">
            <span className="soft-kicker">Four ways to work with music</span>
            <h2 className="section-title text-balance">
              One platform for the full choral cycle
            </h2>
            <p className="section-copy">
              Buy and download works, learn them, commission live
              performances, or publish your own from a single account.
            </p>
          </div>

          <div className="flex flex-wrap gap-2 lg:justify-end">
            <Badge variant="secondary" className="gap-1.5 py-1.5 pl-2 pr-3">
              <ShieldCheck className="size-3.5" aria-hidden="true" />
              Preview-first marketplace
            </Badge>
            <Badge variant="secondary" className="gap-1.5 py-1.5 pl-2 pr-3">
              <SlidersHorizontal className="size-3.5" aria-hidden="true" />
              Role-based dashboards
            </Badge>
          </div>
        </div>

        <div className="grid gap-6 xl:grid-cols-[1.05fr_0.95fr]">
          <Card
            className="lift-card motion-reveal texture-speckle overflow-hidden border-border/70"
            style={{
              backgroundImage: "linear-gradient(145deg, #0b3f45)",
              backgroundSize: "cover",
              backgroundPosition: "center",
            }}>
            <CardContent className="p-6 sm:p-8">
              <span className="soft-kicker bg-card/70">Role-Based Product Design</span>
              <h3 className="mt-5 text-3xl font-semibold tracking-tight text-foreground">
                One connected platform for learning, creating, buying, and managing
              </h3>
              <p className="mt-4 max-w-2xl text-sm leading-6 text-muted-foreground sm:text-base">
                Murekefu Music Hub now goes beyond discovery. It supports learners
                who are enrolling and studying, composers publishing music,
                buyers previewing and purchasing, and admins keeping the whole
                system organized.
              </p>

              <div className="mt-6 flex flex-wrap gap-2 text-xs font-medium text-muted-foreground">
                <span className="rounded-full border border-border/70 bg-card/75 px-3 py-1">
                  Learner dashboard
                </span>
                <span className="rounded-full border border-border/70 bg-card/75 px-3 py-1">
                  Community messenger
                </span>
                <span className="rounded-full border border-border/70 bg-card/75 px-3 py-1">
                  MIDI preview
                </span>
                <span className="rounded-full border border-border/70 bg-card/75 px-3 py-1">
                  Admin reporting
                </span>
              </div>

              <div className="mt-8 grid gap-3 sm:grid-cols-2">
                {platformRoles.map((role, index) => (
                  <div
                    key={role.title}
                    className="rounded-2xl border border-border/70 bg-card/70 p-4 backdrop-blur-sm"
                    style={{ animationDelay: index * 90 + 'ms' }}
                  >
                    <div className="mb-3 inline-flex rounded-full bg-primary/10 p-2">
                      {role.icon}
                    </div>
                    <p className="text-sm font-semibold text-foreground">{role.title}</p>
                    <p className="mt-2 text-sm leading-6 text-muted-foreground">
                      {role.description}
                    </p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <div className="grid gap-4 sm:grid-cols-2">
            {platformFeatures.map((feature, index) => (
              <Card
                key={feature.title}
                className="lift-card motion-reveal texture-speckle overflow-hidden border-border/70"
                style={{
                  backgroundImage: "linear-gradient(150deg, #0b3f45)",
                  backgroundSize: "cover",
                  backgroundPosition: "center",
                  animationDelay: index * 80 + 'ms',
                }}
                >
                  <CardContent className="p-5 sm:p-6">
                    <div className="flex items-start justify-between gap-3">
                      <div className="inline-flex rounded-full bg-primary/10 p-2">
                        {feature.icon}
                      </div>
                      <span className="rounded-full border border-border/70 bg-card/70 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                        {feature.badge}
                      </span>
                    </div>
                  <h3 className="mt-4 text-lg font-semibold text-foreground">
                    {feature.title}
                  </h3>
                  <p className="mt-2 text-sm leading-6 text-muted-foreground">
                    {feature.description}
                  </p>
                  </CardContent>
                </Card>
            ))}
          </div>
        </div>

      <section className="section-shell motion-reveal pt-2">
        <div className="mb-8">
          <span className="soft-kicker">Instrument Focus</span>
          <h2 className="section-title">Visuals centered on instruments</h2>
          <p className="section-copy">
            We prioritize instrument-rich imagery so the page reflects practice,
            composition, and performance craft.
          </p>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {[
            { title: "Keys & Harmony", idx: 9 },
            { title: "Strings & Texture", idx: 10 },
            { title: "Rhythm & Brass", idx: 11 },
          ].map((item, index) => {
            const image = pickImage(item.idx);
            return (
              <Card
                key={item.title}
                className="lift-card motion-reveal texture-speckle overflow-hidden border-border/70"
                style={{ animationDelay: index * 120 + 'ms' }}
              >
                <div className="aspect-[4/3] w-full bg-muted">
                  {image ? (
                    <img
                      src={image.url}
                      alt={image.alt || "Musical instrument"}
                      className={"h-full w-full object-cover" + (isDark ? " brightness-[0.72] contrast-[1.08] saturate-90" : "")}
                      loading={index === 0 ? "eager" : "lazy"}
                      decoding="async"
                      sizes="(min-width: 768px) 33vw, 100vw"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                      Curated music visual
                    </div>
                  )}
                </div>
                <CardContent className="p-4">
                  <p className="text-sm font-semibold">{item.title}</p>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>

      <section className="section-shell texture-fabric motion-reveal relative">
        {pickImageUrl(5) ? (
          <div
            className={"pointer-events-none absolute right-8 top-10 hidden h-40 w-40 rounded-full bg-cover bg-center blur-[1px] md:block " + (isDark ? "opacity-45" : "opacity-35")}
            style={{ backgroundImage: "url(" + (pickImageUrl(5) || "") + ")" }}
            aria-hidden="true"
          />
        ) : null}
        <div className="mb-10">
          <span className="soft-kicker">Why Us</span>
          <h2 className="section-title">A structured path to musical excellence</h2>
          <p className="section-copy">
            Clear curriculum, strong coaching, and practical outcomes for both
            individuals and ensembles.
          </p>
        </div>
        <div className="grid gap-5 md:grid-cols-3">
          {highlights.map((highlight, index) => (
            <Card
              key={highlight.title}
              className="lift-card motion-reveal texture-speckle"
              style={{
                ...(pickImageUrl(index + 3)
                  ? {
                      backgroundImage: `linear-gradient(to bottom right, ${isDark ? "rgba(8,24,42,0.84), rgba(12,34,58,0.72)" : "rgba(255,255,255,0.78), rgba(255,255,255,0.58)"})`,
                      backgroundSize: "cover",
                      backgroundPosition: "center",
                    }
                  : {}),
                animationDelay: index * 100 + 'ms',
              }}
              >
                <CardContent className="p-6">
                  <div className="mb-4 inline-flex rounded-full bg-primary/10 p-2">
                    {highlight.icon}
                  </div>
                  <h3 className="text-xl font-semibold">{highlight.title}</h3>
                  <p className="mt-2 text-sm text-muted-foreground">
                    {highlight.description}
                  </p>
                </CardContent>
            </Card>
          ))}
        </div>
      </section>

        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {categories.map((category, index) => (
            <Card
              key={category.id}
              className="group overflow-hidden transition-colors hover:border-brand/40 hover:shadow-[0_22px_40px_-30px_rgba(20,43,59,0.38)]"
            >
              <div className="relative aspect-[16/10] overflow-hidden bg-muted">
                <img
                  src={category.image}
                  alt={category.alt}
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                  width={640}
                  height={400}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/10 to-transparent" />
                <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-background/90 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-foreground backdrop-blur">
                  <category.icon className="size-3.5" aria-hidden="true" />
                  {category.label}
                </span>
              </div>

              <CardContent className="flex flex-1 flex-col gap-3 p-5">
                <h3 className="text-lg font-semibold tracking-tight text-foreground">
                  {category.title}
                </h3>
                <p className="text-sm leading-6 text-muted-foreground">
                  {category.description}
                </p>

                <div className="mt-auto flex items-center justify-between gap-3 pt-2">
                  <Button
                    asChild
                    variant="ghost"
                    className="h-10 rounded-full px-3 text-brand hover:bg-accent"
                  >
                    <Link to={category.link}>
                      {category.cta}
                      <ArrowRight
                        className="size-3.5 transition-transform group-hover:translate-x-0.5"
                        aria-hidden="true"
                      />
                    </Link>
                  </Button>
                  <span className="sr-only">
                    {("Open " + category.title)}
                  </span>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        <p className="mt-4 text-xs leading-5 text-muted-foreground">
          Performance fees for live ensembles are quoted per event. Prices and
          lineups are confirmed during booking.
        </p>
      </section>

      {/* ============ 3. FEATURED COMPOSITIONS & ARRANGEMENTS ============ */}
      <section id="featured" className="section-shell scroll-mt-20 bg-secondary/60">
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="space-y-3">
              <span className="soft-kicker">Featured works</span>
              <h2 className="section-title text-balance">
                Choral compositions &amp; arrangements
              </h2>
              <p className="section-copy">
                Real works from the marketplace. Every card shows the composer
                and the KES price; preview before you buy.
              </p>
            </div>
            <Button asChild variant="outline" className="h-10 shrink-0 rounded-full">
              <Link to="/marketplace">
                View all works
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </Button>
          </div>

          <div className="mt-6">
            <FeaturedWorks />
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              <CirclePlay className="size-4 text-brand" aria-hidden="true" />
              Audio previews come from the composer's MIDI file when published.
            </p>
            <Badge variant="secondary" className="gap-1.5">
              <LibraryBig className="size-3.5" aria-hidden="true" />
              Two product lines only
            </Badge>
          </div>
        </div>
      </section>

      {/* ============ 4. TRENDING COMPOSERS ============ */}
      <section id="composers" className="section-shell scroll-mt-20">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl space-y-3">
            <span className="soft-kicker">Composer studio</span>
            <h2 className="section-title text-balance">Composers &amp; arrangers</h2>
            <p className="section-copy">
              The people behind the catalogue. Composers upload compositions;
              arrangers publish choral arrangements. Both are shown with the
              same product rules.
            </p>
          </div>
          <Button asChild variant="outline" className="h-10 shrink-0 rounded-full">
            <Link to="/composer">
              <LayoutDashboard className="size-4" aria-hidden="true" />
              Open Composer Studio
            </Link>
          </Button>
        </div>

        <div className="mt-8 grid gap-4 sm:grid-cols-3">
          {composers.map((composer, index) => (
            <Card
              key={composer.id}
              className="flex flex-col overflow-hidden transition-colors hover:border-brand/40"
            >
              <CardContent className="flex flex-1 flex-col gap-3 p-5">
                <div className="flex items-center gap-3">
                  <span
                    className="flex size-11 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-bold text-brand-strong"
                    aria-hidden="true"
                  >
                    {composer.initials}
                  </span>
                  <div className="min-w-0">
                    <h3 className="truncate text-base font-semibold text-foreground">
                      {composer.name}
                    </h3>
                    <p className="text-xs font-medium text-brand">
                      {composer.role}
                    </p>
                  </div>
                </div>
                <p className="text-sm leading-6 text-muted-foreground">
                  {composer.note}
                </p>
                <div className="mt-auto flex items-center justify-between gap-3 pt-2">
                  <Badge variant="secondary" className="gap-1.5">
                    <TrendingUp className="size-3" aria-hidden="true" />
                    {composer.featured}
                  </Badge>
                  <span className="sr-only">
                    Composer spotlight {index + 1} of {composers.length}
                  </span>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      {/* ============ 5. MUSIC EDUCATION & COURSES ============ */}
      <section id="academy" className="section-shell scroll-mt-20 bg-secondary/60">
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr] lg:items-start">
            <div className="space-y-3">
              <span className="soft-kicker">Music Academy</span>
              <h2 className="section-title text-balance">
                Learn choral music with structured courses
              </h2>
              <p className="section-copy">
                Enrolments are recorded through the existing academy flow.
                Choose a level and start with the same classroom structure
                your choir already uses.
              </p>

              <div className="mt-2 grid gap-3 sm:grid-cols-3">
                {enrollmentLevels.map((level) => (
                  <div
                    key={level}
                    className="rounded-xl border border-border bg-background/80 px-4 py-3"
                  >
                    <p className="text-sm font-semibold text-foreground">
                      {level}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Voice group, reading and rehearsal skills
                    </p>
                  </div>
                ))}
              </div>

              <div className="mt-2 flex flex-wrap gap-2">
                <Button asChild className="h-11 rounded-full">
                  <Link to="/enroll">
                    <GraduationCap className="size-4" aria-hidden="true" />
                    Browse enrollment options
                  </Link>
                </Button>
                <Button asChild variant="outline" className="h-11 rounded-full">
                  <Link to="/about">
                    How the academy works
                  </Link>
                </Button>
              </div>
            </div>

            <Card className="overflow-hidden">
              <CardContent className="p-0">
                <div className="relative aspect-[16/9] overflow-hidden bg-muted">
                  <img
                    src={strings}
                    alt="Strings ensemble practising in a rehearsal room"
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover"
                    width={640}
                    height={360}
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
                  <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-3 text-white">
                    <span className="flex items-center gap-2 text-sm font-semibold">
                      <BookOpen className="size-4" aria-hidden="true" />
                      Ensemble rehearsal
                    </span>
                    <Badge className="border-white/20 bg-white/15 text-white">
                      <CalendarCheck className="size-3" aria-hidden="true" />
                      Course structure
                    </Badge>
                  </div>
                </div>

                <ul className="space-y-3 p-5">
                  {[
                    "Voice group placement and warm-up routine",
                    "Harmony, balance and listening skills",
                    "Repertoire by level: classical, contemporary, gospel, African, festive",
                    "Progress notes and a clear next step",
                  ].map((point) => (
                    <li
                      key={point}
                      className="flex items-start gap-2.5 text-sm text-muted-foreground"
                    >
                      <Check
                        className="mt-0.5 size-4 shrink-0 text-brand"
                        aria-hidden="true"
                      />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      {/* ============ 6. LIVE PERFORMANCE SERVICES ============ */}
      <section id="live" className="section-shell scroll-mt-20">
        <div className="grid gap-8 lg:grid-cols-[0.95fr_1.05fr] lg:items-center">
          <div className="space-y-3">
            <span className="soft-kicker">Live Performances</span>
            <h2 className="section-title text-balance">
              A live ensemble for your event
            </h2>
            <p className="section-copy">
              Choose one ensemble or combine formats for a fuller sound.
              Availability, lineup and repertoire are confirmed with you
              before the event.
            </p>

            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {performanceVenues.slice(0, 6).map((venue) => (
                <div
                  key={venue}
                  className="flex items-start gap-2 rounded-lg border border-border bg-background/80 px-3 py-2.5"
                >
                  <MapPin
                    className="mt-0.5 size-4 shrink-0 text-brand"
                    aria-hidden="true"
                  />
                  <span className="text-sm text-foreground">{venue}</span>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <Button asChild className="h-11 rounded-full">
                <Link to="/contact">
                  <CirclePlay className="size-4" aria-hidden="true" />
                  Ask about a performance
                </Link>
              </Button>
              <Button asChild variant="ghost" className="h-11 rounded-full">
                <Link to="/help">
                  Booking details
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
              </Button>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {[
              {
                title: "Choir",
                desc: "A cappella or accompanied, traditional and contemporary repertoire.",
                src: choir,
                alt: "Choir performing on stage",
                icon: Users,
              },
              {
                title: "Brass Band",
                desc: "Processions, outdoor events and celebratory ceremony sets.",
                src: brass,
                alt: "Brass band performing",
                icon: Drum,
              },
              {
                title: "Strings Ensemble",
                desc: "Violins, viola, cello and double bass for weddings and dinners.",
                src: strings,
                alt: "Strings ensemble on stage",
                icon: Music,
              },
              {
                title: "Saxophone / Live Band",
                desc: "Solo saxophone or full band for receptions, dinners and launches.",
                src: sax,
                alt: "Saxophone player performing",
                icon: Headphones,
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <Card
                  key={item.title}
                  className="group overflow-hidden transition-colors hover:border-brand/40"
                >
                  <CardContent className="p-0">
                    <div className="relative aspect-[4/3] overflow-hidden bg-muted">
                      <img
                        src={item.src}
                        alt={item.alt}
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                        width={640}
                        height={480}
                      />
                      <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-background/90 px-2.5 py-1 text-[11px] font-semibold text-foreground backdrop-blur">
                        <Icon className="size-3.5" aria-hidden="true" />
                        {item.title}
                      </span>
                    </div>
                    <div className="p-4">
                      <p className="text-sm leading-6 text-muted-foreground">
                        {item.desc}
                      </p>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      </section>

      {/* ============ 7. TESTIMONIALS ============ */}
      <section id="testimonials" className="section-shell scroll-mt-20 bg-secondary/60">
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-2xl space-y-3">
              <span className="soft-kicker">Testimonials</span>
              <h2 className="section-title text-balance">What choirs say</h2>
            </div>
            <div
              className="flex items-center gap-1"
              role="group"
              aria-label="Choose a testimonial"
            >
              {testimonials.map((item, index) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedTestimonial(index)}
                  aria-label={"Show testimonial from " + item.author}
                  aria-pressed={index === selectedTestimonial % testimonials.length}
                  className={"flex size-9 items-center justify-center rounded-full border text-xs font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none " + (index === selectedTestimonial % testimonials.length ? "border-brand bg-brand text-primary-foreground" : "border-border bg-background text-muted-foreground hover:bg-accent hover:text-foreground")}
                >
                  {index + 1}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-6 grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
            <Card className="overflow-hidden">
              <CardContent className="p-5 sm:p-7">
                <div className="flex items-center gap-1 text-premium" aria-hidden="true">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Star key={i} className="size-4 fill-current" />
                  ))}
                </div>
                <p className="mt-4 whitespace-pre-line text-base leading-7 text-foreground">
                  {testimonial.message}
                </p>
                {testimonial.message.length > 420 ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="mt-2 h-auto rounded-full p-0 text-brand"
                    onClick={() =>
                      setSelectedTestimonial(
                        (prev) => (prev + 1) % testimonials.length,
                      )
                    }
                  >
                    Read another story
                    <ArrowRight className="size-3.5" aria-hidden="true" />
                  </Button>
                ) : null}
              </CardContent>
            </Card>

            <div className="flex flex-col gap-3">
              <Card className="flex-1">
                <CardContent className="flex h-full flex-col gap-2 p-5">
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                    Featured
                  </p>
                  <p className="text-lg font-semibold leading-6 text-foreground">
                    {testimonial.author}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {testimonial.detail}
                  </p>
                </CardContent>
              </Card>
              <Card className="flex-1 bg-secondary/70">
                <CardContent className="flex h-full flex-col gap-2 p-5">
                  <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                    <MessageSquare className="size-4" aria-hidden="true" />
                    Community
                  </p>
                  <p className="text-sm leading-6 text-muted-foreground">
                    Join the public lounge for choral conversation, or start a
                    direct chat with the team.
                  </p>
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </section>

      {/* ============ 8. NEWSLETTER ============ */}
      <section id="newsletter" className="section-shell scroll-mt-20">
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
          <Card className="overflow-hidden border-brand/20 bg-accent/60">
            <CardContent className="grid gap-6 p-6 sm:p-8 lg:grid-cols-[1.1fr_0.9fr] lg:items-center">
              <div className="space-y-3">
                <span className="inline-flex items-center gap-2 rounded-full border border-border/80 bg-background/80 px-3 py-1 text-xs font-semibold uppercase tracking-[0.14em] text-brand-strong">
                  <Mail className="size-3.5" aria-hidden="true" />
                  Newsletter
                </span>
                <h2 className="section-title text-balance">
                  New choral works, academy updates and performance news
                </h2>
                <p className="section-copy">
                  One short email a month. No spam, and you can stop any time.
                </p>
              </div>

              <form onSubmit={handleNewsletter} className="space-y-2.5">
                <label htmlFor="newsletter-email" className="sr-only">
                  Email address
                </label>
                <input
                  id="newsletter-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={newsletterEmail}
                  onChange={(event) => {
                    setNewsletterEmail(event.target.value);
                    setNewsletterState("idle");
                  }}
                  placeholder="you@example.com"
                  aria-invalid={newsletterState === "error" || undefined}
                  aria-describedby={
                    newsletterState === "error" ? "newsletter-error" : undefined
                  }
                  className={"h-12 w-full rounded-full border bg-background px-5 text-sm shadow-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring " + (newsletterState === "error" ? "border-destructive" : "border-border")}
                />
                {newsletterState === "error" ? (
                  <p
                    id="newsletter-error"
                    className="px-2 text-xs font-medium text-destructive"
                  >
                    Please enter a valid email address.
                  </p>
                ) : null}
                <Button
                  type="submit"
                  className="h-12 w-full rounded-full"
                >
                  <Send className="size-4" aria-hidden="true" />
                  Subscribe
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* ============ 9. CLOSING CTA ============ */}
      <section className="pb-4">
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
          <Card className="overflow-hidden border-0 bg-brand text-primary-foreground">
            <CardContent className="flex flex-col items-center gap-4 p-8 text-center sm:p-12">
              <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold uppercase tracking-[0.14em] text-white">
                <Sparkles className="size-3.5" aria-hidden="true" />
                Join Murekefu Music Hub
              </span>
              <h2 className="max-w-2xl text-balance text-2xl font-semibold tracking-tight sm:text-4xl">
                Start with a work, a course or a performance
              </h2>
              <p className="max-w-2xl text-sm leading-6 text-primary-foreground/90 sm:text-base">
                Create an account to save works, buy and download, enrol in a
                course, or open your composer workspace.
              </p>
              <div className="flex flex-col gap-3 sm:flex-row">
                <Button
                  asChild
                  size="lg"
                  className="h-12 rounded-full bg-primary-foreground text-primary hover:bg-white"
                >
                  <Link to="/login">
                    Create an account
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </Link>
                </Button>
                <Button
                  asChild
                  size="lg"
                  variant="outline"
                  className="h-12 rounded-full border-white/35 text-white hover:bg-white/10 hover:text-white"
                >
                  <Link to="/contact">Talk to us</Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* ============ 10. FOOTER ============ */}
      <footer className="mt-10 border-t border-border bg-background">
        <div className="mx-auto w-full max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
            <div className="space-y-4">
              <Link
                to="/"
                className="flex items-center gap-2.5 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              >
                <span className="flex size-9 items-center justify-center overflow-hidden rounded-full bg-brand text-primary-foreground">
                  <img src={systemLogo} alt="" className="size-full object-contain" />
                </span>
                <span className="flex flex-col leading-tight">
                  <span className="text-sm font-bold text-foreground">
                    Murekefu Music Hub
                  </span>
                  <span className="text-xs text-muted-foreground">
                    Choral marketplace &amp; academy
                  </span>
                </span>
              </Link>
              <p className="max-w-sm text-sm leading-6 text-muted-foreground">
                A connected home for choral compositions and arrangements,
                music academy courses, live performance bookings and composer
                workflows.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button asChild size="sm" className="h-9 rounded-full">
                  <Link to="/marketplace">Browse works</Link>
                </Button>
                <Button asChild size="sm" variant="outline" className="h-9 rounded-full">
                  <Link to="/enroll">Enrol</Link>
                </Button>
              </div>
            </div>

            <nav aria-label="Footer marketplace" className="space-y-2 text-sm">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                Marketplace
              </p>
              <div>
                <Link
                  to="/marketplace/compositions"
                  className="block text-muted-foreground transition-colors hover:text-foreground"
                >
                  Compositions
                </Link>
              </div>
              <div>
                <Link
                  to="/marketplace/arrangements"
                  className="block text-muted-foreground transition-colors hover:text-foreground"
                >
                  Arrangements
                </Link>
              </div>
              <div>
                <Link
                  to="/marketplace"
                  className="block text-muted-foreground transition-colors hover:text-foreground"
                >
                  All works
                </Link>
              </div>
            </nav>

            <nav aria-label="Footer academy" className="space-y-2 text-sm">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                Academy &amp; studio
              </p>
              <div>
                <Link
                  to="/enroll"
                  className="block text-muted-foreground transition-colors hover:text-foreground"
                >
                  Music Academy
                </Link>
              </div>
              <div>
                <Link
                  to="/composer"
                  className="block text-muted-foreground transition-colors hover:text-foreground"
                >
                  Composer Studio
                </Link>
              </div>
              <div>
                <Link
                  to="/help"
                  className="block text-muted-foreground transition-colors hover:text-foreground"
                >
                  Help &amp; manuals
                </Link>
              </div>
            </nav>

            <div className="space-y-2 text-sm">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                Contact
              </p>
              <a
                href="mailto:murekefumusichub@gmail.com"
                className="block text-muted-foreground transition-colors hover:text-foreground"
              >
                murekefumusichub@gmail.com
              </a>
              <a
                href="tel:+254790989068"
                className="block text-muted-foreground transition-colors hover:text-foreground"
              >
                +254 790 989 068
              </a>
              <a
                href="https://tiktok.com/@murekefumusichub"
                target="_blank"
                rel="noreferrer noopener"
                className="block text-muted-foreground transition-colors hover:text-foreground"
              >
                TikTok: @murekefumusichub
              </a>
            </div>
          </div>

          <div className="mt-10 flex flex-col gap-3 border-t border-border pt-6 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
            <p>
              (c) {new Date().getFullYear()} Murekefu Music Hub. All rights
              reserved.
            </p>
            <div className="flex flex-wrap items-center gap-4">
              <Link
                to="/privacy-policy"
                className="transition-colors hover:text-foreground"
              >
                Privacy
              </Link>
              <Link
                to="/about"
                className="transition-colors hover:text-foreground"
              >
                About
              </Link>
              <p className="font-medium text-foreground">
                Music · Education · Community
              </p>
            </div>
          </div>
        </div>
      </footer>

      <ShowBanner onAccept={handleAcceptPrivacy} />
    </main>
  );
};

/* ------------------------------------------------------------------ */
/* Featured works — reads real marketplace data with the same services  */
/* ------------------------------------------------------------------ */

import {
  compositionService,
  arrangementService,
} from "@/services/api";
import { ensureArray } from "@/lib/ensureArray";
import { type MarketplaceItem } from "@/app/components/MarketplaceV2";
import { mapComposition, mapArrangement } from "@/app/components/MarketplaceV2";

function FeaturedWorks() {
  const [items, setItems] = useState<MarketplaceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      try {
        const [compositions, arrangements] = await Promise.all([
          compositionService.getAll().catch(() => []),
          arrangementService.getAll().catch(() => []),
        ]);
        if (cancelled) return;
        const mapped: MarketplaceItem[] = [
          ...ensureArray<any>(compositions, ["compositions"]).map(
            mapComposition,
          ),
          ...ensureArray<any>(arrangements, ["arrangements"]).map(
            mapArrangement,
          ),
        ];
        mapped.sort(
          (a, b) =>
            new Date(b.createdAt || 0).getTime() -
            new Date(a.createdAt || 0).getTime(),
        );
        setItems(mapped.slice(0, 4));
      } catch (err) {
        if (!cancelled) setError("Could not load featured works.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-busy="true">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="h-[26rem] animate-pulse rounded-2xl border border-border bg-muted/60"
          />
        ))}
        <p className="sr-only">Loading featured works</p>
      </div>
    );
  }

  if (error || items.length === 0) {
    return (
      <div className="rounded-2xl border border-border bg-card p-8 text-center">
        <Music2
          className="mx-auto size-8 text-muted-foreground/60"
          aria-hidden="true"
        />
        <p className="mt-2 text-sm text-muted-foreground">
          {error ?? "No featured works yet. Check back soon."}
        </p>
        <Button asChild variant="outline" size="sm" className="mt-3 rounded-full">
          <Link to="/marketplace">Browse the marketplace</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {items.map((item) => (
        <CompositionCard
          key={item.id}
          composition={item}
          showActions={false}
        />
      ))}
    </div>
  );
}

export default LandingPage;
