interface BrandMarkProps {
  subtitle?: string;
  size?: 'sm' | 'lg';
}

export function BrandMark({ subtitle, size = 'sm' }: BrandMarkProps) {
  const iconBox = size === 'lg' ? 'w-11 h-11 rounded-xl' : 'w-8 h-8 rounded-lg';
  const titleClass =
    size === 'lg'
      ? 'text-2xl font-bold tracking-tight text-[#0F172A]'
      : 'text-base font-bold tracking-tight text-[#0F172A]';

  return (
    <div className="inline-flex items-center gap-3 select-none shrink-0">
      <div
        className={`${iconBox} bg-[#0F172A] flex items-center justify-center shadow-sm shrink-0`}
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 32 32"
          fill="none"
          className={size === 'lg' ? 'w-6 h-6' : 'w-4.5 h-4.5'}
        >
          <path
            d="M8 9.5C8 8.67157 8.67157 8 9.5 8H24L21.5 12.5H12.5V15.5H20L17.5 19.5H12.5V24H8V9.5Z"
            fill="#FFFFFF"
          />
          <path
            d="M21 20.5L25.5 24H18.5L21 20.5Z"
            fill="#3B82F6"
          />
        </svg>
      </div>
      <div className="flex flex-col leading-none">
        <span className={`${titleClass} tracking-wide whitespace-nowrap`}>FLASHBAK</span>
        {subtitle && (
          <span className="text-[11px] font-medium text-[#64748B] mt-1 whitespace-nowrap">
            {subtitle}
          </span>
        )}
      </div>
    </div>
  );
}
