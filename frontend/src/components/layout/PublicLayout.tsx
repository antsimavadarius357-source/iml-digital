/**
 * ============================================================================
 * GABARIT PUBLIC — BARRE DE NAVIGATION & PIED DE PAGE (PublicLayout.tsx)
 * ============================================================================
 * Ce composant entoure toutes les pages publiques du site vitrine :
 * 1. Header / Barre de navigation fixe en haut (version ordinateur + menu burger mobile)
 * 2. Contenu principal de la page (<Outlet />)
 * 3. Footer / Pied de page (Programmes, Espaces & Accès, Contact & Siège IML)
 *
 * POUR MODIFIER LE NUMÉRO DE TÉLÉPHONE, L'E-MAIL OU L'ADRESSE DE L'IML :
 * Aller dans la section "4. FOOTER" -> "Colonne 4 : Contact & Siège".
 * ============================================================================
 */
import { useState, useEffect, lazy, Suspense } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { 
  Menu, 
  X, 
  ArrowRight, 
  MapPin, 
  Mail, 
  Phone, 
  LogIn, 
  Clock 
} from 'lucide-react';
import ImlLogo from '../common/ImlLogo';

const AuthModal = lazy(() => import('../../features/auth/AuthModal'));

export default function PublicLayout() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalTab, setAuthModalTab] = useState<'inscription' | 'connexion'>('connexion');
  const location = useLocation();

  // Close mobile menu on route change
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  // Handle external open-auth-modal events
  useEffect(() => {
    const handleOpenAuth = (e: Event) => {
      const customEvent = e as CustomEvent<{ tab?: 'inscription' | 'connexion' }>;
      setAuthModalTab(customEvent.detail?.tab || 'connexion');
      setAuthModalOpen(true);
    };
    window.addEventListener('open-auth-modal', handleOpenAuth);
    return () => window.removeEventListener('open-auth-modal', handleOpenAuth);
  }, []);

  return (
    <div className="min-h-screen flex flex-col font-sans bg-[#FAF9F5] text-slate-900 selection:bg-[#FF5B37] selection:text-white antialiased">
      
      {/* =========================================================================
          1. HEADER / NAVBAR FLOTTANTE MODERNE
         ========================================================================= */}
      <header className="sticky top-0 z-40 bg-[#FAF9F5]/90 backdrop-blur-md border-b border-stone-200/80 transition-all">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between gap-4">
          
          {/* Logo Brand */}
          <Link to="/" className="flex items-center group py-1" title="Accueil IML Digit">
            <ImlLogo variant="icon" theme="light" size="xl" />
          </Link>

          {/* Desktop Navigation Links */}
          <nav className="hidden lg:flex items-center gap-1 xl:gap-2">
            <Link 
              to="/" 
              className={`px-3.5 py-2 rounded-full text-[13.5px] font-semibold transition-colors ${
                location.pathname === '/' ? 'text-slate-900 bg-stone-200/60' : 'text-slate-600 hover:text-slate-900 hover:bg-stone-200/40'
              }`}
            >
              Accueil
            </Link>
            
            <a 
              href="/#programmes" 
              className="px-3.5 py-2 rounded-full text-[13.5px] font-semibold text-slate-600 hover:text-slate-900 hover:bg-stone-200/40 transition-colors"
            >
              Programmes
            </a>

            <a 
              href="/#impact" 
              className="px-3.5 py-2 rounded-full text-[13.5px] font-semibold text-slate-600 hover:text-slate-900 hover:bg-stone-200/40 transition-colors"
            >
              Impact & Chiffres
            </a>

            <Link 
              to="/salle" 
              className={`px-3.5 py-2 rounded-full text-[13.5px] font-semibold transition-colors ${
                location.pathname === '/salle' || location.pathname === '/espaces' ? 'text-slate-900 bg-stone-200/60' : 'text-slate-600 hover:text-slate-900 hover:bg-stone-200/40'
              }`}
            >
              Réserver la salle
            </Link>

            <Link 
              to="/contact" 
              className={`px-3.5 py-2 rounded-full text-[13.5px] font-semibold transition-colors ${
                location.pathname === '/contact' ? 'text-slate-900 bg-stone-200/60' : 'text-slate-600 hover:text-slate-900 hover:bg-stone-200/40'
              }`}
            >
              Contact
            </Link>
          </nav>

          {/* Actions CTA (Connexion Espace Membre) */}
          <div className="hidden sm:flex items-center gap-2.5">
            <Link
              to="/connexion"
              className="px-4 py-2 rounded-full text-[13px] font-bold text-white bg-[#C83214] hover:bg-[#A8280E] transition-all flex items-center gap-2 shadow-md shadow-[#C83214]/20 hover:scale-[1.02] active:scale-[0.98]"
            >
              <LogIn className="size-4 text-white" />
              <span>Espace Membre</span>
            </Link>
          </div>

          {/* Mobile Hamburger Button (44x44px minimum) */}
          <div className="flex sm:hidden items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="size-11 rounded-xl text-slate-700 hover:bg-stone-200/60 flex items-center justify-center transition-colors cursor-pointer"
              aria-label="Menu principal"
            >
              {mobileMenuOpen ? <X className="size-6" /> : <Menu className="size-6" />}
            </button>
          </div>

        </div>

        {/* Mobile Dropdown Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-b border-stone-200/90 bg-[#FAF9F5] px-4 pt-3 pb-6 space-y-3 animate-in fade-in duration-200">
            <div className="flex flex-col space-y-1">
              <Link 
                to="/" 
                className="px-4 py-2.5 rounded-xl font-bold text-sm text-slate-800 hover:bg-stone-200/50"
              >
                Accueil
              </Link>
              <a 
                href="/#programmes" 
                onClick={() => setMobileMenuOpen(false)}
                className="px-4 py-2.5 rounded-xl font-bold text-sm text-slate-800 hover:bg-stone-200/50"
              >
                Programmes
              </a>
              <a 
                href="/#impact" 
                onClick={() => setMobileMenuOpen(false)}
                className="px-4 py-2.5 rounded-xl font-bold text-sm text-slate-800 hover:bg-stone-200/50"
              >
                Impact & Chiffres
              </a>
              <Link 
                to="/salle" 
                onClick={() => setMobileMenuOpen(false)}
                className="px-4 py-2.5 rounded-xl font-bold text-sm text-[#b32b0f] hover:bg-stone-200/50"
              >
                Réserver la salle
              </Link>
              <Link 
                to="/contact" 
                className="px-4 py-2.5 rounded-xl font-bold text-sm text-slate-800 hover:bg-stone-200/50"
              >
                Contact
              </Link>
            </div>

            <div className="pt-3 border-t border-stone-200 flex flex-col gap-2">
              <Link
                to="/connexion"
                onClick={() => setMobileMenuOpen(false)}
                className="w-full text-center py-2.5 rounded-xl font-bold text-sm bg-[#C83214] hover:bg-[#A8280E] text-white shadow-md shadow-[#C83214]/20 flex items-center justify-center gap-2 transition-all"
              >
                <LogIn className="size-4 text-white" />
                <span>Espace Membre</span>
              </Link>
            </div>
          </div>
        )}
      </header>

      {/* =========================================================================
          3. MAIN CONTENT (Child Page)
         ========================================================================= */}
      <main className="flex-1">
        <Outlet />
      </main>

      {/* =========================================================================
          4. FOOTER NOBLE & MODERNE (DESIGN REVISITÉ & ÉPURÉ)
         ========================================================================= */}
      <footer className="bg-[#0b1320] text-slate-300 pt-8 sm:pt-10 pb-6 sm:pb-8 border-t border-slate-800/80 relative overflow-hidden">
        {/* Lueur d'ambiance discrète */}
        <div className="absolute top-0 left-1/4 w-96 h-32 bg-[#FF5B37]/5 blur-3xl pointer-events-none" />
        <div className="absolute top-0 right-1/4 w-96 h-32 bg-[#23c3b1]/5 blur-3xl pointer-events-none" />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          
          <div className="grid grid-cols-2 lg:grid-cols-12 gap-x-5 gap-y-6 sm:gap-8 mb-6 sm:mb-8">
            
            {/* Colonne 1 : Présentation & Mission (Span 5) */}
            <div className="col-span-2 lg:col-span-5 space-y-3.5 sm:space-y-4 pb-5 border-b border-slate-800/70 lg:pb-0 lg:border-b-0">
              <div className="flex items-center gap-2">
                <ImlLogo variant="icon" theme="dark" size="sm" />
                <span className="font-bold text-white text-base tracking-tight">IML Digit</span>
              </div>
              <p className="text-xs sm:text-sm text-slate-400 max-w-sm leading-relaxed">
                Incubateur et accélérateur d&apos;entreprises innovantes de Libreville — Mugheli Lab. Accompagnement, structuration et accès aux financements pour les entrepreneurs gabonais.
              </p>
            </div>

            {/* Colonne 2 : Programmes d'incubation (Span 2) */}
            <div className="col-span-1 lg:col-span-2 space-y-2.5 sm:space-y-3">
              <h3 className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-white flex items-center gap-1.5">
                <span className="size-1.5 rounded-full bg-[#FF5B37] shrink-0" />
                <span>Programmes</span>
              </h3>
              <ul className="space-y-2 text-xs text-slate-300">
                <li>
                  <a href="/#programmes" className="hover:text-white transition-colors block leading-snug">
                    Programme Émergence
                  </a>
                </li>
                <li>
                  <a href="/#programmes" className="hover:text-white transition-colors block leading-snug">
                    Accélération PME &amp; Scale
                  </a>
                </li>
                <li>
                  <a href="/#programmes" className="hover:text-white transition-colors block leading-snug">
                    Filières &amp; Coopératives
                  </a>
                </li>
                <li>
                  <a href="/#methodologie" className="hover:text-white transition-colors block leading-snug">
                    Méthodologie des 4 Jalons
                  </a>
                </li>
              </ul>
            </div>

            {/* Colonne 3 : Espaces & Accès (Span 2) */}
            <div className="col-span-1 lg:col-span-2 space-y-2.5 sm:space-y-3">
              <h3 className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-white flex items-center gap-1.5">
                <span className="size-1.5 rounded-full bg-[#23c3b1] shrink-0" />
                <span>Espaces &amp; Accès</span>
              </h3>
              <ul className="space-y-2 text-xs text-slate-300">
                <li>
                  <Link to="/salle" className="text-white hover:text-[#FF8E75] font-semibold transition-colors block leading-snug">
                    Réserver une salle
                  </Link>
                </li>
                <li>
                  <Link to="/candidater" className="text-white hover:text-[#FF8E75] font-semibold transition-colors inline-flex items-center gap-1 leading-snug">
                    <span>Candidater</span>
                    <ArrowRight className="size-3 shrink-0" />
                  </Link>
                </li>
                <li>
                  <Link to="/connexion-coach" className="hover:text-white transition-colors block leading-snug">
                    Espace Coachs &amp; Mentors
                  </Link>
                </li>
                <li>
                  <Link to="/connexion" className="hover:text-white transition-colors block leading-snug">
                    Portail Entrepreneurs
                  </Link>
                </li>
                <li>
                  <a href="/#temoignages" className="hover:text-white transition-colors block leading-snug">
                    Témoignages de lauréats
                  </a>
                </li>
              </ul>
            </div>

            {/* Colonne 4 : Contact & Siège (Span 3) */}
            <div className="col-span-2 lg:col-span-3 space-y-2.5 sm:space-y-3 bg-slate-900/60 border border-slate-800/80 rounded-xl p-3.5 lg:bg-transparent lg:border-0 lg:p-0">
              <h3 className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-white flex items-center gap-1.5">
                <span className="size-1.5 rounded-full bg-amber-400 shrink-0" />
                <span>Contact &amp; Siège</span>
              </h3>
              <ul className="space-y-2 sm:space-y-2.5 text-xs text-slate-300">
                <li className="flex items-start gap-2">
                  <MapPin className="size-3.5 text-[#FF5B37] shrink-0 mt-0.5" />
                  <span>Immeuble Espace PME, Quartier Awendjé, Libreville</span>
                </li>
                <li className="flex items-center gap-2 min-w-0">
                  <Mail className="size-3.5 text-[#FF5B37] shrink-0" />
                  <a href="mailto:imlgabon2@gmail.com" className="hover:text-white transition-colors truncate">
                    imlgabon2@gmail.com
                  </a>
                </li>
                <li className="flex items-center gap-2">
                  <Phone className="size-3.5 text-[#FF5B37] shrink-0" />
                  <a href="tel:+241066648488" className="hover:text-white transition-colors">
                    +241 066 64 84 88
                  </a>
                </li>
                <li className="flex items-center gap-2 text-[11px] text-slate-300 pt-0.5">
                  <Clock className="size-3 text-slate-400 shrink-0" />
                  <span>Lun – Sam : 08h00 – 18h00</span>
                </li>
              </ul>
            </div>

          </div>

          {/* Copyright & Mentions */}
          <div className="pt-5 sm:pt-6 border-t border-slate-800/80 flex flex-col-reverse sm:flex-row items-center justify-between gap-3 sm:gap-4 text-[11px] sm:text-xs text-slate-300 text-center sm:text-left">
            <div>
              © 2026 IML Digit • Incubateur Mugheli Lab. Tous droits réservés.
            </div>
            <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
              <Link to="/contact" className="hover:text-white transition-colors">
                Support &amp; Contact
              </Link>
              <Link to="/contact" className="hover:text-white transition-colors">
                Mentions légales
              </Link>
              <Link to="/connexion" className="hover:text-white transition-colors">
                Connexion Membre
              </Link>
            </div>
          </div>

        </div>
      </footer>

      {/* Auth Modal if triggered */}
      {authModalOpen && (
        <Suspense fallback={null}>
          <AuthModal 
            isOpen={authModalOpen} 
            onClose={() => setAuthModalOpen(false)} 
            initialTab={authModalTab} 
          />
        </Suspense>
      )}

    </div>
  );
}
