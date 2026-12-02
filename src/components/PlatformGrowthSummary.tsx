import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  formatCop,
  type BusinessAttractionMetric,
  type BusinessRecord,
  type MacroSector,
  type OrderRecord,
} from '../data/directory';

interface PlatformGrowthSummaryProps {
  orders: OrderRecord[];
  businesses: BusinessRecord[];
  businessMetrics: Record<string, BusinessAttractionMetric>;
  sectorSearches: Record<MacroSector, number>;
}

type TrendRange = '6m' | '12m';
type TrendMetric = 'orders' | 'gmv';
type RadarViewMode = 'combined' | 'demand' | 'conversion';

interface MonthlyTrendPoint {
  key: string;
  monthLabel: string;
  fullLabel: string;
  totalOrders: number;
  deliveredOrders: number;
  gmvCop: number;
}

interface SectorRadarPoint {
  sector: MacroSector;
  shortLabel: string;
  demandIndex: number;
  conversionIndex: number;
  overallPopularity: number;
  searches: number;
  visits: number;
  whatsappClicks: number;
  ordersCount: number;
  businessCount: number;
}

const MONTH_SHORT_ES = [
  'Ene',
  'Feb',
  'Mar',
  'Abr',
  'May',
  'Jun',
  'Jul',
  'Ago',
  'Sep',
  'Oct',
  'Nov',
  'Dic',
];

const SECTORS_ORDER: Array<{ sector: MacroSector; shortLabel: string }> = [
  { sector: 'Gastronomía', shortLabel: 'Gastronomía' },
  { sector: 'Comercio', shortLabel: 'Comercio' },
  { sector: 'Hospedaje', shortLabel: 'Hospedaje' },
  { sector: 'Turismo y Rieles', shortLabel: 'Turismo' },
  { sector: 'Servicios y Envíos', shortLabel: 'Servicios' },
];

function formatCompactCop(value: number): string {
  if (value >= 1_000_000) {
    return `$${(value / 1_000_000).toFixed(1)}M`;
  }
  if (value >= 1_000) {
    return `$${Math.round(value / 1_000)}k`;
  }
  return `$${value}`;
}

