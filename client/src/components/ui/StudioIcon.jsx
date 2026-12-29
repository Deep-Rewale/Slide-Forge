const paths = {
  arrow: 'M5 12h14m-6-6 6 6-6 6',
  back: 'M19 12H5m6-6-6 6 6 6',
  external: 'M7 17 17 7M7 7h10v10',
  chevron: 'm9 6 6 6-6 6',
  chevronDown: 'm6 9 6 6 6-6',
  projects: 'M3 7V5a1 1 0 0 1 1-1h5l2 3h9a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V7Z',
  grid: 'M4 4h6v6H4Zm10 0h6v6h-6ZM4 14h6v6H4Zm10 0h6v6h-6Z',
  slides: 'M7 3h14v13M3 7h14v14H3Z',
  file: 'M6 3h8l4 4v14H6Zm8 0v5h4M9 12h6m-6 4h6',
  search: 'M20 20l-4.5-4.5M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0Z',
  plus: 'M12 5v14M5 12h14',
  check: 'm5 12 4 4L19 6',
  export: 'M12 3v12m-4-4 4 4 4-4M4 16v4h16v-4',
  home: 'm3 10 9-7 9 7v10H3Zm6 10v-6h6v6',
  eye: 'M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Zm13 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  eyeOff: 'm3 3 18 18M10 6.2a11 11 0 0 1 2-.2c6.5 0 10 6 10 6a15 15 0 0 1-3 3.4M6.3 7.7C3.5 9.5 2 12 2 12s3.5 6 10 6a11 11 0 0 0 4.2-.8',
  undo: 'M8 7 4 11l4 4m-4-4h10a5 5 0 0 1 5 5v2',
  redo: 'm16 7 4 4-4 4m4-4H10a5 5 0 0 0-5 5v2',
  edit: 'm15 5 4 4M4 20l4.7-1 11-11a1.4 1.4 0 0 0 0-2L18 4.3a1.4 1.4 0 0 0-2 0l-11 11L4 20Z',
  theme: 'M12 3a9 9 0 1 0 0 18h1.2a1.7 1.7 0 0 0 1.1-3c-.8-.7-.4-2 .7-2h2a4 4 0 0 0 4-4 9 9 0 0 0-9-9ZM7 12h.01M9 7h.01m5 0h.01m3 3h.01',
  layout: 'M3 5h18v14H3Zm0 4h18M9 9v10',
  link: 'M9.5 14.5l5-5m-6 7.7-1 1a3.5 3.5 0 0 1-5-5l4-4a3.5 3.5 0 0 1 5 0m1-2.4 1-1a3.5 3.5 0 0 1 5 5l-4 4a3.5 3.5 0 0 1-5 0',
  spark: 'M12 2l2.6 7.4L22 12l-7.4 2.6L12 22l-2.6-7.4L2 12l7.4-2.6L12 2Z',
  quality: 'M12 22s7-3.8 7-10V5l-7-3-7 3v7c0 6.2 7 10 7 10Zm-3-10 2 2 4-4',
};

export default function StudioIcon({ name, size = 18, className }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width={size} height={size} fill="none"
      stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d={paths[name]} />
    </svg>
  );
}
