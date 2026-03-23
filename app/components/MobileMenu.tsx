"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Github,
  Package,
  PlayCircle,
  BookOpen,
  Bot,
  Menu,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";

export function MobileMenu() {
  const [isOpen, setIsOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    setIsOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [isOpen]);

  const isActive = (path: string) => {
    if (path === "/docs") return pathname.startsWith("/docs");
    return pathname === path;
  };

  const navItems = [
    { href: "/launch-agent", label: "Launch Agent", icon: Bot, beta: true },
    { href: "/demo", label: "Live Demo", icon: PlayCircle },
    { href: "/docs", label: "Get Started", icon: BookOpen },
  ];

  return (
    <>
      {/* Mobile menu button */}
      <button
        aria-label="Toggle menu"
        aria-expanded={isOpen}
        className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg text-purple-200 hover:text-white hover:bg-purple-900/20 transition-colors"
        onClick={() => setIsOpen(!isOpen)}
      >
        {isOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
      </button>

      {/* Overlay */}
      {isOpen && (
        <div
          className="md:hidden fixed inset-0 bg-black/50 z-40"
          onClick={() => setIsOpen(false)}
        />
      )}

      {/* Mobile menu panel */}
      <div
        className={`md:hidden fixed top-0 right-0 bottom-0 w-[280px] h-full bg-black/95 border-l border-purple-900/40 z-50 transform transition-transform overflow-y-auto ${isOpen ? "translate-x-0" : "translate-x-full"}`}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-purple-900/30">
          <span className="font-semibold text-white">Menu</span>
          <button
            onClick={() => setIsOpen(false)}
            className="w-10 h-10 rounded-lg flex items-center justify-center text-purple-200 hover:text-white hover:bg-purple-900/20 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation */}
        <nav className="p-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`
                  flex items-center gap-3 p-3 rounded-lg transition-colors
                  ${
                    active
                      ? "bg-pink-400/20 text-white"
                      : "text-purple-200 hover:bg-pink-400/20 hover:text-white"
                  }
                `}
              >
                <Icon className="w-5 h-5" />
                <span className="font-medium flex items-center gap-2">
                  {item.label}
                  {item.beta && (
                    <span className="inline-flex items-center rounded-full bg-pink-600 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
                      Coming Soon
                    </span>
                  )}
                </span>
              </Link>
            );
          })}
        </nav>

        {/* Divider */}
        <div className="px-4">
          <div className="h-px bg-purple-900/30" />
        </div>

        {/* External links */}
        <div className="p-4 space-y-1">
          <p className="text-xs font-medium text-purple-200/70 uppercase tracking-wide px-3 mb-2">
            Resources
          </p>
          <a
            href="https://github.com/new-biiee/Hedera-x402"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-3 p-3 rounded-lg text-purple-200 hover:bg-pink-400/20 hover:text-white transition-colors"
          >
            <Github className="w-5 h-5" />
            <span className="font-medium">GitHub</span>
          </a>
          <a
            href="https://www.npmjs.com/package/hedera-x402"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-3 p-3 rounded-lg text-purple-200 hover:bg-pink-400/20 hover:text-white transition-colors"
          >
            <Package className="w-5 h-5" />
            <span className="font-medium">NPM Package</span>
          </a>
        </div>

        {/* Footer CTA */}
        <div className="sticky bottom-0 left-0 right-0 p-4 border-t border-purple-900/30 bg-black/95">
          <Link href="/demo">
            <Button className="w-full bg-pink-500 hover:bg-pink-400 text-white font-medium h-11 rounded-lg">
              Try Live Demo
            </Button>
          </Link>
        </div>
      </div>
    </>
  );
}
