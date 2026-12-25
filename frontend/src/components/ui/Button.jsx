import { forwardRef } from 'react';
import { Loader2 } from 'lucide-react';

const VARIANTS = {
  // Brand Crimson Primary Action
  primary:
    'bg-[#D91F2B] hover:bg-[#F02E3A] active:bg-[#B81520] text-white shadow-sm shadow-[#D91F2B]/25 border border-transparent font-semibold',
  
  // Elevated Surface Secondary Action
  secondary:
    'bg-theme-elevated hover:bg-theme-hover active:bg-theme-sunken text-theme-primary border border-theme-medium hover:border-theme-strong shadow-sm font-medium',
  
  // Clean Outlined Action
  outline:
    'bg-transparent hover:bg-theme-elevated active:bg-theme-sunken text-theme-primary border border-theme-medium hover:border-theme-strong font-medium',
  
  // Minimal Ghost Action
  ghost:
    'bg-transparent hover:bg-theme-elevated active:bg-theme-sunken text-theme-secondary hover:text-theme-primary border border-transparent font-medium',
  
  // Destructive Alert Action
  destructive:
    'bg-[#D91F2B]/15 hover:bg-[#D91F2B]/25 active:bg-[#D91F2B]/35 text-ink-red border border-[#D91F2B]/30 font-medium',
  
  // Grounded Research Emerald Variant
  emerald:
    'bg-emerald-700 hover:bg-emerald-600 active:bg-emerald-800 text-white shadow-sm shadow-emerald-600/20 border border-transparent font-semibold',
  
  // Voice Cadence Amber Variant
  amber:
    'bg-amber-500 hover:bg-amber-400 active:bg-amber-600 text-black shadow-sm shadow-amber-500/20 border border-transparent font-bold',
};

// Phones get 44px touch targets; pointers get tighter controls.
const SIZES = {
  sm: 'h-11 sm:h-9 px-3.5 text-sm gap-1.5 rounded-lg',
  md: 'h-11 px-4 text-sm gap-2 rounded-xl',
  lg: 'h-12 px-5 text-base gap-2.5 rounded-xl',
  xl: 'min-h-14 px-7 py-3 text-base md:text-lg gap-3 rounded-2xl',
  icon: 'w-11 h-11 p-0 rounded-xl',
  'icon-sm': 'w-11 h-11 sm:w-9 sm:h-9 p-0 rounded-lg',
};

const Button = forwardRef(function Button(
  {
    children,
    variant = 'primary',
    size = 'md',
    isLoading = false,
    disabled = false,
    className = '',
    icon: Icon,
    iconRight: IconRight,
    type = 'button',
    ...props
  },
  ref
) {
  const variantClasses = VARIANTS[variant] || VARIANTS.primary;
  const sizeClasses = SIZES[size] || SIZES.md;
  const isDisabled = disabled || isLoading;

  return (
    <button
      ref={ref}
      type={type}
      disabled={isDisabled}
      aria-busy={isLoading || undefined}
      className={`relative inline-flex items-center justify-center select-none cursor-pointer transition-[background-color,border-color,color,box-shadow,transform] duration-150 ease-standard active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed ${variantClasses} ${sizeClasses} ${className}`}
      {...props}
    >
      {isLoading ? (
        <>
          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
          {children && <span>{children}</span>}
        </>
      ) : (
        <>
          {Icon && <Icon className="w-4 h-4 shrink-0" />}
          {children && <span>{children}</span>}
          {IconRight && <IconRight className="w-4 h-4 shrink-0" />}
        </>
      )}
    </button>
  );
});

export default Button;
