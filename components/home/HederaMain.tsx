import React from 'react'
import { ArrowRight, Code2, Zap, Shield, Package, Download, GitBranch } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import styles from "./index.module.css";
import CodeBlockHolder from '@components/docs/CodeBlock';

export default function HederaMain() {
  const [npmStats, setNpmStats] = useState<{
    downloads: number;
    version: string;
  } | null>(null);

  useEffect(() => {
    fetch('/api/npm-stats')
      .then(res => res.json())
      .then(data => setNpmStats(data))
      .catch(err => console.error('Failed to fetch NPM stats:', err));
  }, []);

  const displayDownloads = npmStats
    ? (npmStats.downloads < 200 ? '200+' : npmStats.downloads.toLocaleString())
    : '200+';

  return (
    <div style={{ position: "relative", backgroundImage: "url('/402_cover.png')", backgroundPosition: "center", backgroundRepeat: "no-repeat", backgroundSize: "cover" }}>
      <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.75)", zIndex: 1 }} />
      <div className="container mx-auto px-4 sm:px-6 pt-16 sm:pt-21 pb-16 sm:pb-24 max-w-7xl" style={{ position: "relative", zIndex: 2 }}>
        <div className={styles["header_main_parent_holder"]}>
          <div className={styles["header_main_holder"]}>
            <div className={styles["header_main_title_section"]}>
              <h3 className={styles["header_main_title"]}>
                Hedera-native
              </h3>
              <h3 className={styles["header_main_body"]}>
                x402 Payment Protocol
              </h3>
              <p>
                Monetize your APIs with blockchain micropayments.
              </p>
            </div>
            {/* CTA Buttons */}
            <div className="flex flex-wrap items-center justify-start gap-4 pt-8 sm:pt-10">
              <Link
                href="/demo"
                className="inline-flex items-center gap-2 px-6 py-3 bg-pink-500 text-white rounded-lg font-medium hover:bg-pink-400 transition-colors"
              >
                Try Demo
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/docs"
                className="inline-flex items-center gap-2 px-6 py-3 border border-pink-300 text-pink-100 rounded-lg font-medium hover:bg-pink-500/20 transition-colors"
              >
                Documentation
              </Link>
            </div>
          </div>

          {/* Quick Install */}
          <div className="flex flex-col gap-4 justify-center w-full lg:w-auto">
            {/* 
            <div className={`p-6 rounded-xl border border-pink-200/20 bg-black/35 backdrop-blur-md hover:border-pink-300/40 hover:bg-black/45 transition-colors`}>
              <div className="flex items-center gap-2 text-base text-pink-100">
                <Download className="w-5 h-5 text-pink-200" />
                <span className="font-bold text-xl text-white">{displayDownloads}</span>
                <span className="text-pink-200/90">weekly downloads</span>
              </div>
            </div>
            */}

            <div className={`p-6 rounded-xl border border-pink-200/20 bg-black/35 backdrop-blur-md hover:border-pink-300/40 hover:bg-black/45 transition-colors`}>
              {npmStats && (
                <div className="flex items-center gap-2 text-base text-pink-100">
                  <GitBranch className="w-5 h-5 text-pink-200" />
                  <span className="font-bold text-xl text-white">v{npmStats.version}</span>
                  <span className="text-pink-200/90">latest</span>
                </div>
              )}
            </div>
            <div className="flex flex-col items-center w-full">
              <CodeBlockHolder
                codeData={[{
                  code: `npm install hedera-x402`,
                  language: 'bash',
                  filename: 'Terminal',
                }]}
                part={{
                  language: 'bash',
                  filename: 'Terminal',
                }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

