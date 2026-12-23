'use client';

import React from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ImpactCategoryBreakdown,
  ImpactCo2Point,
  ImpactTimeSeriesPoint,
  MonthlyDonationTrend,
  TopCityContribution,
  TopDonorContribution,
} from '@foodloop/shared-types';

const FOREST_PALETTE = ['#143423', '#2b6b44', '#059669', '#65a30d', '#0d9488', '#d97706'];

function EmptyChartState({ message }: { message: string }) {
  return (
    <div className="h-64 flex items-center justify-center rounded-xl border border-dashed border-cream-300 bg-cream-100/40 px-6 text-center">
      <p className="text-xs text-forest-800/65 max-w-xs leading-relaxed">{message}</p>
    </div>
  );
}

function EditorialTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-cream-300 bg-cream-50/95 px-3.5 py-2.5 shadow-lg text-xs text-forest-950 space-y-1">
      {label && <p className="font-bold text-forest-900 border-b border-cream-200 pb-1">{label}</p>}
      {payload.map((entry: any, idx: number) => (
        <div key={idx} className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-forest-800">
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: entry.color || entry.fill || '#2b6b44' }}
            />
            {entry.name}:
          </span>
          <span className="font-bold font-mono">
            {typeof entry.value === 'number' ? entry.value.toLocaleString() : entry.value}
          </span>
        </div>
      ))}
    </div>
  );
}

export function MealsOverTimeChart({ data }: { data: ImpactTimeSeriesPoint[] }) {
  if (!data || data.length === 0) {
    return <EmptyChartState message="Meals saved over time will appear here once deliveries are verified." />;
  }

  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="mealsFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#1f5c3a" stopOpacity={0.35} />
              <stop offset="95%" stopColor="#1f5c3a" stopOpacity={0.03} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#e6dfd0" vertical={false} />
          <XAxis dataKey="label" tick={{ fill: '#355442', fontSize: 11 }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fill: '#355442', fontSize: 11 }} axisLine={false} tickLine={false} />
          <Tooltip content={<EditorialTooltip />} />
          <Legend wrapperStyle={{ fontSize: 11 }} />
          <Area
            type="monotone"
            dataKey="mealsSaved"
            name="Meals Saved"
            stroke="#143423"
            strokeWidth={2.5}
            fill="url(#mealsFill)"
          />
          <Line
            type="monotone"
            dataKey="weightKg"
            name="Weight (kg)"
            stroke="#059669"
            strokeWidth={2}
            dot={{ r: 3 }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function FoodByCategoryChart({ data }: { data: ImpactCategoryBreakdown[] }) {
  if (!data || data.length === 0) {
    return <EmptyChartState message="No verified category breakdown recorded yet." />;
  }

  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            dataKey="weightKg"
            nameKey="label"
            cx="50%"
            cy="46%"
            innerRadius={56}
            outerRadius={92}
            paddingAngle={3}
          >
            {data.map((_, index) => (
              <Cell key={index} fill={FOREST_PALETTE[index % FOREST_PALETTE.length]} />
            ))}
          </Pie>
          <Tooltip
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const row = payload[0].payload as ImpactCategoryBreakdown;
              return (
                <div className="rounded-xl border border-cream-300 bg-cream-50 px-3.5 py-2.5 shadow-lg text-xs text-forest-950 space-y-1">
                  <p className="font-bold">{row.label}</p>
                  <p>Food Rescued: <strong>{row.weightKg} kg</strong></p>
                  <p>Meals Saved: <strong>{row.mealsSaved.toLocaleString()}</strong></p>
                  <p>CO2 Avoided: <strong>{row.co2AvoidedKg} kg</strong></p>
                </div>
              );
            }}
          />
          <Legend wrapperStyle={{ fontSize: 11 }} />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}

export function Co2OverTimeChart({ data }: { data: ImpactCo2Point[] }) {
  if (!data || data.length === 0) {
    return <EmptyChartState message="CO2 emissions avoidance series populates after verified deliveries." />;
  }

  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="co2CumulativeFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#059669" stopOpacity={0.3} />
              <stop offset="95%" stopColor="#059669" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#e6dfd0" vertical={false} />
          <XAxis dataKey="label" tick={{ fill: '#355442', fontSize: 11 }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fill: '#355442', fontSize: 11 }} axisLine={false} tickLine={false} />
          <Tooltip content={<EditorialTooltip />} />
          <Legend wrapperStyle={{ fontSize: 11 }} />
          <Bar
            dataKey="co2AvoidedKg"
            name="Daily CO2e Avoided (kg)"
            fill="#2b6b44"
            radius={[6, 6, 0, 0]}
            barSize={24}
          />
          <Area
            type="monotone"
            dataKey="cumulativeCo2Kg"
            name="Cumulative CO2e (kg)"
            stroke="#059669"
            strokeWidth={2.5}
            fill="url(#co2CumulativeFill)"
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

