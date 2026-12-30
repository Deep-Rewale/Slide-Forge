import { Link } from 'react-router-dom';
import { galleryThemes } from '../presentation/themeCatalog.js';
import { buttonClasses } from '../ui/Button.jsx';
import { Icon } from './Controls.jsx';
import { ThemeCard } from './ThemeCards.jsx';
import { Carousel, CarouselArrow, CarouselContent, CarouselItem } from './lightswind/Carousel.jsx';

const featured = [
  ['cinematic', 'cover', 'Cover'], ['studio-pop', 'conclusion', 'Conclusion'], ['data-intelligence', 'evidence', 'Evidence'],
  ['swiss-grid', 'text', 'Text layout'], ['atelier', 'image', 'Image layout'], ['minimal', 'cover', 'Cover'],
].map(([id, role, label]) => ({ theme: galleryThemes.find(theme => theme.id === id), role, label }));

export default function ExploreThemes({ galleryState, canSelect, onPreview, onSelect }) {
  return <section className="db-theme-shelf" aria-labelledby="db-explore">
    <Carousel className="db-shelf-carousel" label="Featured presentation themes" options={{ align: 'start', duration: 20 }}>
      <header className="db-theme-section-head">
        <div>
          <h2 id="db-explore">Explore themes</h2>
          <p>See how different styles handle the same story, from the cover to the data.</p>
        </div>
        <div className="db-theme-shelf-actions">
          <div className="db-theme-arrows">
            <CarouselArrow direction={-1} label="Previous themes" />
            <CarouselArrow direction={1} label="Next themes" />
          </div>
          <Link className={buttonClasses({ variant: 'secondary', size: 'sm' })} to="/dashboard/themes" state={galleryState}>
            View all themes <Icon name="arrow" size={16} />
          </Link>
        </div>
      </header>
      <CarouselContent>
        {featured.map(({ theme, role, label }, index) => <CarouselItem key={theme.id} label={`${index + 1} of ${featured.length}`}>
          <ThemeCard {...{ theme, role, label, onPreview, onSelect }} available={canSelect(theme)} />
        </CarouselItem>)}
      </CarouselContent>
    </Carousel>
  </section>;
}
