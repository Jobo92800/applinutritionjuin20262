/* Remplace le client Supabase : une session factice, aucun réseau. */
export const supabase = {
  auth: {
    getSession: async () => ({ data: { session: { access_token: 'jeton-d-apercu' } } }),
  },
};
