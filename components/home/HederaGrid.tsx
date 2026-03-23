import React from 'react';
import { Code2, Zap, Shield } from "lucide-react";
import styles from "./index.module.css";
import Card from "./Card";
import ImplementCard from "./ImplementCard";
import Footer from './Footer';

export default function HederaGrid() {
  const featureCards = [
    {
      title: "Drop-in Middleware",
      description: "One import in middleware.ts protects any route. No payment logic in your handlers — the SDK intercepts, verifies, and settles automatically.",
      icon: <Code2 className="w-5 h-5 text-pink-200" />,
    },
    {
      title: "Pay Per-Request",
      description: "Hedera's fixed-fee model makes true micropayments viable. No gas surprises — agents and clients pay only the API price in HBAR.",
      icon: <Zap className="w-5 h-5 text-pink-200" />,
    },
    {
      title: "ERC-8004 Trust Layer",
      description: "On-chain agent identity via HTS soul-bound NFTs and tamper-proof reputation logs on HCS — built for the agentic economy.",
      icon: <Shield className="w-5 h-5 text-pink-200" />,
    },
  ];

  const implementationCards = [
    {
      step: 1,
      title: "Protect your routes",
      points: [
        "Set your HBAR recipient address",
        "Define per-route pricing",
        "One file, zero boilerplate",
      ],
      code: `// middleware.ts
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
    },
    {
      step: 2,
      title: "Write normal API logic",
      points: [
        "Payment verified before your handler runs",
        "No SDK imports needed in routes",
        "Focus purely on business logic",
      ],
      code: `// route.ts
import { NextResponse }
  from 'next/server';

export async function GET() {
  // Payment already verified!

  return NextResponse.json({
    temperature: 72,
    condition: 'Sunny',
    premium: true
  });
}`,
    },
    {
      step: 3,
      title: "Agents pay automatically",
      points: [
        "x402axios detects 402 responses",
        "Signs and submits HBAR transfer",
        "Retries with valid payment proof",
      ],
      code: `// client.ts
import { x402axios }
  from 'hedera-x402';

const result = await x402axios.get(
  'https://api.example.com/premium/weather',
  {
    privateKey: '0x...'
  }
);

// Done! Payment handled
console.log(result.data);`,
    },
  ];

  return (
    <div className={styles["hedera_grid_bg"]}>
         {/* Features Grid */}
        <div className="container mx-auto px-6 pb-24 max-w-5xl">
          <div className="grid md:grid-cols-3 gap-6">
            {featureCards.map((feature) => (
              <Card
                key={feature.title}
                title={feature.title}
                description={feature.description}
                icon={feature.icon}
              />
            ))}
          </div>
        </div>

        {/* Code Example Section */}
        {/* <div className="container mx-auto px-6 pb-24 max-w-5xl">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold text-white mb-3">
              Get started in three steps
            </h2>
            <p className="text-pink-100/85">
              From install to a fully paid API in minutes
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            {implementationCards.map((stepCard) => (
              <ImplementCard
                key={`${stepCard.step}-${stepCard.title}`}
                step={stepCard.step}
                title={stepCard.title}
                points={stepCard.points}
                code={stepCard.code}
              />
            ))}
          </div>
        </div> */}
        <Footer />
    </div>
  )
}
