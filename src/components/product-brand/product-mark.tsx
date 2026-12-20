import type { ComponentProps } from 'react';

/**
 * Monochrome brand mark for the console & platform.
 * Uses pure geometric currentColor fill so contrast adapts to tile/theme tokens.
 */
export function ProductMark(props: ComponentProps<'svg'>) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M10.8 4.0 H17.4 Q18.2 4.0 18.5 4.7 L19.2 6.8 Q19.4 7.6 18.5 7.6 H11.0 A1.1 1.1 0 0 0 11.0 9.8 H17.4 Q18.2 9.8 18.5 10.5 L19.2 12.6 Q19.4 13.4 18.5 13.4 H11.0 A1.1 1.1 0 0 0 11.0 15.6 H17.4 Q18.2 15.6 18.5 16.3 L19.2 18.8 Q19.5 19.6 18.6 19.6 H10.8 Q9.9 19.6 9.9 18.7 V17.4 Q9.9 16.6 9.0 16.6 H6.5 Q5.7 16.6 5.4 15.9 L4.7 13.8 Q4.5 13.0 5.4 13.0 H8.8 A1.1 1.1 0 0 0 8.8 10.8 H6.5 Q5.7 10.8 5.4 10.1 L4.7 8.0 Q4.5 7.2 5.4 7.2 H9.0 Q9.9 7.2 9.9 6.3 V4.9 Q9.9 4.0 10.8 4.0 Z" />
    </svg>
  );
}
