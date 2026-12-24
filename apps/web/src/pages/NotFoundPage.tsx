import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Compass } from 'lucide-react';

export function NotFoundPage() {
  useEffect(() => {
    document.title = 'Page Not Found — DoonPeak Journeys';
  }, []);

  return (
    <main className="container" style={{ padding: '6rem 0', textAlign: 'center', maxWidth: 600 }}>
      <Compass size={42} color="#7c6125" style={{ margin: '0 auto 1rem' }} />
      <h1 style={{ fontFamily: 'var(--font-serif)', fontSize: 'clamp(2rem, 4vw, 3rem)', marginBottom: '0.75rem' }}>
        Trail Not Found (404)
      </h1>
      <p style={{ color: 'var(--ink-muted)', marginBottom: '1.75rem' }}>
        The Uttarakhand itinerary or page you are looking for may have moved or is no longer available.
      </p>
      <Link to="/" className="btn btn-dark">
        <ArrowLeft size={15} /> Back to All Packages
      </Link>
    </main>
  );
}
