"use client";
import { useEffect, useState } from "react";
import HederaMain from "./HederaMain";
import HederaGrid from "./HederaGrid";

export default function Index() {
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
    <div className="min-h-screen relative overflow-hidden">
      {/* Grid Background */}
      <HederaMain />
      <HederaGrid />
    </div>
  );
}

