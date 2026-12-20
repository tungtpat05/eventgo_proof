import { cn } from '@/lib/utils';
import { ProductMark } from './product-mark';

export { ProductMark };

interface ProductBrandProps {
  name: string;
  subtitle?: string;
  collapsed?: boolean;
  variant?: 'monochrome' | 'lime';
  darkSurface?: boolean;
  className?: string;
}

export function ProductBrand({
  name,
  subtitle,
  collapsed = false,
  variant = 'monochrome',
  darkSurface = false,
  className,
}: ProductBrandProps) {
  const isLime = variant === 'lime';

  return (
    <span className={cn('flex min-w-0 items-center', collapsed ? 'gap-0 justify-center' : 'gap-2.5', className)}>
      <span
        className={cn(
          'flex size-8 shrink-0 items-center justify-center rounded-lg shadow-2xs',
          isLime
            ? 'bg-[var(--cust-brand-tile,#e2f051)] text-[var(--cust-brand-ink,#18181b)]'
            : 'bg-[var(--ad-primary,#181818)] text-[var(--ad-primary-fg,#ffffff)]'
        )}
      >
        <ProductMark className="size-5" />
      </span>
      <span
        className={cn(
          'min-w-0 transition-opacity duration-150',
          collapsed && 'w-0 overflow-hidden opacity-0 pointer-events-none'
        )}
      >
        <span
          className={cn(
            'block truncate text-sm font-semibold tracking-tight leading-tight',
            darkSurface ? 'text-white' : isLime ? 'text-[var(--cust-fg,#18181b)]' : 'text-[var(--ad-fg,#2c2c2c)]'
          )}
        >
          {name}
        </span>
        {subtitle && (
          <span
            className={cn(
              'block truncate text-[11px] font-medium leading-tight',
              darkSurface ? 'text-zinc-400' : 'text-[var(--cust-muted,#52525b)]'
            )}
          >
            {subtitle}
          </span>
        )}
      </span>
    </span>
  );
}
