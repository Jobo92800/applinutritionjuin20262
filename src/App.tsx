import React, { useState } from 'react';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { DataProvider } from './contexts/DataContext';
import { isSupabaseConfigured, isProduction } from './lib/supabase';
import LoginForm from './components/LoginForm';
import PasswordResetPage from './components/PasswordResetPage';
import OnboardingModal from './components/OnboardingModal';
import QuestionsDuPalier from './components/QuestionsDuPalier';
import { profilRenseigne } from './lib/palierDuProfil';
import Layout from './components/Layout';
import Dashboard from './components/Dashboard';
import RecipeList from './components/RecipeList';
import Parcours from './components/Parcours';
import MonProfil from './components/MonProfil';
import Aide from './components/Aide';
import MealCalendar from './components/MealCalendar';
import ShoppingList from './components/ShoppingList';
import ProgressTracking from './components/ProgressTracking';
import AdminPanel from './components/AdminPanel';
import AccountProfile from './components/AccountProfile';
import ConditionsAbonnement from './components/ConditionsAbonnement';
import FoodAnalysis from './components/FoodAnalysis';
import { releverLAcces, type EtatDacces } from './lib/accesApi';
import { verrouiller } from './lib/acces';
import AccesTermine from './components/AccesTermine';
import { ANALYSE_PHOTO, CELEBRATION_BADGES, VERROU_ACCES } from './lib/fonctionnalites';
import BadgeCelebration from './components/BadgeCelebration';
import VisiteGuidee from './components/VisiteGuidee';

