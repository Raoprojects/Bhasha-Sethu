"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  FilePlus2,
  FolderOpen,
  Sparkles,
  Settings,
  Menu,
  X,
  Languages,
} from "lucide-react";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/transcribe", label: "New Transcription", icon: FilePlus2 },
  { href: "/library", label: "My Library", icon: FolderOpen },
  { href: "/assistant", label: "Learning Assistant", icon: Sparkles },
  { href: "/settings", label: "Settings", icon: Settings },
];

function SidebarContent({
  pathname,
  onCloseMobile,
}: {
  pathname: string;
  onCloseMobile: () => void;
}) {
  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    return pathname.startsWith(href);
  };

  return (
    <div className="flex h-full flex-col justify-between bg-white/95 backdrop-blur-md border-r border-slate-200/80">
      <div>
        <div className="flex items-center justify-between px-5 py-5 border-b border-slate-100">
          <Link
            href="/"
            onClick={onCloseMobile}
            className="flex items-center gap-3 min-w-0 group"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 via-indigo-600 to-violet-600 text-white shadow-sm shadow-indigo-600/25 ring-2 ring-indigo-50 transition-transform group-hover:scale-105">
              <Languages className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold tracking-tight text-slate-900 truncate">
                Bhasha Sethu
              </p>
              <p className="text-[11px] font-medium text-slate-500 truncate">
                Learn Without Barriers
              </p>
            </div>
          </Link>
          <button
            type="button"
            onClick={onCloseMobile}
            className="lg:hidden rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="px-3 py-4 space-y-1" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onCloseMobile}
                className={cn(
                  "relative flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all",
                  active
                    ? "bg-gradient-to-r from-blue-50 to-indigo-50/70 text-blue-700 shadow-2xs ring-1 ring-blue-100"
                    : "text-slate-600 hover:bg-slate-100/80 hover:text-slate-900"
                )}
              >
                {active && (
                  <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-blue-600" />
                )}
                <Icon
                  className={cn(
                    "h-4 w-4 shrink-0 transition-colors",
                    active ? "text-blue-600" : "text-slate-400"
                  )}
                />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="p-4 border-t border-slate-100">
        <div className="rounded-xl bg-gradient-to-br from-slate-50 to-indigo-50/50 border border-slate-200/80 p-3.5 space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-800">
              8 Regional Languages
            </p>
            <span className="inline-flex h-2 w-2 rounded-full bg-emerald-500" title="Active" />
          </div>
          <div className="flex flex-wrap gap-1">
            {["ಕನ್ನಡ", "हिन्दी", "தமிழ்", "తెలుగు", "മലയാളം", "मराठी", "বাংলা"].map(
              (script) => (
                <span
                  key={script}
                  className="rounded-md bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-600 border border-slate-200/80"
                >
                  {script}
                </span>
              )
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="min-h-screen flex">
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-64">
        <SidebarContent
          pathname={pathname}
          onCloseMobile={() => setMobileOpen(false)}
        />
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[80vw] h-full">
            <SidebarContent
              pathname={pathname}
              onCloseMobile={() => setMobileOpen(false)}
            />
          </aside>
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-64">
        {/* Mobile Header */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-slate-200 bg-white px-4 lg:hidden">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
            aria-label="Open navigation"
          >
            <Menu className="h-5 w-5" />
            <span className="text-sm font-semibold text-slate-900">
              Bhasha Sethu
            </span>
          </button>
          <Link
            href="/transcribe"
            className="inline-flex h-8 items-center rounded-lg bg-blue-600 px-3 text-xs font-medium text-white hover:bg-blue-700"
          >
            New Transcription
          </Link>
        </header>

        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
