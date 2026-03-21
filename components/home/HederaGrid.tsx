import React from 'react';
import { Code2, Zap, Shield } from "lucide-react";
import styles from "./index.module.css";
import Card from "./Card";
import ImplementCard from "./ImplementCard";
import Footer from './Footer';

export default function HederaGrid() {
  const featureCards = [
    {
      title: "Zero Payment Logic",
      description: "Just configure middleware. Your API routes stay clean-no payment code needed.",
      icon: <Code2 className="w-5 h-5 text-pink-200" />,
    },
    {
      title: "Fast Finality",
      description: "Built on Hedera blockchain. Verification in <50ms, settlement in 1-3 seconds.",
      icon: <Zap className="w-5 h-5 text-pink-200" />,
    },
    {
      title: "x402 Compliant",
      description: "Follows Coinbase x402 specification for machine-to-machine micropayments.",
      icon: <Shield className="w-5 h-5 text-pink-200" />,
    },
  ];

  const implementationCards = [
    {
      step: 1,
      title: "Configure middleware",
      points: [
        "Set recipient address",
        "Configure protected routes",
        "Set price per request",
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
      title: "Write your API route",
      points: [
        "No payment logic needed",
        "Payment verified automatically",
        "Focus on your business logic",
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
      title: "Client pays automatically",
      points: [
        "Detects 402 response",
        "Signs transaction",
        "Retries with payment",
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
        <div className="container mx-auto px-6 pb-24 max-w-5xl">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold text-white mb-3">
              Simple to implement
            </h2>
            <p className="text-pink-100/85">
              Three steps to monetize your APIs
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
        </div>
        <Footer />
    </div>
  )
}
