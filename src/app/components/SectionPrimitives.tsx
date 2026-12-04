import { Link, type LinkProps } from "react-router-dom";
import { cn } from "@/app/components/ui/utils";

/**
 * Hero / section primitives shared by the marketing pages.
 * Kept dependency-free so every surface reads as one system.
 */

export function SectionShell({
  id,
  className,
  children,
  as: Tag = "section",
}: {
  id?: string;
  className?: string;
  children: React.ReactNode;
  as?: React.ElementType;
}) {
  return (
    <Tag
      id={id}
      className={cn("section-shell scroll-mt-24", className)}
      {...({ children } as any)}
    />
  );
}

export function SectionHeading({
  kicker,
  title,
  copy,
  action,
  align = "left",
  id,
}: {
  kicker?: string;
  title: React.ReactNode;
  copy?: React.ReactNode;
  action?: React.ReactNode;
  align?: "left" | "center";
  id?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between",
        align === "center" && "items-center text-center",
      )}
    >
      <div className={cn("max-w-2xl space-y-3", align === "center" && "mx-auto")}>
        {kicker ? (
          <span className="soft-kicker">{kicker}</span>
        ) : null}
        <h2
          id={id}
          className="section-title text-balance"
        >
          {title}
        </h2>
        {copy ? (
          <p className="section-copy text-balance">{copy}</p>
        ) : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

export function ChipLink({
  to,
  children,
  className,
  ...props
}: LinkProps & { className?: string; children: React.ReactNode }) {
  return (
    <Link
      to={to}
      className={cn(
        "inline-flex h-10 items-center justify-center gap-2 rounded-full border border-border bg-background/80 px-4 text-sm font-semibold text-foreground shadow-[0_1px_2px_rgba(20,43,59,0.05)] transition-colors hover:border-brand hover:bg-brand-soft hover:text-brand-strong",
        className,
      )}
      {...props}
    >
      {children}
    </Link>
  );
}

export function PrimaryLink({
  to,
  children,
  className,
  ...props
}: LinkProps & { className?: string; children: React.ReactNode }) {
  return (
    <Link
      to={to}
      className={cn(
        "inline-flex h-10 items-center justify-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-[0_14px_24px_-18px_rgba(22,134,106,0.9)] transition-colors hover:bg-primary-hover",
        className,
      )}
      {...props}
    >
      {children}
    </Link>
  );
}

export function PremiumBar({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex items-center gap-2 rounded-lg border border-premium/30 bg-premium/10 px-3 py-2 text-xs font-medium text-premium",
        className,
      )}
    >
      {children}
    </div>
  );
}