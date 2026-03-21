import React from 'react'
import { Code2 } from "lucide-react";

type HomeCardProps = {
  title?: string;
  description?: string;
  icon?: React.ReactNode;
  className?: string;
};

export default function Card({
  title = "Zero Payment Logic",
  description = "Just configure middleware. Your API routes stay clean-no payment code needed.",
  icon,
  className = "",
}: HomeCardProps) {
    return (
        <div
            className={`p-6 rounded-xl border border-pink-200/20 bg-black/35 backdrop-blur-md hover:border-pink-300/40 hover:bg-black/45 transition-colors ${className}`}
        >
            <div className="w-10 h-10 rounded-lg bg-pink-500/20 border border-pink-300/35 flex items-center justify-center mb-4">
                {icon ?? <Code2 className="w-5 h-5 text-pink-200" />}
            </div>
            <h3 className="text-lg font-semibold text-white mb-2">
                {title}
            </h3>
            <p className="text-pink-100/85 text-sm leading-relaxed">
                {description}
            </p>
        </div>
    )
}
