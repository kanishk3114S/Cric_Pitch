import useAuthStore from '../../store/useAuthStore';
import { getGoogleSignInUrl } from '../../services/api';

export function GoogleMark({ className = 'w-5 h-5' }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true" focusable="false">
      <path fill="#EA4335" d="M24 9.5c3.5 0 6.7 1.2 9.2 3.6l6.9-6.9C35.9 2.4 30.5 0 24 0 14.6 0 6.5 5.4 2.6 13.2l8 6.2C12.4 13.7 17.7 9.5 24 9.5z" />
      <path fill="#4285F4" d="M47 24.6c0-1.6-.2-3.1-.4-4.6H24v9h12.9c-.6 3-2.2 5.5-4.8 7.2l7.7 6C44.3 38 47 31.9 47 24.6z" />
      <path fill="#FBBC05" d="M10.5 28.6A14.5 14.5 0 0 1 9.8 24c0-1.6.3-3.1.8-4.6l-8-6.2A24 24 0 0 0 0 24c0 3.9.9 7.5 2.6 10.8l7.9-6.2z" />
      <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.2 1.4-4.9 2.3-8.2 2.3-6.3 0-11.6-4.2-13.5-9.9l-8 6.2C6.5 42.6 14.6 48 24 48z" />
    </svg>
  );
}

const SIZES = {
  sm: 'h-11 sm:h-10 px-4 text-sm gap-2 rounded-lg',
  lg: 'h-14 px-7 text-base gap-3 rounded-2xl',
};

/** Link that starts Google sign-in, saving the current drafts and results first. */
export default function GoogleSignInButton({
  children = 'Continue with Google',
  redirectTo = '/hub',
  connectDocs = false,
  size = 'lg',
  className = '',
}) {
  const signIn = useAuthStore((s) => s.signIn);
  return (
    <a
      href={getGoogleSignInUrl({ redirectTo, connectDocs })}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        signIn({ redirectTo, connectDocs });
      }}
      className={`inline-flex items-center justify-center font-semibold whitespace-nowrap bg-white text-[#1f1f1f] border border-[#747775] shadow-sm hover:bg-[#f2f5fb] active:scale-[0.98] transition-[background-color,transform] duration-150 ${SIZES[size]} ${className}`}
    >
      <GoogleMark className={size === 'sm' ? 'w-4 h-4' : 'w-5 h-5'} />
      <span>{children}</span>
    </a>
  );
}
