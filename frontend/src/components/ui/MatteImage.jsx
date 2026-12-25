const FADES = {
  left: 'linear-gradient(to right, transparent 12%, rgb(0 0 0 / 0.18) 42%, #000 88%)',
  bottom: 'linear-gradient(to top, transparent 4%, rgb(0 0 0 / 0.3) 34%, #000 78%)',
};

/**
 * Decorative photograph that dissolves into whatever surface is behind it, so text on the
 * faded side always sits on the theme's own background.
 *
 * @param {('left'|'bottom')[]} fade  sides that dissolve
 */
export default function MatteImage({
  src,
  webp,
  fade = ['left'],
  position = '50% 50%',
  priority = false,
  className = '',
  imgClassName = '',
}) {
  return (
    <div
      className={`absolute inset-0 overflow-hidden pointer-events-none ${className}`}
      style={{ maskImage: fade.map((side) => FADES[side]).join(', '), maskComposite: 'intersect', maskRepeat: 'no-repeat' }}
      aria-hidden="true"
    >
      <picture>
        {webp && <source srcSet={webp} sizes="100vw" type="image/webp" />}
        <img
          src={src}
          alt=""
          loading={priority ? 'eager' : 'lazy'}
          fetchPriority={priority ? 'high' : undefined}
          decoding="async"
          className={`w-full h-full object-cover ${imgClassName}`}
          style={{ objectPosition: position }}
        />
      </picture>
    </div>
  );
}
