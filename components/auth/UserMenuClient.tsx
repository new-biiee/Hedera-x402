'use client';

import { signOut } from 'next-auth/react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { LogOut, User, ChevronDown, PlayCircle } from 'lucide-react';
import { useState, useRef, useEffect } from 'react';
import { LoginModal } from './LoginModal';
import type { Session } from 'next-auth';

interface UserMenuClientProps {
  session: Session | null;
}

export function UserMenuClient({ session }: UserMenuClientProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  if (!session) {
    return (
      <>
        <Button 
          variant="outline" 
          size="sm" 
          className="border-pink-300 text-pink-300 hover:bg-pink-300/10 hover:text-pink-300"
          onClick={() => setLoginModalOpen(true)}
        >
          Sign In
        </Button>
        <LoginModal open={loginModalOpen} onOpenChange={setLoginModalOpen} />
      </>
    );
  }

  return (
    <div className="relative" ref={menuRef}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2 px-3 py-1.5 rounded-md bg-pink-400/30 hover:bg-pink-300/30 transition-colors text-white-100"
      >
        {session.user?.image ? (
          <img
            src={session.user.image}
            alt={session.user.name || 'User'}
            className="w-7 h-7 rounded-full"
          />
        ) : (
          <div className="w-7 h-7 rounded-full bg-white-900 flex items-center justify-center text-white-100 text-sm font-medium">
            {session.user?.name?.charAt(0) || 'U'}
          </div>
        )}
        <span className="text-sm font-medium text-white-900 hidden sm:inline">
          {session.user?.name?.split(' ')[0] || 'User'}
        </span>
        <ChevronDown className="w-4 h-4 text-zinc-500" />
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-72 rounded-xl shadow-lg bg-zinc-900 border border-pink-200/30 rounded-xl py-2 z-50">
          <div className="px-4 py-3 border-b border-zinc-100">
            <div className="flex items-center gap-3">
              {session.user?.image ? (
                <img
                  src={session.user.image}
                  alt={session.user.name || 'User'}
                  className="w-10 h-10 rounded-full"
                />
              ) : (
                <div className="w-10 h-10 rounded-full bg-zinc-900 flex items-center justify-center text-white font-medium">
                  {session.user?.name?.charAt(0) || 'U'}
                </div>
              )}
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-white-900 truncate">
                  {session.user?.name || 'User'}
                </p>
                <p className="text-xs text-zinc-400 truncate">
                  {session.user?.email}
                </p>
              </div>
            </div>
          </div>

          <div className="px-2 py-2">
            <Link
              href="/demo"
              onClick={() => setIsOpen(false)}
              className="flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-pink-300/10 transition-colors"
            >
              <PlayCircle className="w-4 h-4 text-white-500" />
              <span className="text-sm text-white-700">Live Demo</span>
            </Link>
            <button
              onClick={() => signOut({ callbackUrl: '/' })}
              className="w-full flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-red-300/20 transition-colors text-red-600 hover:text-red-100"
            >
              <LogOut className="w-4 h-4" />
              <span className="text-sm">Sign Out</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

