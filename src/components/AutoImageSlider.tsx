import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ResilientImage } from './ResilientImage';
import { sanitizeClientImageUrl } from '../utils/siteSettings';

export interface AutoImageSliderProps {
  /** Lista ordenada de imágenes configuradas desde Torre de Control */
  images?: string[];
  /** Imagen original por defecto cuando el espacio está vacío */
  fallbackSrc: string;
  alt: string;
  fallbackLabel?: string;
  /** Intervalo en segundos para el pase automático (por defecto 5s) */
  intervalSeconds?: number;
  /** Activa o pausa el pase automático */
  autoPlay?: boolean;
  /** Clases de tamaño/altura heredadas del marco contenedor */
  className?: string;
  /** Clases opcionales de encuadre (ej. object-top) sin alterar w-full h-full object-cover */
  imageClassName?: string;
  /** Capas superpuestas existentes (degradados y textos) */
  children?: ReactNode;
}

export function AutoImageSlider({
  images,
  fallbackSrc,
  alt,
  fallbackLabel = 'ATENNTO · Cisneros',
  intervalSeconds = 5,
  autoPlay = true,
  className = '',
  imageClassName = '',
  children,
}: AutoImageSliderProps) {
  const slides = useMemo(() => {
    const cleaned = (images ?? [])
      .map((url) => sanitizeClientImageUrl(url))
      .filter((url): url is string => Boolean(url));
    return cleaned.length > 0 ? cleaned : [fallbackSrc];
  }, [images, fallbackSrc]);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [isHovered, setIsHovered] = useState(false);

  const safeIndex = slides.length > 0 ? currentIndex % slides.length : 0;
  const clampedIntervalMs =
    Math.max(2, Math.min(30, Math.round(Number(intervalSeconds) || 5))) * 1000;

  useEffect(() => {
    setCurrentIndex(0);
  }, [slides.length]);

  useEffect(() => {
    if (slides.length <= 1 || !autoPlay || isHovered) return;
    const timer = window.setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % slides.length);
    }, clampedIntervalMs);
    return () => window.clearInterval(timer);
  }, [slides.length, autoPlay, isHovered, clampedIntervalMs]);

  if (slides.length <= 1) {
    return (
      <div className={`relative w-full h-full ${className}`}>
        <ResilientImage
          src={slides[0]}
          alt={alt}
          fallbackLabel={fallbackLabel}
          className={`w-full h-full object-cover ${imageClassName} ${className}`.trim()}
        />
        {children}
      </div>
    );
  }

  return (
    <div
      className={`relative w-full h-full overflow-hidden ${className}`}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      {slides.map((src, idx) => {
        const isActive = idx === safeIndex;
        return (
          <div
            key={`${idx}-${src.slice(0, 48)}`}
            aria-hidden={!isActive}
            className={`absolute inset-0 transition-opacity duration-700 ease-in-out ${
              isActive
                ? 'opacity-100 z-[1]'
                : 'opacity-0 z-0 pointer-events-none'
            }`}
          >
            <ResilientImage
              src={src}
              alt={idx === 0 ? alt : `${alt} (${idx + 1})`}
              fallbackLabel={fallbackLabel}
              className={`w-full h-full object-cover ${imageClassName}`.trim()}
            />
          </div>
        );
      })}

      {/* Puntos indicadores discretos en esquina superior derecha (nunca tapan los textos inferiores) */}
      <div
        role="tablist"
        aria-label="Indicadores de galería"
        className="absolute top-3 right-3 z-20 flex items-center gap-1.5 rounded-full bg-black/35 backdrop-blur-[2px] px-2 py-1"
      >
        {slides.map((_, idx) => {
          const isActive = idx === safeIndex;
          return (
            <button
              key={idx}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-label={`Ver imagen ${idx + 1} de ${slides.length}`}
              onClick={() => setCurrentIndex(idx)}
              className={`h-1.5 rounded-full transition-all duration-300 ${
                isActive
                  ? 'w-4 bg-white'
                  : 'w-1.5 bg-white/50 hover:bg-white/80'
              }`}
            />
          );
        })}
      </div>

      {children}
    </div>
  );
}
