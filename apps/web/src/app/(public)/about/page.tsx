import React from 'react';
import Link from 'next/link';
import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ShieldCheck, HeartHandshake, TreeDeciduous, Award, ArrowRight } from 'lucide-react';

export default function AboutPage() {
  return (
    <div className="min-h-screen flex flex-col bg-cream-50 text-forest-950">
      <Navbar />

      <main className="flex-1 py-16 sm:py-24">
        <div className="container max-w-4xl space-y-16">
          {/* Header */}
          <div className="space-y-4 text-center">
            <Badge variant="forest">Our Origins & Purpose</Badge>
            <h1 className="font-serif text-4xl sm:text-5xl md:text-6xl font-bold tracking-tight text-forest-950">
              Transforming commercial food excess into community nourishment.
            </h1>
            <p className="text-base sm:text-lg text-forest-900/75 leading-relaxed max-w-2xl mx-auto">
              FOODLOOP was founded on an alarming paradox: while one-third of all food produced globally is
              discarded into landfills, millions face nutritional insecurity. We build the digital and
              logistical infrastructure to bridge this divide.
            </p>
          </div>

          {/* Pillars */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div className="rounded-2xl border border-cream-300 bg-cream-50 p-8 space-y-3">
              <div className="w-10 h-10 rounded-xl bg-forest-100 text-forest-800 flex items-center justify-center">
                <ShieldCheck className="w-5 h-5 text-forest-700" />
              </div>
              <h3 className="font-serif text-2xl font-bold text-forest-950">Food Safety as a Non-Negotiable</h3>
              <p className="text-sm text-forest-800/80 leading-relaxed">
                We believe rescued food must meet the exact same safety standards as paid meals. Every
                batch tracks time elapsed since preparation, core temperature, and compliance with the
                Good Samaritan Food Act.
              </p>
            </div>

            <div className="rounded-2xl border border-cream-300 bg-cream-50 p-8 space-y-3">
              <div className="w-10 h-10 rounded-xl bg-forest-100 text-forest-800 flex items-center justify-center">
                <TreeDeciduous className="w-5 h-5 text-emerald-700" />
              </div>
              <h3 className="font-serif text-2xl font-bold text-forest-950">Auditable Environmental Accounting</h3>
              <p className="text-sm text-forest-800/80 leading-relaxed">
                Food decaying in landfills generates methane—a greenhouse gas 28x more potent than CO2.
                FOODLOOP converts each kilogram saved into verified Scope 3 GHG reduction certificates.
              </p>
            </div>

            <div className="rounded-2xl border border-cream-300 bg-cream-50 p-8 space-y-3">
              <div className="w-10 h-10 rounded-xl bg-forest-100 text-forest-800 flex items-center justify-center">
                <HeartHandshake className="w-5 h-5 text-amber-700" />
              </div>
              <h3 className="font-serif text-2xl font-bold text-forest-950">Dignity in Distribution</h3>
              <p className="text-sm text-forest-800/80 leading-relaxed">
                Food recipients are not statistics; they are neighbors. We work strictly with verified
                NGOs, shelters, and community kitchens that prioritize hygiene, warmth, and respectful
                service.
              </p>
            </div>

            <div className="rounded-2xl border border-cream-300 bg-cream-50 p-8 space-y-3">
              <div className="w-10 h-10 rounded-xl bg-forest-100 text-forest-800 flex items-center justify-center">
                <Award className="w-5 h-5 text-forest-700" />
              </div>
              <h3 className="font-serif text-2xl font-bold text-forest-950">Hyperlocal Efficiency</h3>
              <p className="text-sm text-forest-800/80 leading-relaxed">
                Our algorithmic dispatch pairs commercial donors with the closest active shelters,
                ensuring average transit times stay under 42 minutes to protect food quality.
              </p>
            </div>
          </div>

          {/* Call to action */}
          <div className="rounded-2xl bg-cream-200/70 border border-cream-300 p-8 sm:p-10 text-center space-y-4">
            <h3 className="font-serif text-2xl font-bold text-forest-950">Join Our Coalition</h3>
            <p className="text-sm text-forest-900/70 max-w-lg mx-auto leading-relaxed">
              Whether you are an executive chef, banquet director, nonprofit coordinator, or community
              advocate, there is a role for you in FOODLOOP.
            </p>
            <div className="pt-2 flex justify-center gap-3">
              <Link href="/register">
                <Button className="gap-2">
                  <span>Register an Organization</span>
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}

