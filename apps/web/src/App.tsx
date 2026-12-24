import { useEffect } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { Footer, Navbar } from './components/Layout';
import { SubscribePopup } from './components/SubscribePopup';
import { HomePage } from './pages/HomePage';
import { NotFoundPage } from './pages/NotFoundPage';
import { PackageDetailPage } from './pages/PackageDetailPage';
import { captureAttributionFromUrl } from './lib/attribution';

function AttributionTracker() {
  const location = useLocation();
  useEffect(() => {
    captureAttributionFromUrl();
    if (location.hash) {
      const targetId = location.hash.slice(1);
      const timer = window.setTimeout(() => {
        const el = document.getElementById(targetId);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth' });
        }
      }, 60);
      return () => window.clearTimeout(timer);
    }
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [location.pathname, location.search, location.hash]);
  return null;
}

export function App() {
  return (
    <BrowserRouter>
      <AttributionTracker />
      <Navbar />
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/packages/:slug" element={<PackageDetailPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
      <Footer />
      <SubscribePopup />
    </BrowserRouter>
  );
}