export function MonthlyDonationTrendsChart({ data }: { data: MonthlyDonationTrend[] }) {
  if (!data || data.length === 0) {
    return <EmptyChartState message="Monthly surplus publishing and rescue trends are not available yet." />;
  }

  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e6dfd0" vertical={false} />
          <XAxis dataKey="label" tick={{ fill: '#355442', fontSize: 11 }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fill: '#355442', fontSize: 11 }} axisLine={false} tickLine={false} />
          <Tooltip content={<EditorialTooltip />} />
          <Legend wrapperStyle={{ fontSize: 11 }} />
          <Bar
            dataKey="portionsPublished"
            name="Portions Published"
            fill="#84a98c"
            radius={[6, 6, 0, 0]}
          />
          <Bar
            dataKey="mealsRescued"
            name="Meals Verified Rescued"
            fill="#143423"
            radius={[6, 6, 0, 0]}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function TopDonorsChart({ data }: { data: TopDonorContribution[] }) {
  if (!data || data.length === 0) {
    return <EmptyChartState message="Top contributing donors will appear after verified deliveries." />;
  }

  const chartData = data.map((d) => ({
    ...d,
    shortName:
      d.businessName.length > 22 ? `${d.businessName.slice(0, 20)}...` : d.businessName,
  }));

  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={chartData}
          layout="vertical"
          margin={{ top: 8, right: 20, left: 10, bottom: 0 }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#e6dfd0" horizontal={false} />
          <XAxis type="number" tick={{ fill: '#355442', fontSize: 11 }} axisLine={false} tickLine={false} />
          <YAxis
            type="category"
            dataKey="shortName"
            width={135}
            tick={{ fill: '#143423', fontSize: 11 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip content={<EditorialTooltip />} />
          <Legend wrapperStyle={{ fontSize: 11 }} />
          <Bar dataKey="mealsSaved" name="Meals Saved" fill="#143423" radius={[0, 6, 6, 0]} barSize={18} />
          <Bar dataKey="weightKg" name="Weight (kg)" fill="#059669" radius={[0, 6, 6, 0]} barSize={18} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function TopCitiesChart({ data }: { data: TopCityContribution[] }) {
  if (!data || data.length === 0) {
    return <EmptyChartState message="City-level contribution data is empty." />;
  }

  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e6dfd0" vertical={false} />
          <XAxis dataKey="city" tick={{ fill: '#143423', fontSize: 11 }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fill: '#355442', fontSize: 11 }} axisLine={false} tickLine={false} />
          <Tooltip content={<EditorialTooltip />} />
          <Legend wrapperStyle={{ fontSize: 11 }} />
          <Bar dataKey="mealsSaved" name="Meals Saved" fill="#2b6b44" radius={[6, 6, 0, 0]} barSize={32} />
          <Bar dataKey="co2AvoidedKg" name="CO2e Avoided (kg)" fill="#d97706" radius={[6, 6, 0, 0]} barSize={32} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function UserGrowthChart({
  data,
}: {
  data: Array<{
    label: string;
    donors: number;
    ngos: number;
    volunteers: number;
    cumulativeUsers: number;
  }>;
}) {
  if (!data || data.length === 0) {
    return <EmptyChartState message="User registration timeline will render as accounts join." />;
  }

  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 8, right: 14, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e6dfd0" vertical={false} />
          <XAxis dataKey="label" tick={{ fill: '#355442', fontSize: 11 }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fill: '#355442', fontSize: 11 }} axisLine={false} tickLine={false} />
          <Tooltip content={<EditorialTooltip />} />
          <Legend wrapperStyle={{ fontSize: 11 }} />
          <Bar dataKey="donors" stackId="roles" name="Donors" fill="#143423" />
          <Bar dataKey="ngos" stackId="roles" name="NGOs" fill="#059669" />
          <Bar dataKey="volunteers" stackId="roles" name="Volunteers" fill="#d97706" radius={[4, 4, 0, 0]} />
          <Line
            type="monotone"
            dataKey="cumulativeUsers"
            name="Cumulative Users"
            stroke="#0f766e"
            strokeWidth={2.5}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

export function VolunteerDeliveryChart({
  data,
}: {
  data: Array<{ label: string; deliveries: number; distanceKm: number; mealsDelivered: number }>;
}) {
  if (!data || data.length === 0) {
    return <EmptyChartState message="Completed courier deliveries and distance trends will appear here." />;
  }

  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 8, right: 14, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e6dfd0" vertical={false} />
          <XAxis dataKey="label" tick={{ fill: '#355442', fontSize: 11 }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fill: '#355442', fontSize: 11 }} axisLine={false} tickLine={false} />
          <Tooltip content={<EditorialTooltip />} />
          <Legend wrapperStyle={{ fontSize: 11 }} />
          <Bar dataKey="distanceKm" name="Distance (km)" fill="#2b6b44" radius={[6, 6, 0, 0]} barSize={24} />
          <Line
            type="monotone"
            dataKey="mealsDelivered"
            name="Meals Delivered"
            stroke="#d97706"
            strokeWidth={2.5}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
