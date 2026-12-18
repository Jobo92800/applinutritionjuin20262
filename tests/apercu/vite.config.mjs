import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

const ici = (p) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  root: ici('.'),
  /* Le vrai dossier public, pour que le logo et les icônes soient les bons. */
  publicDir: ici('../../public'),
  plugins: [react()],
  css: { postcss: ici('../..') },
  server: { port: 5178, open: false },
  resolve: {
    alias: [
      /* Les deux seules pièces remplacées. Voir l'en-tête de verrou.tsx. */
      { find: /\.\.\/contexts\/AuthContext$/, replacement: ici('./stub-auth.tsx') },
      { find: /^\.\/MonAbonnement$/, replacement: ici('./stub-abonnement.tsx') },
      { find: /\.\.\/lib\/supabase$/, replacement: ici('./stub-supabase.tsx') },
      /* Pour la page recette : la modale ne demande au contexte que les favoris. */
      { find: /\.\.\/contexts\/DataContext$/, replacement: ici('./stub-data.tsx') },
      { find: /\.\.\/lib\/supabase$/, replacement: ici('./stub-supabase.tsx') },
    ],
  },
});
