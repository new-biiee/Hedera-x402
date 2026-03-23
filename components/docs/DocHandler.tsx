'use client';

import { useState, useEffect, useMemo } from 'react';
import {
    ChevronLeft,
    ChevronRight,
    ChevronDown,
    Menu,
    X,
    BookOpen,
    Code2,
    Rocket,
    Zap,
    ArrowUp,
    FileText,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { ScrollArea } from '@/components/ui/scroll-area';
import { DocInterface } from './DocSchema';
import CodeBlockHolder from './CodeBlock';
import { parseMarkdownWithCodeBlocks, convertMarkdownToHTML, getSectionIcon } from "./DocUtility";
import styles from './index.module.css';

interface DocHandlerProps {
    initialContent: string;
    initialDocPath: string;
    docSchema: DocInterface[];
}

const activeDocHeadingList = [
    'Core Concepts',
    'Getting Started',
    'API Reference',
    'Guides',
    'Examples'
];

const QuickLinks = [
    { title: 'Quickstart for Sellers', desc: 'Monetize your APIs in minutes', path: 'getting-started/quickstart-sellers.md', icon: Rocket },
    { title: 'Core Concepts', desc: 'Understand the HTTP 402 protocol', path: 'core-concepts/http-402.md', icon: BookOpen },
    { title: 'API Reference', desc: 'Complete SDK documentation', path: 'api-reference/server-api.md', icon: Code2 },
    { title: 'Examples', desc: 'Real-world implementation patterns', path: 'examples/simple-seller.md', icon: FileText },
];

export default function DocHandler({ initialContent, initialDocPath, docSchema }: DocHandlerProps) {
    const [content] = useState(initialContent);
    const [selectedDoc, setSelectedDoc] = useState(initialDocPath);
    const [tableOfContents, setTableOfContents] = useState<{ id: string; text: string; level: number }[]>([]);
    const [activeDocSections, setActiveDocSections] = useState<Set<string>>(new Set(activeDocHeadingList));
    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
    const [showBackToTop, setShowBackToTop] = useState(false);
    const [activeHeading, setActiveHeading] = useState<string>('');
    const router = useRouter();

    const allDocs = useMemo(() => {
        const docs: Array<{ title: string; path: string }> = [];
        docSchema.forEach(item => {
            if (item.path) docs.push({ title: item.title, path: item.path });
            if (item.children) {
                item.children.forEach(child => {
                    if (child.path) docs.push({ title: child.title, path: child.path });
                });
            }
        });
        return docs;
    }, [docSchema]);

    const currentIndex = allDocs.findIndex(doc => doc.path === selectedDoc);
    const prevDoc = currentIndex > 0 ? allDocs[currentIndex - 1] : null;
    const nextDoc = currentIndex < allDocs.length - 1 ? allDocs[currentIndex + 1] : null;

    useEffect(() => {
        const headings = content.match(/^#{1,3} .+$/gm) || [];
        const toc = headings.map((heading) => {
            const level = heading.match(/^#+/)?.[0].length || 1;
            const text = heading.replace(/^#+\s/, '');
            const id = text.toLowerCase().replace(/[^\w]+/g, '-');
            return { id, text, level };
        });
        setTableOfContents(toc);
    }, [content]);

    useEffect(() => {
        const handleScroll = () => {
            setShowBackToTop(window.scrollY > 400);

            const headings = document.querySelectorAll('h1[id], h2[id], h3[id]');
            let currentActive = '';
            headings.forEach((heading) => {
                const rect = heading.getBoundingClientRect();
                if (rect.top <= 120) {
                    currentActive = heading.id;
                }
            });
            setActiveHeading(currentActive);
        };

        window.addEventListener('scroll', handleScroll);
        return () => window.removeEventListener('scroll', handleScroll);
    }, []);

    const scrollToTop = () => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const navigateToDoc = (docPath: string) => {
        const urlPath = docPath.replace('.md', '');
        router.push(`/docs/${urlPath}`);
        setIsMobileMenuOpen(false);
    };

    const toggleSection = (sectionTitle: string) => {
        setActiveDocSections((prev) => {
            const newSet = new Set(prev);
            if (newSet.has(sectionTitle)) {
                newSet.delete(sectionTitle);
            } else {
                newSet.add(sectionTitle);
            }
            return newSet;
        });
    };

    const renderSidebarItem = (item: DocInterface, level = 0) => {
        const isParent = !!item.children;
        const isLink = !!item.path;
        const isExpanded = activeDocSections.has(item.title);
        const isSelected = selectedDoc === item.path;

        if (isParent) {
            return (
                <div key={item.title} className="mb-1">
                    <button
                        onClick={() => {
                            toggleSection(item.title);
                            if (isLink) navigateToDoc(item.path!);
                        }}
                        className={`
              w-full flex items-center justify-between px-3 py-2 rounded-lg text-left
              transition-colors group
              ${level === 0
                                ? 'font-semibold text-sm text-white-100 hover:bg-pink-500/10 border border-transparent hover:border-pink-200/20'
                                : 'text-sm text-white-200/85 hover:text-white hover:bg-pink-500/10 border border-transparent hover:border-pink-200/20'
                            }
                `}>
                        <div className="flex items-center gap-2">
                            <span className="text-white-300/80 group-hover:text-white-200">
                                {getSectionIcon(item.title)}
                            </span>
                            <span>{item.title}</span>
                        </div>
                        <ChevronDown
                            className={`w-4 h-4 text-white-300/70 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                        />
                    </button>
                    {isExpanded && item.children && (
                        <div className="mt-1 ml-3 pl-3 border-l border-pink-200/20 space-y-0.5">
                            {item.children.map((child) => renderSidebarItem(child, level + 1))}
                        </div>
                    )}
                </div>
            );
        }

        if (isLink) {
            return (
                <div key={item.path} className="relative">
                    {level > 0 && (
                        <span className="absolute left-1 top-1/2 -translate-y-1/2 w-px h-6 bg-pink-200 shadow-[0_0_8px_rgba(244,114,182,0.6)]" />
                    )}
                    <button
                        onClick={() => navigateToDoc(item.path!)}
                        className={`
              w-full text-left px-3 py-2 rounded-lg text-sm transition-colors
              ${level > 0 ? 'pl-5' : ''}
              ${isSelected
                                ? 'bg-pink-500/20 text-white font-medium border border-pink-200/30'
                                : 'text-white-200/85 hover:text-white hover:bg-pink-500/10 border border-transparent hover:border-pink-200/20'
                            }
            `}>
                        {item.title}
                    </button>
                </div>
            );
        }
        return null;
    };

    const getBreadcrumbs = () => {
        const breadcrumbs: Array<{ title: string; path?: string }> = [
            { title: 'Docs', path: 'README.md' }
        ];

        for (const section of docSchema) {
            if (section.path === selectedDoc) {
                breadcrumbs.push({ title: section.title });
                break;
            }
            if (section.children) {
                const child = section.children.find(c => c.path === selectedDoc);
                if (child) {
                    breadcrumbs.push({ title: section.title });
                    breadcrumbs.push({ title: child.title });
                    break;
                }
            }
        }

        return breadcrumbs;
    };

    const isWelcomePage = selectedDoc === 'README.md';

    return (
        <div className="min-h-screen bg-[#0a0710] pt-16 docs-page text-white-100">
            {/* Mobile Menu Toggle */}
            <button
                onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
                className="fixed top-20 left-4 z-50 lg:hidden w-10 h-10 rounded-lg bg-white border border-zinc-200 shadow-sm flex items-center justify-center text-zinc-600 hover:text-zinc-900 hover:bg-zinc-50 transition-colors"
                aria-label="Toggle menu"
            >
                {isMobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>

            <div className="flex">
                {/* Sidebar */}
                <aside className={`
                    fixed left-0 top-16 bottom-0 w-64 bg-zinc-950/95 border-r border-pink-200/20 z-40 backdrop-blur-md
                    transition-transform lg:translate-x-0
                    ${isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full'}
                `}>
                    <ScrollArea className="h-full">
                        <div className="p-4">
                            {/* Navigation */}
                            <nav className="space-y-1">
                                {/* Welcome link */}
                                <button
                                    onClick={() => navigateToDoc('README.md')}
                                    className={`
                                        w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm transition-colors
                                        ${selectedDoc === 'README.md'
                                            ? 'bg-pink-500/20 text-white font-medium border border-pink-200/30'
                                            : 'text-white-200/85 hover:text-white hover:bg-pink-500/10 border border-transparent hover:border-pink-200/20'
                                        }
                                `}>
                                    <Zap className="w-4 h-4" />
                                    Introduction
                                </button>

                                <div className="h-px bg-pink-200/20 my-3" />

                                {docSchema.filter(item => item.path !== 'README.md').map((item) => renderSidebarItem(item))}
                            </nav>
                        </div>
                    </ScrollArea>
                </aside>

                {/* Overlay */}
                {isMobileMenuOpen && (
                    <div
                        className="fixed inset-0 bg-black/20 z-30 lg:hidden"
                        onClick={() => setIsMobileMenuOpen(false)}
                    />
                )}

                {/* Main Content */}
                <main className="flex-1 lg:ml-30 lg:mr-35 min-h-screen">
                    <div className="max-w-3xl mx-auto px-4 md:px-5 pb-20">
                        {/* Breadcrumbs */}
                        {!isWelcomePage && (
                            <nav className="mb-6 rounded-xl border border-pink-200/20 bg-black/35 backdrop-blur-md px-3 py-2">
                                {getBreadcrumbs().map((crumb, idx, arr) => (
                                    <div key={idx} className="inline-flex items-center gap-2 mr-2">
                                        {crumb.path ? (
                                            <button
                                                onClick={() => navigateToDoc(crumb.path!)}
                                                className="px-2.5 py-1 rounded-md text-xs font-medium text-white-100/85 border border-transparent hover:border-pink-200/25 hover:bg-pink-500/10 hover:text-white transition-colors"
                                            >
                                                {crumb.title}
                                            </button>
                                        ) : (
                                            <span className="px-2.5 py-1 rounded-md text-xs font-semibold text-white bg-pink-500/20 border border-pink-200/30">
                                                {crumb.title}
                                            </span>
                                        )}
                                        {idx < arr.length - 1 && (
                                            <span className="w-1.5 h-1.5 rounded-full bg-pink-300/50" />
                                        )}
                                    </div>
                                ))}
                            </nav>
                        )}

                        {/* Welcome Page Hero */}
                        {isWelcomePage && (
                            <div className="mb-10">
                                <div className="rounded-xl border border-pink-200/20 bg-black/35 p-6 backdrop-blur-md">
                                    <div className="flex items-center gap-2 text-sm text-white-200/80 mb-4">
                                        <Zap className="w-4 h-4" />
                                        HTTP 402 Payment Protocol
                                    </div>
                                    <h1 className="text-3xl font-bold text-white mb-3">
                                        Hedera x402 Documentation
                                    </h1>
                                    <p className="text-white-100/85">
                                        Learn how to add blockchain micropayments to your APIs with simple middleware configuration.
                                    </p>
                                </div>

                                {/* Quick links */}
                                <div className="grid md:grid-cols-2 gap-4 mt-6">
                                    {QuickLinks.map((item) => {
                                        const Icon = item.icon;
                                        return (
                                            <button
                                                key={item.path}
                                                onClick={() => navigateToDoc(item.path)}
                                                className="flex items-start gap-3 p-4 rounded-lg border border-pink-200/20 bg-black/30 hover:border-pink-200/35 hover:bg-black/45 transition-colors text-left"
                                            >
                                                <div className="w-8 h-8 rounded-lg bg-pink-500/15 border border-pink-200/20 flex items-center justify-center text-white-200">
                                                    <Icon className="w-4 h-4" />
                                                </div>
                                                <div>
                                                    <h3 className="font-semibold text-white text-sm mb-0.5">
                                                        {item.title}
                                                    </h3>
                                                    <p className="text-xs text-white-200/75">{item.desc}</p>
                                                </div>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        )}

                        {/* Content */}
                        <article className={styles.markdownBody}>
                            {parseMarkdownWithCodeBlocks(content).map((part, idx) => {
                                if (part.type === 'code') {
                                    const codeData = [{
                                        language: part.language || 'text',
                                        filename: part.filename || 'code',
                                        code: part.content,
                                    }];

                                    return (
                                        <CodeBlockHolder
                                            key={idx}
                                            codeData={codeData}
                                            part={part}
                                        />
                                    );
                                }
                                return (
                                    <div
                                        key={idx}
                                        dangerouslySetInnerHTML={{
                                            __html: convertMarkdownToHTML(part.content),
                                        }}
                                    />
                                );
                            })}
                        </article>

                        {/* Navigation */}
                        <div className="mt-12 pt-6 border-t border-pink-200/20">
                            <div className="grid grid-cols-2 gap-4">
                                {prevDoc && (
                                    <button
                                        onClick={() => navigateToDoc(prevDoc.path)}
                                        className="flex items-center gap-3 p-4 rounded-lg border border-pink-200/20 bg-black/25 hover:border-pink-200/35 hover:bg-black/40 transition-colors text-left"
                                    >
                                        <ChevronLeft className="w-5 h-5 text-white-300/75" />
                                        <div>
                                            <div className="text-xs text-white-200/65 mb-0.5">Previous</div>
                                            <div className="font-medium text-white text-sm">{prevDoc.title}</div>
                                        </div>
                                    </button>
                                )}

                                {nextDoc && (
                                    <button
                                        onClick={() => navigateToDoc(nextDoc.path)}
                                        className="flex items-center justify-end gap-3 p-4 rounded-lg border border-pink-200/20 bg-black/25 hover:border-pink-200/35 hover:bg-black/40 transition-colors text-right col-start-2"
                                    >
                                        <div>
                                            <div className="text-xs text-white-200/65 mb-0.5">Next</div>
                                            <div className="font-medium text-white text-sm">{nextDoc.title}</div>
                                        </div>
                                        <ChevronRight className="w-5 h-5 text-white-300/75" />
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>
                </main>

                {/* Table of Contents */}
                <aside className="hidden xl:block fixed right-0 top-16 bottom-0 w-56 border-l border-pink-300/20 bg-zinc-950/95 backdrop-blur-md">
                    <ScrollArea className="h-full">
                        <div className="p-4 bg-[linear-gradient(to_bottom,rgba(244,114,182,0.06)_1px,transparent_1px)]">
                            <h3 className="text-xs font-bold text-white-200/70 uppercase tracking-wide mb-3">
                                Table of Content
                            </h3>
                            {tableOfContents.length > 0 ? (
                                <nav className={`space-y-1 pl-2`}>
                                    {tableOfContents.map((item) => (
                                        <div key={item.id} className="relative">
                                            {item.level <= 2 && (
                                                <span
                                                    className={`absolute left-0 top-1/2 -translate-y-1/2 w-px h-5 ${activeHeading === item.id
                                                        ? 'bg-pink-200 shadow-[0_0_8px_rgba(244,114,182,0.6)]'
                                                        : 'bg-pink-200/40'
                                                    }`}
                                                />
                                            )}
                                            <a
                                                href={`#${item.id}`}
                                                onClick={(e) => {
                                                    e.preventDefault();
                                                    document.getElementById(item.id)?.scrollIntoView({ behavior: 'smooth' });
                                                }}
                                                className={`
                                                    block text-sm py-1 pl-3 transition-colors
                                                    ${item.level === 1 ? 'font-medium' : ''}
                                                    ${item.level === 2 ? 'pl-5' : ''}
                                                    ${item.level === 3 ? 'pl-7 text-xs' : ''}
                                                    ${activeHeading === item.id
                                                        ? 'text-white'
                                                        : 'text-white-200/75 hover:text-white-100'
                                                    }
                                            `}>
                                                {item.text}
                                            </a>
                                        </div>
                                    ))}
                                </nav>
                            ) : (
                                <p className="text-sm text-white-200/55">No headings found</p>
                            )}
                        </div>
                    </ScrollArea>
                </aside>
            </div>

            {/* Back to Top */}
            {showBackToTop && (
                <button
                    onClick={scrollToTop}
                    className="fixed bottom-6 right-6 z-50 w-10 h-10 rounded-full bg-zinc-900 text-white shadow-lg hover:bg-zinc-800 transition-colors flex items-center justify-center"
                    aria-label="Back to top"
                >
                    <ArrowUp className="w-4 h-4" />
                </button>
            )}
        </div>
    );
}