export function PlatformGrowthSummary({
  orders,
  businesses,
  businessMetrics,
  sectorSearches,
}: PlatformGrowthSummaryProps) {
  const [trendRange, setTrendRange] = useState<TrendRange>('6m');
  const [trendMetric, setTrendMetric] = useState<TrendMetric>('orders');
  const [radarMode, setRadarMode] = useState<RadarViewMode>('combined');

  // 1. Serie de tendencia 100% real basada en las órdenes registradas en vivo
  const monthlySeries = useMemo<MonthlyTrendPoint[]>(() => {
    const now = new Date();
    const totalMonths = 12;

    const liveByMonth = new Map<
      string,
      { orders: number; delivered: number; gmv: number }
    >();

    orders.forEach((o) => {
      if (o.cancelledByAdmin || o.escrowState === 'reembolsado') return;
      const d = new Date(o.createdAtTs || Date.now());
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const existing = liveByMonth.get(key) ?? {
        orders: 0,
        delivered: 0,
        gmv: 0,
      };
      existing.orders += 1;
      if (o.status === 'Entregado' || o.customerConfirmed) {
        existing.delivered += 1;
      }
      existing.gmv += o.totalAmount;
      liveByMonth.set(key, existing);
    });

    const allPoints: MonthlyTrendPoint[] = [];

    for (let i = totalMonths - 1; i >= 0; i -= 1) {
      const refDate = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${refDate.getFullYear()}-${String(refDate.getMonth() + 1).padStart(2, '0')}`;
      const live = liveByMonth.get(key) ?? { orders: 0, delivered: 0, gmv: 0 };

      const totalOrders = live.orders;
      const deliveredOrders = live.delivered;
      const gmvCop = live.gmv;
      const monthName = MONTH_SHORT_ES[refDate.getMonth()];
      const shortYear = String(refDate.getFullYear()).slice(-2);

      allPoints.push({
        key,
        monthLabel: `${monthName} '${shortYear}`,
        fullLabel: `${monthName} ${refDate.getFullYear()}`,
        totalOrders,
        deliveredOrders,
        gmvCop,
      });
    }

    return trendRange === '6m' ? allPoints.slice(-6) : allPoints;
  }, [orders, trendRange]);

  const trendStats = useMemo(() => {
    const periodOrders = monthlySeries.reduce(
      (acc, pt) => acc + pt.totalOrders,
      0,
    );
    const periodGmv = monthlySeries.reduce((acc, pt) => acc + pt.gmvCop, 0);
    const latest = monthlySeries[monthlySeries.length - 1];
    const previous = monthlySeries[monthlySeries.length - 2];
    const momOrdersPct =
      previous && previous.totalOrders > 0
        ? ((latest.totalOrders - previous.totalOrders) / previous.totalOrders) *
          100
        : 0;
    const momGmvPct =
      previous && previous.gmvCop > 0
        ? ((latest.gmvCop - previous.gmvCop) / previous.gmvCop) * 100
        : 0;
    const avgTicket = periodOrders > 0 ? Math.round(periodGmv / periodOrders) : 0;

    return {
      periodOrders,
      periodGmv,
      latestOrders: latest?.totalOrders ?? 0,
      latestGmv: latest?.gmvCop ?? 0,
      momOrdersPct,
      momGmvPct,
      avgTicket,
    };
  }, [monthlySeries]);

  // 2. Radar de Popularidad por Sector (normalizado 0–100 para comparar Demanda vs. Conversión)
  const sectorRadarData = useMemo<SectorRadarPoint[]>(() => {
    const bizById = new Map(businesses.map((b) => [b.id, b]));
    const ordersBySector = new Map<MacroSector, number>();

    orders.forEach((o) => {
      if (o.cancelledByAdmin || o.escrowState === 'reembolsado') return;
      const biz = bizById.get(o.businessId);
      if (!biz) return;
      ordersBySector.set(
        biz.sector,
        (ordersBySector.get(biz.sector) ?? 0) + 1,
      );
    });

    const rawRows = SECTORS_ORDER.map(({ sector, shortLabel }) => {
      const sectorBusinesses = businesses.filter((b) => b.sector === sector);
      const searches = sectorSearches[sector] ?? 0;
      const visits = sectorBusinesses.reduce(
        (acc, b) => acc + (businessMetrics[b.id]?.visits ?? 0),
        0,
      );
      const whatsappClicks = sectorBusinesses.reduce(
        (acc, b) => acc + (businessMetrics[b.id]?.whatsappClicks ?? 0),
        0,
      );
      const ordersCount = ordersBySector.get(sector) ?? 0;

      // Puntajes compuestos reales por sector
      const rawDemand = searches * 1.4 + visits;
      const rawConversion = whatsappClicks * 1.2 + ordersCount * 35;

      return {
        sector,
        shortLabel,
        searches,
        visits,
        whatsappClicks,
        ordersCount,
        businessCount: sectorBusinesses.length,
        rawDemand,
        rawConversion,
      };
    });

    const maxDemand = Math.max(1, ...rawRows.map((r) => r.rawDemand));
    const maxConversion = Math.max(1, ...rawRows.map((r) => r.rawConversion));

    return rawRows.map((r) => {
      const demandIndex = Math.max(
        12,
        Math.round((r.rawDemand / maxDemand) * 100),
      );
      const conversionIndex = Math.max(
        10,
        Math.round((r.rawConversion / maxConversion) * 100),
      );
      const overallPopularity = Math.round(
        demandIndex * 0.55 + conversionIndex * 0.45,
      );
      return {
        sector: r.sector,
        shortLabel: r.shortLabel,
        demandIndex,
        conversionIndex,
        overallPopularity,
        searches: r.searches,
        visits: r.visits,
        whatsappClicks: r.whatsappClicks,
        ordersCount: r.ordersCount,
        businessCount: r.businessCount,
      };
    });
  }, [businesses, businessMetrics, sectorSearches, orders]);

  const radarInsights = useMemo(() => {
    if (sectorRadarData.length === 0) {
      return { leader: null, opportunity: null };
    }
    const byPopularity = [...sectorRadarData].sort(
      (a, b) => b.overallPopularity - a.overallPopularity,
    );
    const byGap = [...sectorRadarData].sort(
      (a, b) =>
        b.demandIndex - b.conversionIndex - (a.demandIndex - a.conversionIndex),
    );
    return {
      leader: byPopularity[0],
      opportunity: byGap[0],
    };
  }, [sectorRadarData]);

  const activeMomPct =
    trendMetric === 'orders' ? trendStats.momOrdersPct : trendStats.momGmvPct;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
      {/* 1. Tendencia: Volumen Mensual de Pedidos (Monthly Order Volume) */}
      <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4">
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div className="space-y-0.5">
              <p className="text-xs font-semibold text-[#6B1724]">
                Crecimiento de la plataforma · Cisneros
              </p>
              <h2 className="font-display text-lg font-bold text-[#1D3557]">
                Volumen Mensual de Pedidos
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <div
                className="inline-flex items-center p-0.5 bg-slate-100 rounded-lg border border-slate-200"
                role="group"
                aria-label="Métrica del gráfico de tendencia"
              >
                <button
                  type="button"
                  onClick={() => setTrendMetric('orders')}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    trendMetric === 'orders'
                      ? 'bg-white text-[#1D3557] shadow-xs'
                      : 'text-slate-600 hover:text-[#1D3557]'
                  }`}
                >
                  Pedidos
                </button>
                <button
                  type="button"
                  onClick={() => setTrendMetric('gmv')}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    trendMetric === 'gmv'
                      ? 'bg-white text-[#1D3557] shadow-xs'
                      : 'text-slate-600 hover:text-[#1D3557]'
                  }`}
                >
                  GMV COP
                </button>
              </div>

              <div
                className="inline-flex items-center p-0.5 bg-slate-100 rounded-lg border border-slate-200"
                role="group"
                aria-label="Periodo del gráfico de tendencia"
              >
                <button
                  type="button"
                  onClick={() => setTrendRange('6m')}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    trendRange === '6m'
                      ? 'bg-[#6B1724] text-white'
                      : 'text-slate-600 hover:text-[#1D3557]'
                  }`}
                >
                  6M
                </button>
                <button
                  type="button"
                  onClick={() => setTrendRange('12m')}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    trendRange === '12m'
                      ? 'bg-[#6B1724] text-white'
                      : 'text-slate-600 hover:text-[#1D3557]'
                  }`}
                >
                  12M
                </button>
              </div>
            </div>
          </div>

          {/* Resumen numérico limpio con tipografía tabular sin cápsulas */}
          <div className="flex flex-wrap items-baseline justify-between gap-3 border-y border-slate-100 py-3">
            <div className="flex items-baseline gap-3">
              <span className="font-mono text-2xl sm:text-3xl font-extrabold text-[#1D3557] tabular-nums">
                {trendMetric === 'orders'
                  ? trendStats.periodOrders.toLocaleString('es-CO')
                  : formatCompactCop(trendStats.periodGmv)}
              </span>
              <span
                className={`font-mono text-xs font-bold tabular-nums ${
                  activeMomPct >= 0 ? 'text-[#1B4332]' : 'text-[#6B1724]'
                }`}
              >
                {activeMomPct >= 0 ? '▲' : '▼'}{' '}
                {Math.abs(activeMomPct).toFixed(1)}% vs mes anterior
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 font-mono tabular-nums">
              <span>
                Mes actual:{' '}
                <strong className="text-[#1D3557]">
                  {trendStats.latestOrders} pedidos
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Ticket prom.:{' '}
                <strong className="text-[#1B4332]">
                  {formatCop(trendStats.avgTicket)}
                </strong>
              </span>
            </div>
          </div>
        </div>

        {/* Gráfico AreaChart Recharts */}
        <div className="w-full h-[270px] sm:h-[290px]">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={monthlySeries}
              margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
            >
              <defs>
                <linearGradient id="atenntoOrdersFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#6B1724" stopOpacity={0.22} />
                  <stop offset="95%" stopColor="#6B1724" stopOpacity={0.01} />
                </linearGradient>
                <linearGradient id="atenntoDeliveredFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#1B4332" stopOpacity={0.16} />
                  <stop offset="95%" stopColor="#1B4332" stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke="#E2E8F0"
              />
              <XAxis
                dataKey="monthLabel"
                tick={{ fontSize: 11, fill: '#475569' }}
                axisLine={{ stroke: '#CBD5E1' }}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 11, fill: '#475569' }}
                axisLine={false}
                tickLine={false}
                width={trendMetric === 'gmv' ? 54 : 36}
                tickFormatter={(val: number) =>
                  trendMetric === 'gmv' ? formatCompactCop(val) : String(val)
                }
              />
              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload || payload.length === 0) return null;
                  const point = payload[0]?.payload as MonthlyTrendPoint;
                  if (!point) return null;
                  const completionPct =
                    point.totalOrders > 0
                      ? Math.round(
                          (point.deliveredOrders / point.totalOrders) * 100,
                        )
                      : 0;
                  return (
                    <div className="bg-white border border-slate-200 rounded-lg p-3 shadow-md text-xs space-y-1">
                      <p className="font-bold text-[#1D3557]">
                        {point.fullLabel}
                      </p>
                      <p className="font-mono text-slate-700 tabular-nums">
                        Pedidos totales:{' '}
                        <strong className="text-[#6B1724]">
                          {point.totalOrders}
                        </strong>
                      </p>
                      <p className="font-mono text-slate-700 tabular-nums">
                        Entregados:{' '}
                        <strong className="text-[#1B4332]">
                          {point.deliveredOrders} ({completionPct}%)
                        </strong>
                      </p>
                      <p className="font-mono text-slate-700 tabular-nums">
                        Volumen GMV:{' '}
                        <strong className="text-[#1D3557]">
                          {formatCop(point.gmvCop)}
                        </strong>
                      </p>
                    </div>
                  );
                }}
              />
              <Legend
                wrapperStyle={{ fontSize: 11, paddingTop: 8 }}
                iconType="circle"
              />
              {trendMetric === 'orders' ? (
                <>
                  <Area
                    type="monotone"
                    dataKey="totalOrders"
                    name="Pedidos recibidos"
                    stroke="#6B1724"
                    strokeWidth={2.5}
                    fill="url(#atenntoOrdersFill)"
                    activeDot={{ r: 5, fill: '#6B1724', stroke: '#ffffff', strokeWidth: 2 }}
                  />
                  <Area
                    type="monotone"
                    dataKey="deliveredOrders"
                    name="Pedidos entregados"
                    stroke="#1B4332"
                    strokeWidth={2}
                    strokeDasharray="4 4"
                    fill="url(#atenntoDeliveredFill)"
                    activeDot={{ r: 4, fill: '#1B4332', stroke: '#ffffff', strokeWidth: 2 }}
                  />
                </>
              ) : (
                <Area
                  type="monotone"
                  dataKey="gmvCop"
                  name="Volumen mensual (COP)"
                  stroke="#1D3557"
                  strokeWidth={2.5}
                  fill="url(#atenntoOrdersFill)"
                  activeDot={{ r: 5, fill: '#1D3557', stroke: '#ffffff', strokeWidth: 2 }}
                />
              )}
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* 2. Radar de Popularidad por Sector (Sector Popularity Radar Graph) */}
      <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4">
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
            <div className="space-y-0.5">
              <p className="text-xs font-semibold text-[#1B4332]">
                Índice relativo (0–100) · 5 sectores
              </p>
              <h2 className="font-display text-lg font-bold text-[#1D3557]">
                Popularidad por Sector
              </h2>
            </div>

            <div
              className="inline-flex items-center p-0.5 bg-slate-100 rounded-lg border border-slate-200 shrink-0"
              role="group"
              aria-label="Capas del radar de sectores"
            >
              {(
                [
                  { id: 'combined', label: 'Comparar' },
                  { id: 'demand', label: 'Demanda' },
                  { id: 'conversion', label: 'Pedidos' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setRadarMode(opt.id)}
                  className={`px-2 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    radarMode === opt.id
                      ? 'bg-white text-[#1D3557] shadow-xs'
                      : 'text-slate-600 hover:text-[#1D3557]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Gráfico RadarChart Recharts */}
        <div className="w-full h-[270px] sm:h-[280px]">
          <ResponsiveContainer width="100%" height="100%">
            <RadarChart
              cx="50%"
              cy="50%"
              outerRadius="72%"
              data={sectorRadarData}
            >
              <PolarGrid stroke="#CBD5E1" strokeDasharray="3 3" />
              <PolarAngleAxis
                dataKey="shortLabel"
                tick={{ fontSize: 11, fill: '#1D3557', fontWeight: 600 }}
              />
              <PolarRadiusAxis
                angle={90}
                domain={[0, 100]}
                tick={{ fontSize: 10, fill: '#64748B' }}
                tickCount={4}
              />
              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload || payload.length === 0) return null;
                  const row = payload[0]?.payload as SectorRadarPoint;
                  if (!row) return null;
                  return (
                    <div className="bg-white border border-slate-200 rounded-lg p-3 shadow-md text-xs space-y-1">
                      <p className="font-bold text-[#1D3557]">
                        {row.sector} ({row.businessCount} locales)
                      </p>
                      <p className="font-mono text-slate-700 tabular-nums">
                        Demanda / Tráfico:{' '}
                        <strong className="text-[#1D3557]">
                          {row.demandIndex}/100
                        </strong>{' '}
                        ({row.searches} búsq. · {row.visits} vis.)
                      </p>
                      <p className="font-mono text-slate-700 tabular-nums">
                        Conversión / Órdenes:{' '}
                        <strong className="text-[#6B1724]">
                          {row.conversionIndex}/100
                        </strong>{' '}
                        ({row.whatsappClicks} WA · {row.ordersCount} órd.)
                      </p>
                    </div>
                  );
                }}
              />
              {(radarMode === 'combined' || radarMode === 'demand') && (
                <Radar
                  name="Demanda y tráfico"
                  dataKey="demandIndex"
                  stroke="#1D3557"
                  strokeWidth={2}
                  fill="#1D3557"
                  fillOpacity={radarMode === 'combined' ? 0.18 : 0.3}
                />
              )}
              {(radarMode === 'combined' || radarMode === 'conversion') && (
                <Radar
                  name="Conversión y pedidos"
                  dataKey="conversionIndex"
                  stroke="#6B1724"
                  strokeWidth={2.2}
                  fill="#6B1724"
                  fillOpacity={radarMode === 'combined' ? 0.24 : 0.32}
                />
              )}
              <Legend
                wrapperStyle={{ fontSize: 11, paddingTop: 4 }}
                iconType="circle"
              />
            </RadarChart>
          </ResponsiveContainer>
        </div>

        {/* Lectura accionable en texto limpio sin tarjetas anidadas */}
        {radarInsights.leader && (
          <div className="border-t border-slate-100 pt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            <span>
              Sector líder:{' '}
              <strong className="text-[#1D3557]">
                {radarInsights.leader.sector}
              </strong>{' '}
              <span className="font-mono tabular-nums text-[#1B4332]">
                ({radarInsights.leader.overallPopularity}/100)
              </span>
            </span>
            {radarInsights.opportunity &&
              radarInsights.opportunity.sector !==
                radarInsights.leader.sector && (
                <span>
                  Mayor potencial:{' '}
                  <strong className="text-[#6B1724]">
                    {radarInsights.opportunity.sector}
                  </strong>
                </span>
              )}
          </div>
        )}
      </div>
    </div>
  );
}
