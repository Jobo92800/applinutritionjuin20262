/*
  Banc d'aperçu des quatre questions : /palier.html

  L'écran ne s'ouvre en vrai que pour une cliente dont le profil est vide,
  à la connexion. Ici on le voit sans base et sans compte : la fonction
  d'enregistrement est remplacée par une qui dit oui.

  À vérifier à l'œil : les quatre questions s'enchaînent, la barre de
  progression avance, AUCUN bouton ne permet de passer, et l'écran de fin
  annonce des calories et un Palier cohérents avec les réponses.
*/
import { createRoot } from 'react-dom/client';
import QuestionsDuPalier from '../../src/components/QuestionsDuPalier';
import '../../src/index.css';

createRoot(document.getElementById('racine')!).render(
  <QuestionsDuPalier onFini={() => window.location.reload()} />
);
