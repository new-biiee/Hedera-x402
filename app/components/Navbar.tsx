import { Github, Package } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { UserMenu } from '@/components/auth/UserMenu';
import { MobileMenu } from './MobileMenu';
import { NavLinks } from './NavLinks';

export default async function Navbar() {
  return (
    <header className="sticky top-0 left-0 right-0 z-50">
      <div
        className={`border-zinc-200 bg-transparent backdrop-blur-sm`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="h-16 flex items-center gap-1 justify-between">
            <div className="h-16 flex items-center gap-1">
              {/* Logo */}
              <Link
                href="/"
                className="flex items-center gap-1 group"
              >
                <Image
                  src="/logo_white.svg"
                  alt="Hedera x402 Logo"
                  width={45}
                  height={45}
                  priority
                />
                <div className="flex flex-col">
                  <span className="text-lg font-bold tracking-tight text-white leading-none">
                    Hedera x402
                  </span>
                  <span className="text-[10px] font-medium text-purple-200 tracking-wide">
                    Payment Protocol
                  </span>
                </div>
              </Link>

              <div className="w-px h-6 bg-purple-900/30 mx-2" />

              {/* Desktop Navigation */}
              <nav className="hidden md:flex items-center gap-1">
                <NavLinks />
              </nav>
            </div>

            <nav className="hidden md:flex items-center gap-1">
              {/* External Links */}
              <a
                href="https://github.com//Hedera-x402"
                target="_blank"
                rel="noopener noreferrer"
              >
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-purple-200 hover:text-white hover:bg-purple-900/10 px-3"
                >
                  <Github className="w-4 h-4" />
                </Button>
              </a>
              <a
                href="https://www.npmjs.com/package/hedera-x402"
                target="_blank"
                rel="noopener noreferrer"
              >
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-purple-200 hover:text-white hover:bg-purple-900/10 px-3"
                >
                  <Package className="w-4 h-4" />
                </Button>
              </a>

              {/* Divider */}
              <div className="w-px h-6 bg-purple-900/30 mx-2" />

              {/* User menu - server rendered */}
              <UserMenu />
            </nav>

            {/* Mobile menu */}
            <MobileMenu />
          </div>
        </div>
      </div>
    </header>
  );
}
