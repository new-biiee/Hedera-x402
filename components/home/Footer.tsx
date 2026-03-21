import React from 'react';
import Link from "next/link";
import styles from "./index.module.css";

export default function Footer() {
    return (
        <div className={styles["footer_main_bg"]}>
            <div className="container mx-auto px-6 pb-12 max-w-5xl">
                <div className="pt-24 border-t border-pink-200/20">
                    <div className="flex flex-col gap-8 md:flex-row md:items-end md:justify-between">
                        <div className="text-left">
                            <h2
                                className="text-[36px] sm:text-[52px] lg:text-[66px] font-black leading-none tracking-tighter text-pink-100/90"
                                style={{ fontFamily: 'Impact, "Arial Black", sans-serif' }}
                            >
                                Hedera-x402
                            </h2>
                        </div>

                        <div className="flex flex-col items-start md:items-end gap-4 text-sm text-pink-100/80">
                            <div>
                                Built for the <span className="font-semibold text-white">Hedera</span> ecosystem
                            </div>
                            <div className="flex items-center gap-6">
                                <a
                                    href="https://github.com//Hedera-x402"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="hover:text-white transition-colors"
                                >
                                    GitHub
                                </a>
                                <a
                                    href="https://www.npmjs.com/package/hedera-x402"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="hover:text-white transition-colors"
                                >
                                    NPM
                                </a>
                                <Link href="/docs" className="hover:text-white transition-colors">
                                    Docs
                                </Link>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    )
}
