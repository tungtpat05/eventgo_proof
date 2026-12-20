import { cn } from '@/lib/utils';
import { ProductMark } from './product-mark';

interface ProductBrandProps {
  name: string;
  collapsed?: boolean;
  className?: string;
}

export function ProductBrand({ name, collapsed = false, className }: ProductBrandProps) {
  return (
    <span className={cn('flex min-w-0 items-center gap-2.5', className)}>
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[var(--ad-primary,#181818)] text-[var(--ad-primary-fg,#ffffff)]">
        <ProductMark className="size-5" />
      </span>
      <span
        className={cn(
          'truncate text-sm font-semibold tracking-tight text-[var(--ad-fg,#2c2c2c)] transition-opacity duration-150',
          collapsed && 'opacity-0 pointer-events-none'
        )}
      >
        {name}
      </span>
    </span>
  );
}
