export default function Card({ as: Tag = 'div', className = '', interactive = false, children, ...props }) {
  return (
    <Tag
      className={[
        'rounded-xl border border-ink-100 bg-white',
        interactive
          ? 'transition-all duration-200 hover:border-ink-200 hover:shadow-[0_4px_16px_-8px_rgba(10,13,18,0.25)]'
          : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...props}
    >
      {children}
    </Tag>
  );
}
