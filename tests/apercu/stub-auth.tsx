/* Remplace le contexte d'authentification : la déconnexion ne part nulle part. */
export const useAuth = () => ({
  user: { id: 'apercu', email: 'apercu@exemple.test', role: 'admin' },  /* admin : pour voir aussi les avertissements d'administration */
  logout: async () => { window.alert('Déconnexion (aperçu : rien ne part)'); },
});