function AppContent() {
  const { user, isLoading, completeOnboarding } = useAuth();
  // Une notification ouvre directement la bonne page : /?page=podcasts
  /* `food-analysis` n'y est que si la fonctionnalité est ouverte : sinon
     l'adresse `?page=food-analysis` retombe sur l'accueil. */
  const PAGES = ['dashboard', 'recipes', 'podcasts', 'profil', 'calendar', 'shopping', 'progress',
    ...(ANALYSE_PHOTO ? ['food-analysis'] : []), 'account', 'aide', 'admin', 'cgv'];
  const pageDemandee = new URLSearchParams(window.location.search).get('page');
  const [currentPage, setCurrentPage] = useState(pageDemandee && PAGES.includes(pageDemandee) ? pageDemandee : 'dashboard');
  const [showPasswordReset, setShowPasswordReset] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  /*
    Les quatre questions du Palier, posées aux clientes dont le profil est
    resté vide. Un état séparé de `showOnboarding` : ce ne sont pas les
    mêmes clientes, ni les mêmes questions. Voir `QuestionsDuPalier`.
  */
  const [questionsDuPalier, setQuestionsDuPalier] = useState(false);

  /*
    La visite guidée.

    Elle s'enchaîne sur le questionnaire d'inscription — c'est le seul moment
    où l'on est sûr que la cliente découvre l'application, et qu'elle est
    encore attentive. Ensuite, elle ne se rouvre que si on la demande, depuis
    l'Aide.

    Rien n'est enregistré en base : la visite ne se déclenche d'elle-même
    qu'une fois, dans la foulée du questionnaire. Pas de colonne, pas de
    script SQL, et aucun risque qu'elle resurgisse un matin chez une cliente
    qui l'a déjà vue.
  */
  const [visiteOuverte, setVisiteOuverte] = useState(false);
  /* Le menu, que la visite ouvre le temps d'une étape (voir Layout). */
  const [menuVisite, setMenuVisite] = useState(false);

  // Vérifier si nous sommes sur une page de réinitialisation de mot de passe
  React.useEffect(() => {
    try {
      const urlParams = new URLSearchParams(window.location.search);
      const hashParams = new URLSearchParams(window.location.hash.substring(1));
      const type = urlParams.get('type') || hashParams.get('type');
      const accessToken = urlParams.get('access_token') || hashParams.get('access_token');

      if (type === 'recovery' && accessToken) {
        setShowPasswordReset(true);
      }
    } catch (error) {
      console.error('Error checking URL params:', error);
    }
  }, []);

  /*
    L'accès : une fois connectée, on demande au serveur jusqu'à quand
    l'application lui est ouverte. Le serveur lit la cure dans la base de
    l'application thérapeute, inscrit la date sur le profil, et renvoie les
    deux droits — la cure et l'abonnement.

    TROIS ÉTATS, ET LA DIFFÉRENCE EST VITALE :
      `undefined` — on n'a pas encore demandé, ou la réponse n'est pas là ;
      `null`      — on a demandé et on n'a pas pu savoir (réseau, serveur) ;
      un objet    — on sait.

    Seul le troisième autorise à fermer la porte. Si l'appel échoue, il
    échoue en silence et l'application reste ouverte : ne pas savoir n'est
    pas une raison de mettre quelqu'un dehors. C'est la même règle que dans
    `accesApi.ts`, et elle doit rester vraie des deux côtés.
  */
  const [acces, setAcces] = React.useState<EtatDacces | null | undefined>(undefined);
  React.useEffect(() => {
    if (!user?.id) {
      setAcces(undefined);
      return;
    }
    let vivant = true;
    void releverLAcces().then((lu) => { if (vivant) setAcces(lu ?? null); });
    return () => { vivant = false; };
  }, [user?.id]);

  // Vérifier si l'utilisateur doit faire l'onboarding
  React.useEffect(() => {
    if (user && (user.isOnboardingComplete === false || user.isOnboardingComplete === undefined)) {
      setShowOnboarding(true);
    } else {
      setShowOnboarding(false);
    }
  }, [user]);

  /*
    ET SI L'ACCUEIL EST DÉJÀ PASSÉ MAIS QUE LE PROFIL EST VIDE ?

    C'est le cas de 171 clientes sur 207 au 18 décembre 2026. L'accueil est
    marqué fait, les quatre champs du Palier sont vides, et l'application
    leur sert les quantités du Palier le plus bas par un hasard de calcul.
    `OnboardingModal` ne se déclenchera jamais pour elles : il regarde
    `isOnboardingComplete`, qui est vrai.

    On regarde donc le profil lui-même, pas le drapeau. Une thérapeute ou
    une admin n'a pas de Palier à avoir : on ne leur demande rien.
  */
  React.useEffect(() => {
    const cliente = user?.role !== 'admin' && user?.role !== 'therapeute';
    setQuestionsDuPalier(
      Boolean(user) && cliente && !showOnboarding && !profilRenseigne(user?.profile),
    );
  }, [user, showOnboarding]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-100 flex items-center justify-center">
        <div className="text-center">
          <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <div className="w-8 h-8 border-4 border-green-600 border-t-transparent rounded-full animate-spin"></div>
          </div>
          <p className="text-gray-600">Chargement...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    if (showPasswordReset) {
      return <PasswordResetPage onBackToLogin={() => setShowPasswordReset(false)} />;
    }
    return <LoginForm />;
  }

  /*
    LE VERROU. Il ne se referme que sur une certitude : un état relevé (donc
    ni `undefined` ni `null`) qui dit que la porte est fermée. `accesOuvert`
    laisse toujours passer les comptes `admin` — on ne s'enferme pas dehors
    de sa propre application.

    Placé ici, avant le questionnaire d'accueil et avant toute page : une
    seule porte, qu'on ne peut pas contourner en changeant `?page=` dans
    l'adresse. Si un jour quelqu'un veut laisser une page accessible malgré
    l'expiration, c'est ce test qu'il faut changer, pas une exception glissée
    dans un composant.
  */
  if (verrouiller(VERROU_ACCES, acces)) {
    return <AccesTermine etat={acces ?? null} />;
  }

  /*
    Les quatre questions, avant toute page. Pas de bouton pour passer, et
    rien derrière à aller chercher en changeant `?page=` : c'est un écran
    plein, pas une fenêtre posée sur l'application.

    Après le verrou, parce qu'une cliente dont l'accès est terminé n'a
    aucune raison de remplir quoi que ce soit.
  */
  if (questionsDuPalier) {
    return <QuestionsDuPalier onFini={() => setQuestionsDuPalier(false)} />;
  }

  const handleOnboardingComplete = async (data: any) => {
    try {
      await completeOnboarding(data);
      setShowOnboarding(false);
      // Le questionnaire est rempli : on lui fait visiter les lieux.
      setVisiteOuverte(true);
    } catch (error) {
      console.error('Error completing onboarding:', error);
    }
  };

  const renderPage = () => {
    switch (currentPage) {
      case 'dashboard':
        return <Dashboard onPageChange={setCurrentPage} acces={acces} />;
      case 'recipes':
        return <RecipeList />;
      case 'podcasts':
        return <Parcours onPageChange={setCurrentPage} />;
      case 'profil':
        return <MonProfil />;
      case 'aide':
        return <Aide onPageChange={setCurrentPage} onDemarrerVisite={() => setVisiteOuverte(true)} />;
      case 'calendar':
        return <MealCalendar />;
      case 'shopping':
        return <ShoppingList />;
      case 'progress':
        return <ProgressTracking />;
      case 'food-analysis':
        return ANALYSE_PHOTO ? <FoodAnalysis /> : <Dashboard onPageChange={setCurrentPage} acces={acces} />;
      /*
        Les conditions de l'abonnement. Atteignables en permanence, y compris
        sans être abonnée : la loi veut qu'on puisse les lire AVANT de payer,
        et les retrouver après.
      */
      case 'cgv':
        return <ConditionsAbonnement />;
      case 'account':
        return <AccountProfile />;
      case 'admin':
        return user.role === 'admin' ? <AdminPanel /> : <Dashboard onPageChange={setCurrentPage} acces={acces} />;
      default:
        return <Dashboard onPageChange={setCurrentPage} acces={acces} />;
    }
  };

  return (
    <>
      <Layout currentPage={currentPage} onPageChange={setCurrentPage} menuForce={menuVisite}>
        {renderPage()}
      </Layout>

      {/* La visite guidée des nouvelles inscrites */}
      <VisiteGuidee
        ouverte={visiteOuverte}
        onFermer={() => setVisiteOuverte(false)}
        onPageChange={setCurrentPage}
        onMenu={setMenuVisite}
      />

      {/* Onboarding Modal */}
      <OnboardingModal
        isOpen={showOnboarding}
        onComplete={handleOnboardingComplete}
      />

      {/* Félicitations à l'obtention d'un badge */}
      {CELEBRATION_BADGES && <BadgeCelebration />}
    </>
  );
}

