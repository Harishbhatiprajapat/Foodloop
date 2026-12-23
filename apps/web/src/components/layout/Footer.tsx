import React from 'react';
import Link from 'next/link';
import { Leaf, Heart, Globe, ArrowUpRight } from 'lucide-react';

export function Footer() {
  return (
    <footer className="border-t border-cream-300 bg-cream-200/80 text-forest-950 pt-16 pb-12 transition-colors">
      <div className="container">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-10 lg:gap-8 mb-16">
          {/* Brand statement */}
          <div className="lg:col-span-2 space-y-4 pr-4">
            <Link href="/" className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-forest-800 text-cream-100 flex items-center justify-center shadow-xs">
                <Leaf className="w-4 h-4 text-emerald-300" />
              </div>
              <span className="font-serif text-2xl font-bold tracking-tight text-forest-950">
                FOOD<span className="text-forest-600 italic font-light">LOOP</span>
              </span>
            </Link>

            <p className="text-sm text-forest-900/80 leading-relaxed max-w-sm">
              An intelligent, closed-loop environmental platform transforming surplus edible food
              into direct community nourishment with real-time routing, verifiable hygiene logs, and
              auditable carbon offsets.
            </p>

            <div className="flex flex-wrap items-center gap-2 sm:gap-3 pt-2">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-forest-800 text-cream-100 text-xs font-medium">
                <Globe className="w-3.5 h-3.5 text-emerald-300" />
                <span>UN SDG 12.3 & 2.1 Aligned</span>
              </div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-cream-50 border border-cream-400 text-forest-900 text-xs font-medium">
                <span>ISO 22000 Hygiene Compliant</span>
              </div>
            </div>
          </div>

          {/* Navigation Column 1: Public Explorations */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-forest-900/60">
              Platform
            </h4>
            <ul className="space-y-2 text-sm text-forest-900/80">
              <li>
                <Link href="/" className="hover:text-forest-950 transition-colors">
                  Overview
                </Link>
              </li>
              <li>
                <Link href="/about" className="hover:text-forest-950 transition-colors">
                  Our Mission & Team
                </Link>
              </li>
              <li>
                <Link href="/how-it-works" className="hover:text-forest-950 transition-colors">
                  Redistribution Protocol
                </Link>
              </li>
              <li>
                <Link href="/impact" className="hover:text-forest-950 transition-colors">
                  Live Impact Audit
                </Link>
              </li>
            </ul>
          </div>

          {/* Navigation Column 2: Ecosystem Portals */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-forest-900/60">
              User Portals
            </h4>
            <ul className="space-y-2 text-sm text-forest-900/80">
              <li>
                <Link
                  href="/donor/dashboard"
                  className="flex items-center gap-1 hover:text-forest-950 transition-colors"
                >
                  <span>Commercial Donors</span>
                  <ArrowUpRight className="w-3 h-3 opacity-60" />
                </Link>
              </li>
              <li>
                <Link
                  href="/ngo/dashboard"
                  className="flex items-center gap-1 hover:text-forest-950 transition-colors"
                >
                  <span>Verified NGO Shelters</span>
                  <ArrowUpRight className="w-3 h-3 opacity-60" />
                </Link>
              </li>
              <li>
                <Link
                  href="/volunteer/dashboard"
                  className="flex items-center gap-1 hover:text-forest-950 transition-colors"
                >
                  <span>Volunteer Dispatch</span>
                  <ArrowUpRight className="w-3 h-3 opacity-60" />
                </Link>
              </li>
              <li>
                <Link
                  href="/admin/dashboard"
                  className="flex items-center gap-1 hover:text-forest-950 transition-colors"
                >
                  <span>Admin Safety Center</span>
                  <ArrowUpRight className="w-3 h-3 opacity-60" />
                </Link>
              </li>
            </ul>
          </div>

          {/* Navigation Column 3: Trust & Safety */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-forest-900/60">
              Standards & Legal
            </h4>
            <ul className="space-y-2 text-sm text-forest-900/80">
              <li>
                <span className="text-forest-900/70 hover:text-forest-950 cursor-pointer">
                  Cold-Chain Verification
                </span>
              </li>
              <li>
                <span className="text-forest-900/70 hover:text-forest-950 cursor-pointer">
                  Good Samaritan Food Act
                </span>
              </li>
              <li>
                <span className="text-forest-900/70 hover:text-forest-950 cursor-pointer">
                  Privacy Policy
                </span>
              </li>
              <li>
                <span className="text-forest-900/70 hover:text-forest-950 cursor-pointer">
                  Terms of Service
                </span>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom bar */}
        <div className="border-t border-cream-300/80 pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-forest-900/70">
          <p>© {new Date().getFullYear()} FOODLOOP Technologies Inc. All rights reserved.</p>
          <div className="flex items-center gap-2">
            <span>Crafted for zero waste & environmental preservation</span>
            <Heart className="w-3.5 h-3.5 text-terracotta-500 fill-terracotta-500" />
          </div>
        </div>
      </div>
    </footer>
  );
}

