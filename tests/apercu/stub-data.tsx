/*
  Remplace le contexte de données : la modale de recette ne lui demande que
  les favoris, et le cœur ne part nulle part.
*/
export const useData = () => ({
  favorites: [] as string[],
  toggleFavorite: (id: string) => { window.alert(`Favori basculé (aperçu : rien n'est enregistré) — ${id}`); },
  /* La modale de relecture enregistre : ici, les deux ne font rien. */
  updateRecipe: async () => { window.alert('Enregistrement (aperçu : rien ne part)'); },
  uploadRecipeImage: async () => { window.alert('Image (aperçu : rien ne part)'); return ''; },
});