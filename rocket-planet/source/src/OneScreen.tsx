import type { CSSProperties, ReactNode } from "react";

/**
 * One fixed phone screen: the whole game fits in 100dvh with no page
 * scroll. `dvh` tracks mobile Safari's collapsing toolbar, and the
 * safe-area insets keep content clear of the notch and the home
 * indicator when the page is opened full-screen / from the home screen.
 * `Fill` marks the flexible middle region (design grid / flight view)
 * that absorbs whatever height the fixed rows leave over.
 */
function Fill({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className={`flex min-h-0 flex-1 flex-col ${className ?? ""}`}>{children}</div>
  );
}

export function OneScreen({
  maxWidth = "34rem",
  className,
  children,
}: {
  maxWidth?: string;
  className?: string;
  children: ReactNode;
}) {
  const style: CSSProperties = {
    maxWidth,
    height: "100dvh",
    paddingTop: "env(safe-area-inset-top)",
    paddingBottom: "env(safe-area-inset-bottom)",
    paddingLeft: "env(safe-area-inset-left)",
    paddingRight: "env(safe-area-inset-right)",
  };
  return (
    <div
      className={`relative mx-auto flex w-full flex-col overflow-hidden ${className ?? ""}`}
      style={style}
    >
      {children}
    </div>
  );
}
OneScreen.Fill = Fill;
