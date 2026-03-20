'use client';

import { PlayCircle, BookOpen, Bot } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Button } from '@/components/ui/button';

export function NavLinks() {
  const pathname = usePathname();
  
  const isActive = (path: string) => {
    if (path === '/docs') return pathname.startsWith('/docs');
    return pathname === path;
  };

  const navItems = [
    { href: '/launch-agent', label: 'Launch Agent', icon: Bot, beta: true },
    { href: '/demo', label: 'Live Demo', icon: PlayCircle },
    { href: '/docs', label: 'Get Started', icon: BookOpen },
  ];

  return (
    <>
      {navItems.map((item) => {
        const Icon = item.icon;
        const active = isActive(item.href);
        return (
          <Link key={item.href} href={item.href}>
            <Button
              variant="ghost"
              size="sm"
              className={`
                relative px-4 py-2 font-medium transition-colors
                ${active 
                  ? 'text-white-900 bg-pink-400/20 hover:bg-pink-400/30 hover:text-white-900' 
                  : 'text-white-600 hover:text-white-900 hover:bg-pink-400/30'
                }
              `}
            >
              <Icon className="w-4 h-4 mr-1" />
              <span className="flex items-center gap-2">
                {item.label}
                {item.beta && (
                  <span className="inline-flex items-center rounded-full bg-pink-600 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white-600">
                    Coming Soon
                  </span>
                )}
              </span>
            </Button>
          </Link>
        );
      })}
    </>
  );
}
