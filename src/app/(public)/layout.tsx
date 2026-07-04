import Link from "next/link";
import { getActivePublicEvent } from "@/server/event/queries";
import { PublicBottomNav } from "@/components/public/PublicBottomNav";

export default async function PublicLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const event = await getActivePublicEvent();
  const title = event?.title ?? "Awards Voting";

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/80 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3.5">
          <Link
            href="/"
            className="flex min-w-0 items-center gap-2 text-base font-bold text-slate-900"
          >
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brand-600 text-sm text-white">
              ★
            </span>
            <span className="truncate">{title}</span>
          </Link>
          {/* Desktop links — mobile uses the bottom tab bar instead. */}
          <nav className="hidden shrink-0 items-center gap-1 text-sm font-medium text-slate-600 sm:flex">
            <Link
              href="/categories"
              className="rounded-md px-3 py-1.5 hover:bg-slate-100 hover:text-slate-900"
            >
              Categories
            </Link>
            <Link
              href="/leaderboard"
              className="rounded-md px-3 py-1.5 hover:bg-slate-100 hover:text-slate-900"
            >
              Leaderboard
            </Link>
          </nav>
        </div>
      </header>

      {/* pb-24 on mobile clears the fixed bottom tab bar. */}
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-24 pt-8 sm:pb-10 sm:pt-10">
        {children}
      </main>

      <footer className="border-t border-slate-200 bg-white pb-20 sm:pb-0">
        <div className="mx-auto flex max-w-5xl flex-col items-center gap-1.5 px-4 py-8 text-center">
          <p className="text-sm font-semibold text-slate-700">{title}</p>
          <p className="text-xs text-slate-400">
            © {new Date().getFullYear()} {title}
          </p>
          <p className="text-xs text-slate-400">Created by Martinz</p>
        </div>
      </footer>

      <PublicBottomNav />
    </div>
  );
}