function App() {

  if (isProduction && !isSupabaseConfigured) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-xl border border-gray-200 p-8 max-w-md w-full text-center">
          <div className="w-14 h-14 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <svg className="w-7 h-7 text-red-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
            </svg>
          </div>
          <h1 className="text-xl font-bold text-gray-900 mb-2">Configuration manquante</h1>
          <p className="text-gray-500 text-sm">
            La base de donnees n'est pas configuree. Verifiez que les variables{' '}
            <code className="bg-gray-100 px-1 rounded text-xs font-mono">VITE_SUPABASE_URL</code> et{' '}
            <code className="bg-gray-100 px-1 rounded text-xs font-mono">VITE_SUPABASE_ANON_KEY</code>{' '}
            sont bien definies dans votre environnement de deploiement.
          </p>
        </div>
      </div>
    );
  }

  // Gestion d'erreur pour le rendu
  try {
  return (
    <AuthProvider>
      <DataProvider>
        <AppContent />
      </DataProvider>
    </AuthProvider>
  );
  } catch (error) {
    console.error('Error in App component:', error);
    return (
      <div className="min-h-screen bg-red-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-lg p-8 max-w-md w-full text-center">
          <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <span className="text-2xl">⚠️</span>
          </div>
          <h1 className="text-xl font-bold text-gray-800 mb-2">Erreur de l'application</h1>
          <p className="text-gray-600 mb-4">Une erreur est survenue lors du chargement de l'application.</p>
          <button 
            onClick={() => window.location.reload()} 
            className="bg-red-600 text-white px-4 py-2 rounded-lg hover:bg-red-700 transition-colors"
          >
            Recharger la page
          </button>
        </div>
      </div>
    );
  }
}

export default App;