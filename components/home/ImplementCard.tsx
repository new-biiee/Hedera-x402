import React from 'react'

type ImplementCardProps = {
    step?: number;
    title?: string;
    points?: string[];
    code?: string;
    className?: string;
};

export default function ImplementCard({
    step = 1,
    title = "Configure middleware",
    points = [
        "Set recipient address",
        "Configure protected routes",
        "Set price per request",
    ],
    code = `// middleware.ts
import { paymentMiddleware }
    from 'hedera-x402';

export const middleware =
    paymentMiddleware(
        process.env
            .PAYMENT_RECIPIENT_ADDRESS!,
        {
            '/api/premium/weather': {
                price: '1000000',
                network: 'testnet',
            }
        },
        { url: process.env
                .FACILITATOR_URL! }
    );`,
    className = "",
}: ImplementCardProps) {
    return (
                <div className={`rounded-xl border border-pink-200/20 bg-black/35 backdrop-blur-md flex flex-col ${className}`}>
                        <div className="p-5 border-b border-pink-200/20 bg-pink-500/10">
                <div className="flex items-center gap-3">
                                        <div className="w-7 h-7 rounded-full bg-pink-500 text-white flex items-center justify-center text-sm font-semibold">
                                                {step}
                    </div>
                                        <h3 className="font-semibold text-white">
                                                {title}
                    </h3>
                </div>
            </div>
            <div className="p-5 flex-1 flex flex-col">
                                <div className="space-y-2.5 text-xs text-pink-100/85 mb-4">
                                        {points.map((point, index) => (
                                                <div key={`${point}-${index}`} className="flex items-start gap-2">
                                                        <div className="w-1 h-1 rounded-full bg-pink-300 mt-1.5 flex-shrink-0"></div>
                                                        <span>{point}</span>
                                                </div>
                                        ))}
                </div>
                                <div className="overflow-x-auto rounded-lg bg-black/55 border border-pink-200/20">
                                        <pre className="text-pink-100 p-3 text-[10px] leading-[1.4] font-mono">
                                                {code}
                    </pre>
                </div>
            </div>
        </div>
    )
}
