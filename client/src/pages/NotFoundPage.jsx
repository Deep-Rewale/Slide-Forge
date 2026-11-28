import { Link } from 'react-router-dom';
import Container from '../components/ui/Container.jsx';
import { ButtonLink } from '../components/ui/Button.jsx';
import useDocumentTitle from '../hooks/useDocumentTitle.js';

export default function NotFoundPage() {
  useDocumentTitle('Page not found');

  return (
    <section className="flex min-h-[70vh] items-center justify-center px-5 py-20">
      <Container className="text-center">
        <p className="font-mono text-sm font-semibold tracking-widest text-ember-700">404</p>
        <h1 className="mt-4 text-4xl font-semibold text-ink-950 sm:text-5xl">This slide is missing</h1>
        <p className="mx-auto mt-4 max-w-md text-base leading-relaxed text-ink-500">
          The page you were looking for does not exist or has moved.
        </p>
        <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <ButtonLink to="/">Back to home</ButtonLink>
          <Link to="/dashboard" className="text-sm font-semibold text-ink-600 hover:text-ink-950">
            Go to dashboard →
          </Link>
        </div>
      </Container>
    </section>
  );
}
