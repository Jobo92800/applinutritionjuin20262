/* Remplace le contexte d'authentification : la déconnexion ne part nulle part. */
export const useAuth = () => ({
  user: { id: 'apercu', email: 'apercu@exemple.test', role: 'user' },
  logout: async () => { window.alert('Déconnexion (aperçu : rien ne part)'); },
});
