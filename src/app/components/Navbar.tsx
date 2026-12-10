import { useEffect, useMemo, useState } from "react";
import { navbarService } from "@/services/navbarService";
import {
  buildProfileImageSrcSet,
  getOptimizedProfileImageUrl,
} from "@/services/profileImageService";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { useLearnerStatus } from "@/hooks/useLearnerStatus";
import { CartItem } from "@/app/types";
import { formatKesAmount } from "@/lib/currency";
import { toast } from "sonner";
import { ensureArray } from "@/lib/ensureArray";
import { buildLoginPath, persistPostLoginRedirect } from "@/lib/authRedirect";
import { MESSENGER_INBOX_UPDATED_EVENT } from "@/lib/messengerEvents";

import {
  Bell,
  CalendarDays,
  ChevronDown,
  CircleHelp,
  Compass,
  GraduationCap,
  LayoutDashboard,
  LibraryBig,
  LogOut,
  Menu,
  Music2,
  Settings,
  ShoppingBag,
  Sparkles,
  Sun,
  Moon,
  UserRound,
  X,
} from "lucide-react";

import { Button } from "@/app/components/ui/button";
import { Badge } from "@/app/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/app/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/app/components/ui/sheet";

import systemLogo from "./images/system-logo-cutout.png";

interface NavbarProps {
  cart?: CartItem[];
  onRemoveFromCart?: (compositionId: string) => void;
}

interface NavItem {
  label: string;
  path: string;
  icon: typeof Compass;
  description?: string;
}

interface DashboardLink {
  label: string;
  path: string;
  icon: typeof LayoutDashboard;
}

const MARKETPLACE_NAV: NavItem[] = [
  {
    label: "Compositions",
    path: "/marketplace/compositions",
    icon: Music2,
    description: "Original choral works",
  },
  {
    label: "Arrangements",
    path: "/marketplace/arrangements",
    icon: LibraryBig,
    description: "Choir and ensemble versions",
  },
  {
    label: "Marketplace",
    path: "/marketplace",
    icon: ShoppingBag,
    description: "Browse everything",
  },
];

const INFO_NAV: NavItem[] = [
  {
    label: "Learn",
    path: "/enroll",
    icon: GraduationCap,
    description: "Enrol in a music course",
  },
  {
    label: "About",
    path: "/about",
    icon: CircleHelp,
    description: "Who we are",
  },
  {
    label: "Help",
    path: "/help",
    icon: CircleHelp,
    description: "Guides and manuals",
  },
  {
    label: "Contact",
    path: "/contact",
    icon: CircleHelp,
    description: "Reach the team",
  },
];

const isActivePath = (pathname: string, target: string) => {
  if (pathname === target) return true;
  if (target === "/marketplace") {
    return pathname.startsWith("/marketplace/");
  }
  return false;
};

