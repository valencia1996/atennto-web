import { Suspense, lazy, type ComponentProps } from 'react';
import { Loader2, MapPin } from 'lucide-react';

const CheckoutLocationMapLazy = lazy(() =>
  import('./LeafletMapViews').then((m) => ({ default: m.CheckoutLocationMap })),
);
const SuperadminBusinessesMapLazy = lazy(() =>
  import('./LeafletMapViews').then((m) => ({
    default: m.SuperadminBusinessesMap,
  })),
);
const CourierRouteMapLazy = lazy(() =>
  import('./LeafletMapViews').then((m) => ({ default: m.CourierRouteMap })),
);
const CustomerLiveTrackerMapLazy = lazy(() =>
  import('./LeafletMapViews').then((m) => ({
    default: m.CustomerLiveTrackerMap,
  })),
);
const LiveOperationsMapLazy = lazy(() =>
  import('./LiveOperationsMap').then((m) => ({ default: m.LiveOperationsMap })),
);
const PublicCisnerosMapViewLazy = lazy(() =>
  import('./PublicCisnerosMapView').then((m) => ({
    default: m.PublicCisnerosMapView,
  })),
);
const CourierGpsHistoryPanelLazy = lazy(() =>
  import('./CourierGpsHistoryPanel').then((m) => ({
    default: m.CourierGpsHistoryPanel,
  })),
);

function MapLoadingPlaceholder({
  heightClass = 'h-52 sm:h-56',
  label = 'Cargando mapa de Cisneros...',
}: {
  heightClass?: string;
  label?: string;
}) {
  return (
    <div
      className={`${heightClass} w-full rounded-xl border border-slate-200 bg-slate-100 flex flex-col items-center justify-center gap-2 text-slate-600`}
      role="status"
      aria-live="polite"
    >
      <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#1D3557]">
        <Loader2 className="w-4 h-4 animate-spin text-[#6B1724]" aria-hidden="true" />
        <span>{label}</span>
      </div>
      <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
        <MapPin className="w-3 h-3" aria-hidden="true" />
        <span>Optimizado para señal móvil</span>
      </span>
    </div>
  );
}

export function LazyCheckoutLocationMap(
  props: ComponentProps<typeof CheckoutLocationMapLazy>,
) {
  return (
    <Suspense
      fallback={
        <MapLoadingPlaceholder
          heightClass="h-52 sm:h-56"
          label="Cargando selector de ubicación..."
        />
      }
    >
      <CheckoutLocationMapLazy {...props} />
    </Suspense>
  );
}

export function LazySuperadminBusinessesMap(
  props: ComponentProps<typeof SuperadminBusinessesMapLazy>,
) {
  return (
    <Suspense
      fallback={
        <MapLoadingPlaceholder
          heightClass="h-[380px] sm:h-[460px]"
          label="Cargando mapa de calibración..."
        />
      }
    >
      <SuperadminBusinessesMapLazy {...props} />
    </Suspense>
  );
}

export function LazyCourierRouteMap(
  props: ComponentProps<typeof CourierRouteMapLazy>,
) {
  return (
    <Suspense
      fallback={
        <MapLoadingPlaceholder
          heightClass="h-56 sm:h-64"
          label="Cargando ruta de entrega..."
        />
      }
    >
      <CourierRouteMapLazy {...props} />
    </Suspense>
  );
}

export function LazyCustomerLiveTrackerMap(
  props: ComponentProps<typeof CustomerLiveTrackerMapLazy>,
) {
  return (
    <Suspense
      fallback={
        <MapLoadingPlaceholder
          heightClass="h-64 sm:h-72"
          label="Cargando mapa de rastreo..."
        />
      }
    >
      <CustomerLiveTrackerMapLazy {...props} />
    </Suspense>
  );
}

export function LazyLiveOperationsMap(
  props: ComponentProps<typeof LiveOperationsMapLazy>,
) {
  return (
    <Suspense
      fallback={
        <MapLoadingPlaceholder
          heightClass={props.heightClassName ?? 'h-[420px] sm:h-[480px]'}
          label="Cargando mapa operativo..."
        />
      }
    >
      <LiveOperationsMapLazy {...props} />
    </Suspense>
  );
}

export function LazyPublicCisnerosMapView(
  props: ComponentProps<typeof PublicCisnerosMapViewLazy>,
) {
  return (
    <Suspense
      fallback={
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <MapLoadingPlaceholder
            heightClass="h-[68dvh] min-h-[440px]"
            label="Cargando mapa interactivo de Cisneros..."
          />
        </div>
      }
    >
      <PublicCisnerosMapViewLazy {...props} />
    </Suspense>
  );
}

export function LazyCourierGpsHistoryPanel(
  props: ComponentProps<typeof CourierGpsHistoryPanelLazy>,
) {
  return (
    <Suspense
      fallback={
        <MapLoadingPlaceholder
          heightClass="h-[440px]"
          label="Cargando historial de rutas GPS..."
        />
      }
    >
      <CourierGpsHistoryPanelLazy {...props} />
    </Suspense>
  );
}
