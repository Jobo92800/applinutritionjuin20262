/* Le contexte d'authentification, remplacé pour le banc d'aperçu. */
export interface ReponsesDuPalier {
  gender: 'homme' | 'femme';
  age: '18-30' | '31-70' | '71+';
  activityLevel: 'faible' | 'moderee' | 'elevee';
  metabolism: 'normal' | 'ralentissement';
}
export const useAuth = () => ({
  user: { id: 'apercu', name: 'Aperçu', role: 'user' as const },
  enregistrerLeProfilNutrition: async (r: ReponsesDuPalier) => {
    console.log('réponses enregistrées (pour de faux) :', r);
    await new Promise((r) => setTimeout(r, 400));
    return true;
  },
});