export function Navbar({ cart = [] }: NavbarProps) {
  const { appUser, signOut } = useAuth();
  const { hasLearnerAccess } = useLearnerStatus();
  const { mode, setMode } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();

  const isDarkMode = mode === "dark";
  const roles = appUser?.roles || [];
  const isAuthenticated = Boolean(appUser?.id);

  const [notifications, setNotifications] = useState<any[]>([]);
  const [messengerUnreadCount, setMessengerUnreadCount] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);

  const NOTIF_POLL_INTERVAL = 15000;

  const dashboardPaths = useMemo(() => {
    const dashboards: DashboardLink[] = [];

    if (roles.includes("admin"))
      dashboards.push({
        label: "Admin Console",
        path: "/admin",
        icon: LayoutDashboard,
      });

    if (hasLearnerAccess)
      dashboards.push({
        label: "Learner Dashboard",
        path: "/learner",
        icon: GraduationCap,
      });

    if (roles.includes("composer")) {
      dashboards.push({
        label: "My Arrangements",
        path: "/composer?tab=arrangements",
        icon: LibraryBig,
      });
      dashboards.push({
        label: "My Compositions",
        path: "/composer?tab=compositions",
        icon: Music2,
      });
    }

    if (roles.includes("buyer"))
      dashboards.push({
        label: "My Library",
        path: "/buyer",
        icon: LibraryBig,
      });

    return dashboards;
  }, [roles, hasLearnerAccess]);

  // Single source of truth for nav highlighting: ignore query/hash.
  const pathname = location.pathname;

  useEffect(() => {
    setMenuOpen(false);
    setInfoOpen(false);
  }, [pathname]);

  useEffect(() => {
    let timer: any;

    async function fetchNotifications() {
      if (!isAuthenticated) return;

      try {
        const result = await navbarService.fetchNotifications({});
        setNotifications(ensureArray(result?.notificationItems));
        setMessengerUnreadCount(result?.messengerUnreadCount || 0);
      } catch (err) {
        console.warn(err);
      }

      timer = setTimeout(fetchNotifications, NOTIF_POLL_INTERVAL);
    }

    fetchNotifications();
    return () => clearTimeout(timer);
  }, [isAuthenticated]);

  const toggleTheme = () => setMode(isDarkMode ? "light" : "dark");

  const avatarUrl = appUser?.avatar_url;
  const optimizedAvatar = getOptimizedProfileImageUrl(avatarUrl);
  const avatarSrcSet = buildProfileImageSrcSet(avatarUrl);

  const cartCount = cart.reduce((sum, item) => sum + (item.quantity || 1), 0);

  const goSignIn = () => {
    persistPostLoginRedirect({
      nextPath: `${pathname}${location.search}${location.hash}`,
    });
    navigate(buildLoginPath({ nextPath: pathname }));
  };

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/85">
      <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between gap-3">
          {/* ---------------- LOGO ---------------- */}
          <Link
            to="/"
            className="flex min-w-0 items-center gap-2.5 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            aria-label="Murekefu Music Hub home"
          >
            <span className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-brand text-primary-foreground">
              <img src={systemLogo} alt="" className="size-full object-contain" />
            </span>
            <span className="flex min-w-0 flex-col leading-tight">
              <span className="truncate text-[15px] font-bold tracking-tight text-foreground sm:text-base">
                Murekefu Music Hub
              </span>
              <span className="hidden truncate text-[11px] font-medium text-muted-foreground sm:block">
                Choral marketplace &amp; academy
              </span>
            </span>
          </Link>

          {/* ---------------- DESKTOP NAV ---------------- */}
          <nav className="hidden items-center gap-1 lg:flex" aria-label="Primary">
            <Link
              to="/"
              aria-current={pathname === "/" ? "page" : undefined}
              className={`rounded-full px-3.5 py-2 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${
                pathname === "/"
                  ? "bg-accent text-brand-strong"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
            >
              Home
            </Link>

            {/* Marketplace dropdown */}
            <DropdownMenu open={infoOpen} onOpenChange={setInfoOpen}>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className={`inline-flex items-center gap-1 rounded-full px-3.5 py-2 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${
                    MARKETPLACE_NAV.some((item) => isActivePath(pathname, item.path))
                      ? "bg-accent text-brand-strong"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  }`}
                >
                  Market
                  <ChevronDown className="size-3.5" aria-hidden="true" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-64">
                <DropdownMenuLabel>Choral marketplace</DropdownMenuLabel>
                {MARKETPLACE_NAV.map((item) => {
                  const Icon = item.icon;
                  return (
                    <DropdownMenuItem
                      key={item.path}
                      asChild
                      className="gap-2 py-2"
                    >
                      <Link
                        to={item.path}
                        aria-current={
                          isActivePath(pathname, item.path) ? "page" : undefined
                        }
                      >
                        <Icon className="size-4" aria-hidden="true" />
                        <span className="flex flex-col items-start leading-tight">
                          <span>{item.label}</span>
                          <span className="text-xs font-normal text-muted-foreground">
                            {item.description}
                          </span>
                        </span>
                      </Link>
                    </DropdownMenuItem>
                  );
                })}
              </DropdownMenuContent>
            </DropdownMenu>

            {/* Info dropdown */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="rounded-full px-3.5 py-2 text-sm font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  Learn &amp; More
                  <ChevronDown className="ml-1 size-3.5" aria-hidden="true" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-64">
                <DropdownMenuLabel>Academy &amp; information</DropdownMenuLabel>
                {INFO_NAV.map((item) => {
                  const Icon = item.icon;
                  return (
                    <DropdownMenuItem key={item.path} asChild className="gap-2 py-2">
                      <Link
                        to={item.path}
                        aria-current={
                          pathname === item.path ? "page" : undefined
                        }
                      >
                        <Icon className="size-4" aria-hidden="true" />
                        <span className="flex flex-col items-start leading-tight">
                          <span>{item.label}</span>
                          <span className="text-xs font-normal text-muted-foreground">
                            {item.description}
                          </span>
                        </span>
                      </Link>
                    </DropdownMenuItem>
                  );
                })}
                {isAuthenticated ? (
                  <>
                    <DropdownMenuSeparator />
                    {dashboardPaths.map((item) => {
                      const Icon = item.icon;
                      return (
                        <DropdownMenuItem key={item.path} asChild>
                          <Link to={item.path}>
                            <Icon className="size-4" aria-hidden="true" />
                            {item.label}
                          </Link>
                        </DropdownMenuItem>
                      );
                    })}
                  </>
                ) : null}
              </DropdownMenuContent>
            </DropdownMenu>

            {/* CTA */}
            <div className="ml-1 hidden items-center gap-2 lg:flex">
              {isAuthenticated ? (
                <Button
                  asChild
                  variant="ghost"
                  className="h-10 rounded-full"
                >
                  <Link to="/composer">
                    <Sparkles className="size-4" aria-hidden="true" />
                    Composer Studio
                  </Link>
                </Button>
              ) : (
                <Button asChild className="h-10 rounded-full">
                  <Link to="/login">
                    <GraduationCap className="size-4" aria-hidden="true" />
                    Join Now
                  </Link>
                </Button>
              )}
            </div>
          </nav>

          {/* ---------------- RIGHT SIDE ---------------- */}
          <div className="flex items-center gap-1.5">
            {/* Cart */}
            <Button
              asChild
              variant="ghost"
              size="icon"
              className="relative hidden h-10 w-10 rounded-full sm:inline-flex"
              aria-label={`Cart, ${cartCount} items`}
            >
              <Link to="/checkout">
                <ShoppingBag className="size-4" aria-hidden="true" />
                {cartCount > 0 ? (
                                  <span className="absolute -right-0.5 -top-0.5 flex size-4 items-center justify-center rounded-full bg-brand text-[9px] font-bold text-primary-foreground">
                                    {cartCount}
                                  </span>
                                ) : null}
            </Link>
            </Button>

            {/* Theme */}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-10 w-10 rounded-full"
              onClick={toggleTheme}
              aria-label={
                isDarkMode ? "Switch to light theme" : "Switch to dark theme"
              }
              aria-pressed={isDarkMode}
            >
              {isDarkMode ? (
                <Sun className="size-4" aria-hidden="true" />
              ) : (
                <Moon className="size-4" aria-hidden="true" />
              )}
            </Button>

            {/* Messenger */}
            {isAuthenticated ? (
              <Button
                asChild
                variant="ghost"
                size="icon"
                className="relative h-10 w-10 rounded-full"
                aria-label={
                  messengerUnreadCount > 0
                    ? `Messages, ${messengerUnreadCount} unread`
                    : "Messages"
                }
              >
                <Link to="/messenger">
                  <span className="sr-only">Messages</span>
                  <Bell className="size-4" aria-hidden="true" />
                  {messengerUnreadCount > 0 ? (
                    <span className="absolute right-1 top-1 flex size-4 items-center justify-center rounded-full bg-destructive text-[9px] font-bold text-white">
                      {messengerUnreadCount > 9 ? "9+" : messengerUnreadCount}
                    </span>
                  ) : null}
                </Link>
              </Button>
            ) : null}

            {/* Notifications */}
            {isAuthenticated ? (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="relative h-10 w-10 rounded-full"
                aria-label={
                  notifications.length > 0
                    ? `Notifications, ${notifications.length} new`
                    : "Notifications"
                }
              >
                <Bell className="size-4" aria-hidden="true" />
                {notifications.length > 0 ? (
                  <span className="absolute right-1.5 top-1.5 size-2 rounded-full bg-premium ring-2 ring-background" />
                ) : null}
              </Button>
            ) : null}

            {/* User menu */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="h-10 w-10 rounded-full"
                  aria-label="Account menu"
                >
                  {optimizedAvatar ? (
                    <img
                      src={optimizedAvatar}
                      srcSet={avatarSrcSet}
                      alt=""
                      className="size-7 rounded-full object-cover"
                    />
                  ) : (
                    <UserRound className="size-4" aria-hidden="true" />
                  )}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="flex flex-col gap-0.5 py-2">
                  <span className="text-sm font-semibold">
                    {appUser?.display_name || appUser?.email || "Murekefu account"}
                  </span>
                  <span className="text-xs font-normal text-muted-foreground">
                    {appUser?.email || "Signed in"}
                  </span>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />

                {dashboardPaths.map((item) => {
                  const Icon = item.icon;
                  return (
                    <DropdownMenuItem key={item.path} asChild>
                      <Link to={item.path}>
                        <Icon className="size-4" aria-hidden="true" />
                        {item.label}
                      </Link>
                    </DropdownMenuItem>
                  );
                })}

                <DropdownMenuItem asChild>
                  <Link to="/manage-account">
                    <Settings className="size-4" aria-hidden="true" />
                    Manage Account
                  </Link>
                </DropdownMenuItem>

                {!isAuthenticated ? (
                  <DropdownMenuItem onClick={goSignIn}>
                    <UserRound className="size-4" aria-hidden="true" />
                    Sign In
                  </DropdownMenuItem>
                ) : (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={signOut}>
                      <LogOut className="size-4" aria-hidden="true" />
                      Logout
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>

            {/* Mobile menu */}
            <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
              <SheetTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-10 w-10 rounded-full lg:hidden"
                  aria-label="Open menu"
                  aria-expanded={menuOpen}
                >
                  {menuOpen ? (
                    <X className="size-4" aria-hidden="true" />
                  ) : (
                    <Menu className="size-4" aria-hidden="true" />
                  )}
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="w-[min(92vw,22rem)] overflow-y-auto">
                <SheetHeader className="text-left">
                  <SheetTitle className="flex items-center gap-2 text-foreground">
                    <span className="flex size-8 items-center justify-center rounded-full bg-brand text-primary-foreground">
                      <Music2 className="size-4" aria-hidden="true" />
                    </span>
                    Murekefu Music Hub
                  </SheetTitle>
                  <SheetDescription>
                    Marketplace, academy and your account.
                  </SheetDescription>
                </SheetHeader>

                <div className="mt-4 space-y-6">
                  <nav className="space-y-1" aria-label="Mobile primary">
                    <Link
                      to="/"
                      onClick={() => setMenuOpen(false)}
                      aria-current={pathname === "/" ? "page" : undefined}
                      className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold transition-colors ${
                        pathname === "/"
                          ? "bg-accent text-brand-strong"
                          : "text-foreground hover:bg-muted"
                      }`}
                    >
                      Home
                    </Link>
                    {MARKETPLACE_NAV.map((item) => {
                      const Icon = item.icon;
                      return (
                        <Link
                          key={item.path}
                          to={item.path}
                          onClick={() => setMenuOpen(false)}
                          aria-current={
                            isActivePath(pathname, item.path)
                              ? "page"
                              : undefined
                          }
                          className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                            isActivePath(pathname, item.path)
                              ? "bg-accent text-brand-strong"
                              : "text-foreground hover:bg-muted"
                          }`}
                        >
                          <Icon className="size-4" aria-hidden="true" />
                          {item.label}
                        </Link>
                      );
                    })}
                    {INFO_NAV.map((item) => {
                      const Icon = item.icon;
                      return (
                        <Link
                          key={item.path}
                          to={item.path}
                          onClick={() => setMenuOpen(false)}
                          aria-current={
                            pathname === item.path ? "page" : undefined
                          }
                          className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                            pathname === item.path
                              ? "bg-accent text-brand-strong"
                              : "text-foreground hover:bg-muted"
                          }`}
                        >
                          <Icon className="size-4" aria-hidden="true" />
                          {item.label}
                        </Link>
                      );
                    })}
                  </nav>

                  <div className="border-t border-border pt-4">
                    <p className="px-3 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                      Your account
                    </p>
                    <div className="mt-2 space-y-1">
                      {isAuthenticated ? (
                        <>
                          {dashboardPaths.map((item) => {
                            const Icon = item.icon;
                            return (
                              <Link
                                key={item.path}
                                to={item.path}
                                onClick={() => setMenuOpen(false)}
                                className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-foreground transition-colors hover:bg-muted"
                              >
                                <Icon className="size-4" aria-hidden="true" />
                                {item.label}
                              </Link>
                            );
                          })}
                          <Link
                            to="/manage-account"
                            onClick={() => setMenuOpen(false)}
                            className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-foreground transition-colors hover:bg-muted"
                          >
                            <Settings className="size-4" aria-hidden="true" />
                            Manage Account
                          </Link>
                          <button
                            type="button"
                            onClick={() => {
                              setMenuOpen(false);
                              void signOut();
                            }}
                            className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm text-destructive transition-colors hover:bg-destructive/10"
                          >
                            <LogOut className="size-4" aria-hidden="true" />
                            Logout
                          </button>
                        </>
                      ) : (
                        <>
                          <Link
                            to="/login"
                            onClick={() => setMenuOpen(false)}
                            className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-foreground transition-colors hover:bg-muted"
                          >
                            <UserRound className="size-4" aria-hidden="true" />
                            Sign In
                          </Link>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col gap-2 border-t border-border pt-4">
                    <Button
                      type="button"
                      variant="outline"
                      className="h-11 w-full rounded-full"
                      onClick={toggleTheme}
                    >
                      {isDarkMode ? (
                        <Sun className="size-4" aria-hidden="true" />
                      ) : (
                        <Moon className="size-4" aria-hidden="true" />
                      )}
                      {isDarkMode ? "Light theme" : "Dark theme"}
                    </Button>
                    <Button asChild className="h-11 w-full rounded-full">
                      <Link
                        to={isAuthenticated ? "/composer" : "/login"}
                        onClick={() => setMenuOpen(false)}
                      >
                        <GraduationCap className="size-4" aria-hidden="true" />
                        {isAuthenticated ? "Composer Studio" : "Join Now"}
                      </Link>
                    </Button>
                  </div>

                  {isAuthenticated && cartCount > 0 ? (
                    <Link
                      to="/checkout"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center justify-between rounded-lg border border-border px-3 py-2.5 text-sm font-semibold text-foreground"
                    >
                      <span className="flex items-center gap-2">
                        <ShoppingBag className="size-4" aria-hidden="true" />
                        Checkout
                      </span>
                      <span className="text-brand">
                        {formatKesAmount(cartCount)}
                      </span>
                    </Link>
                  ) : null}
                </div>
              </SheetContent>
            </Sheet>
          </div>
        </div>
      </div>
    </header>
  );
}

export default Navbar;