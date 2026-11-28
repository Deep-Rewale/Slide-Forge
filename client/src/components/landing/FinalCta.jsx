import Container from '../ui/Container.jsx';
import { ButtonLink } from '../ui/Button.jsx';
import Reveal from './Reveal.jsx';

export default function FinalCta() {
  return (
    <section className="bg-ink-950">
      <Container className="py-16 text-center sm:py-20 lg:py-24">
        <Reveal>
          <h2 className="mx-auto max-w-3xl text-4xl font-semibold leading-[1.08] text-white sm:text-5xl">
            Anything in. <span className="text-ember-400">Presentation out.</span>
          </h2>
          <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-ink-300 sm:text-lg">
            Upload a file, choose your presentation type and style, then preview, refine and download an
            editable deck.
          </p>
          <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <ButtonLink to="/register" size="lg" className="w-full sm:w-auto">
              Create your first presentation
            </ButtonLink>
            <ButtonLink to="/login" variant="secondary" size="lg" className="w-full sm:w-auto">
              Sign in
            </ButtonLink>
          </div>
        </Reveal>
      </Container>
    </section>
  );
}
