import React from 'react';
import Link from 'next/link';
import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  UploadCloud,
  Cpu,
  QrCode,
  FileCheck2,
  ThermometerSnowflake,
  ShieldAlert,
  ArrowRight,
} from 'lucide-react';

export default function HowItWorksPage() {
  const steps = [
    {
      num: '01',
      title: 'Donor Food Safety & Batch Registration',
      icon: UploadCloud,
      desc: 'Kitchen managers or catering teams enter surplus portions, cooking timestamp, storage requirements (Hot 65°C+ or Chilled <4°C), and dietary labels via mobile or desktop.',
      details: [
        'Automatic expiration countdown based on food safety thresholds',
        'Direct FSSAI / Good Samaritan regulatory compliance',
        'Optional batch photography for visual quality verification',
      ],
    },
    {
      num: '02',
      title: 'Algorithmic NGO Geo-Routing & Claim',
      icon: Cpu,
      desc: 'Our geospatial matching engine immediately pings verified nonprofits and shelters within a 7km radius whose daily meal capacity matches the batch size.',
      details: [
        'Instant reservations prevent multiple conflicting claims',
        'Dietary compatibility screening (vegetarian, halal, allergens)',
        'Option for NGO in-house transport or volunteer corps dispatch',
      ],
    },
    {
      num: '03',
      title: 'Chain-of-Custody Digital Verification',
      icon: QrCode,
      desc: 'When couriers arrive at the donor loading dock, they scan a dynamic OTP/QR code. Temperature is checked using thermal probes before signing off on transit.',
      details: [
        'Tamper-evident seals applied to food containers',
        'Insulated transport boxes provided by FOODLOOP Logistics',
        'Turn-by-turn routing prioritized for minimum traffic delay',
      ],
    },
    {
      num: '04',
      title: 'Beneficiary Distribution & Impact Ledger',
      icon: FileCheck2,
      desc: 'Upon delivery to the community shelter, the receipt is confirmed. The platform calculates exact landfill divergence, CO2 offset, and issues a tax-deductible receipt.',
      details: [
        'Instant ESG certificate issued to the donor executive team',
        'Public impact metrics updated in real-time',
        'Feedback ratings maintain trust across the network',
      ],
    },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-cream-50 text-forest-950">
      <Navbar />

      <main className="flex-1 py-16 sm:py-24">
        <div className="container max-w-4xl space-y-16">
          <div className="space-y-4 text-center">
            <Badge variant="forest">Step-by-Step Architecture</Badge>
            <h1 className="font-serif text-4xl sm:text-5xl md:text-6xl font-bold tracking-tight text-forest-950">
              The Standard for Safe Food Redistribution.
            </h1>
            <p className="text-base sm:text-lg text-forest-900/75 leading-relaxed max-w-2xl mx-auto">
              How FOODLOOP coordinates commercial kitchens, nonprofit dining halls, and logistics
              volunteers into an airtight closed loop.
            </p>
          </div>

          <div className="space-y-8">
            {steps.map((step) => (
              <div
                key={step.num}
                className="rounded-3xl border border-cream-300 bg-cream-50 p-8 sm:p-10 flex flex-col md:flex-row gap-6 md:gap-10 shadow-sm"
              >
                <div className="flex flex-col items-start shrink-0">
                  <div className="w-14 h-14 rounded-2xl bg-forest-900 text-cream-50 flex items-center justify-center font-serif text-2xl font-bold">
                    {step.num}
                  </div>
                </div>

                <div className="space-y-4 flex-1">
                  <div className="flex items-center gap-3">
                    <step.icon className="w-5 h-5 text-forest-700" />
                    <h3 className="font-serif text-2xl font-bold text-forest-950">{step.title}</h3>
                  </div>

                  <p className="text-sm text-forest-900/80 leading-relaxed">{step.desc}</p>

                  <ul className="space-y-2 pt-2 border-t border-cream-200">
                    {step.details.map((detail, idx) => (
                      <li
                        key={idx}
                        className="text-xs text-forest-800/80 flex items-center gap-2 font-medium"
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                        <span>{detail}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ))}
          </div>

          {/* Safety standards highlight banner */}
          <div className="rounded-2xl border border-forest-800/20 bg-forest-900 text-cream-50 p-8 space-y-4">
            <div className="flex items-center gap-2.5 text-emerald-300">
              <ThermometerSnowflake className="w-5 h-5" />
              <h4 className="text-base font-bold uppercase tracking-wider">
                Temperature & Hygiene Guardrails
              </h4>
            </div>
            <p className="text-sm text-cream-200/80 leading-relaxed">
              We enforce a strict 4-hour window for hot-holding foods (held at ≥63°C) and cold-chain
              foods (maintained at ≤5°C). Food that fails temperature validation upon arrival is
              diverted directly to organic composting partners to guarantee zero food-borne illness risk.
            </p>
          </div>

          <div className="text-center pt-4">
            <Link href="/register">
              <Button size="lg" className="gap-2">
                <span>Start Redistributing Today</span>
                <ArrowRight className="w-4 h-4" />
              </Button>
            </Link>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}

