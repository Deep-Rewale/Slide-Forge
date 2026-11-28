import Logo from '../ui/Logo.jsx';
import Container from '../ui/Container.jsx';

const FILE_TYPES = ['PDF', 'DOCX', 'XLSX', 'CSV', 'PPTX', 'TXT', 'Images'];

const LINK_GROUPS = [
  {
    title: 'Product',
    links: [
      { label: 'How it works', href: '/#how-it-works' },
      { label: 'Features', href: '/#features' },
      { label: 'Source verification', href: '/#source-verification' },
      { label: 'FAQ', href: '/#faq' },
    ],
  },
  {
    title: 'Get started',
    links: [
      { label: 'Create presentation', href: '/register' },
      { label: 'Sign in', href: '/login' },
    ],
  },
];

export default function Footer() {
  return (
    <footer className="border-t border-ink-100 bg-white">
      <Container className="py-12 sm:py-16">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
          <div className="lg:col-span-2">
            <Logo />
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-ink-500">
              Anything in. Presentation out. Turn documents, spreadsheets and images into editable
              presentations with every claim traced back to its source.
            </p>
            <div className="mt-5 flex flex-wrap gap-1.5">
              {FILE_TYPES.map((type) => (
                <span
                  key={type}
                  className="rounded-md border border-ink-100 bg-ink-50 px-2 py-1 font-mono text-[11px] font-medium text-ink-500"
                >
                  {type}
                </span>
              ))}
            </div>
          </div>

          {LINK_GROUPS.map((group) => (
            <nav key={group.title} aria-label={group.title}>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-ink-400">{group.title}</p>
              <ul className="mt-4 space-y-2.5">
                {group.links.map((link) => (
                  <li key={link.label}>
                    <a href={link.href} className="text-sm text-ink-600 transition-colors hover:text-ink-950">
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>

        <div className="mt-12 flex flex-col gap-3 border-t border-ink-100 pt-6 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-ink-400">© {new Date().getFullYear()} SlideForge. All rights reserved.</p>
          <p className="text-sm text-ink-400">Built for editable output — never flattened images.</p>
        </div>
      </Container>
    </footer>
  );
}
