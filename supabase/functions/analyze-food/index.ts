import "jsr:@supabase/functions-js/edge-runtime.d.ts";

/*
  L'ESTIMATION CALORIQUE D'UNE PHOTO.

  L'usage réel, dit par Jonathan le 18 décembre 2026 : une cliente est au
  magasin ou au marché, elle photographie un produit pour se faire une idée de
  ses calories. Ce n'est pas un journal de repas — c'est une question posée
  devant un rayon.

  TROIS CHOSES ONT CHANGÉ CE JOUR-LÀ, et les deux premières valent même si
  l'écran reste caché (`ANALYSE_PHOTO` dans src/lib/fonctionnalites.ts) :

  1. LA PORTE ÉTAIT OUVERTE. Supabase refusait bien les appels sans jeton,
     mais acceptait LA CLÉ PUBLIQUE DU NAVIGATEUR — celle qui est écrite en
     clair dans le fichier JavaScript du site. N'importe qui pouvait donc
     appeler cette fonction autant de fois qu'il voulait, et chaque appel
     était facturé sur le compte OpenAI de MAbeautyplus. Vérifié en sondant
     la production : sans jeton, 401 ; avec la clé publique, la fonction
     s'exécutait. On exige désormais une VRAIE cliente connectée.

  2. RIEN NE COMPTAIT. Flora demande trois scans par jour ; aucun compteur
     n'existait. Il porte sur les APPELS, pas sur les analyses gardées :
     c'est l'appel qui coûte.

  3. LE COÛT N'ÉTAIT PAS MESURÉ. OpenAI renvoie la consommation de chaque
     appel et on la jetait. Elle est maintenant enregistrée, pour que le prix
     d'un scan devienne un chiffre relevé et non un pari sur des tarifs.
*/

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

/** Trois par jour, décision de Flora (§3.6). */
const SCANS_PAR_JOUR = 3;

const json = (statut: number, corps: unknown) =>
  new Response(JSON.stringify(corps), {
    status: statut,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

/*
  Le prompt.

  Il parlait de « cette photo de repas » et demandait un « nom du repas (ex:
  Déjeuner au poulet) ». Devant un pot de yaourt, ça n'a pas de sens. Il
  couvre maintenant les deux cas, et surtout : SI UNE ÉTIQUETTE EST VISIBLE,
  IL FAUT LA LIRE plutôt que deviner — une valeur lue bat une valeur estimée,
  toujours.
*/
const PROMPT = `Tu analyses une photo prise par une cliente d'un programme de rééducation alimentaire.

Elle est soit devant un produit (au magasin, au marché), soit devant une assiette.

RÈGLE LA PLUS IMPORTANTE : si une étiquette, un tableau nutritionnel ou un emballage est lisible sur la photo, UTILISE LES VALEURS QUI Y SONT ÉCRITES. Ne les remplace jamais par une estimation.

Pour chaque aliment ou produit identifié, donne :
- Le nom (en français)
- La portion estimée en grammes
- Les calories (kcal), les protéines (g), les glucides (g), les lipides (g)

Réponds UNIQUEMENT en JSON valide, avec cette structure exacte :
{
  "mealName": "Ce qui est sur la photo (ex: Yaourt nature, ou Déjeuner au poulet)",
  "foods": [
    { "name": "Nom", "portionGrams": 150, "calories": 200, "protein": 15, "carbs": 20, "fat": 5 }
  ],
  "totalCalories": 500,
  "totalProtein": 35,
  "totalCarbs": 45,
  "totalFat": 12,
  "etiquetteLue": true,
  "notes": "Court. Dis ici ce dont tu n'es pas sûr."
}

"etiquetteLue" vaut true seulement si tu as lu des valeurs écrites sur la photo, false si tu as estimé.

Si tu ne distingues rien clairement, renvoie quand même un JSON valide, avec des valeurs estimées et une note qui le dit franchement.`;

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
    const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const openaiKey = Deno.env.get("OPENAI_API_KEY");

    if (!SUPABASE_URL || !SERVICE_KEY) {
      console.error("Variables Supabase absentes");
      return json(500, { error: "configuration-serveur" });
    }
    if (!openaiKey) {
      return json(500, { error: "cle-openai-absente" });
    }

    /* ---------------------------------------------------------------------
       1. Qui appelle ?

       Supabase a déjà vérifié que le jeton est signé par ce projet — mais la
       CLÉ PUBLIQUE DU NAVIGATEUR est elle aussi un jeton signé par ce projet.
       Elle passe donc ce premier filtre. On demande ici à Supabase à QUI
       appartient ce jeton : la clé publique n'appartient à personne, et
       l'appel s'arrête là.
       --------------------------------------------------------------------- */
    const entete = req.headers.get("Authorization") || "";
    const jeton = entete.replace(/^Bearer\s+/i, "").trim();
    if (!jeton) return json(401, { error: "jeton-absent" });

    const quiRep = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
      headers: { Authorization: `Bearer ${jeton}`, apikey: SERVICE_KEY },
    });
    if (!quiRep.ok) {
      return json(401, {
        error: "pas-une-cliente",
        message: "Reconnectez-vous pour utiliser l'analyse.",
      });
    }
    const qui = await quiRep.json();
    const userId: string | undefined = qui?.id;
    if (!userId) return json(401, { error: "pas-une-cliente" });

    /* ---------------------------------------------------------------------
       2. Combien de scans aujourd'hui ?

       Le jour est celui de Paris : à 23 h en France, une cliente n'est pas
       déjà demain. La table n'a aucune politique RLS — seule la clé de
       service y touche, et c'est ce qui empêche une cliente de se redonner
       des scans.
       --------------------------------------------------------------------- */
    const jour = new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Paris" });
    const db = (chemin: string, init: RequestInit = {}) =>
      fetch(`${SUPABASE_URL}/rest/v1/${chemin}`, {
        ...init,
        headers: {
          apikey: SERVICE_KEY,
          Authorization: `Bearer ${SERVICE_KEY}`,
          "Content-Type": "application/json",
          ...(init.headers || {}),
        },
      });

    const compteRep = await db(
      `scans_photo?select=id&user_id=eq.${userId}&jour=eq.${jour}`,
      { headers: { Prefer: "count=exact", Range: "0-0" } },
    );
    const plage = compteRep.headers.get("content-range") || "*/0";
    const dejaFaits = parseInt(plage.split("/")[1] || "0", 10) || 0;

    if (dejaFaits >= SCANS_PAR_JOUR) {
      return json(429, {
        error: "quota-du-jour",
        message: `Vous avez utilisé vos ${SCANS_PAR_JOUR} analyses du jour. Elles reviennent demain.`,
        restants: 0,
      });
    }

    /* ---------------------------------------------------------------------
       3. L'appel
       --------------------------------------------------------------------- */
    const { imageBase64, mimeType } = await req.json();
    if (!imageBase64) return json(400, { error: "image-absente" });

    const MODELE = "gpt-4o";

    const openaiResponse = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${openaiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: MODELE,
        max_tokens: 1000,
        messages: [
          {
            role: "user",
            content: [
              {
                type: "image_url",
                image_url: {
                  url: `data:${mimeType || "image/jpeg"};base64,${imageBase64}`,
                  /*
                    « high » découpe l'image en tuiles facturées une à une.
                    C'est le réglage le plus cher — il se tient ici parce que
                    l'écran réduit désormais la photo AVANT l'envoi : lire une
                    étiquette sur une image déjà réduite demande du détail.
                    Le vrai levier est la taille envoyée, pas ce réglage.
                  */
                  detail: "high",
                },
              },
              { type: "text", text: PROMPT },
            ],
          },
        ],
      }),
    });

    if (!openaiResponse.ok) {
      const errorText = await openaiResponse.text();
      console.error("Erreur OpenAI :", errorText);
      return json(502, { error: "analyse-indisponible" });
    }

    const openaiData = await openaiResponse.json();
    const content = openaiData.choices?.[0]?.message?.content;
    if (!content) return json(502, { error: "analyse-vide" });

    /* ---------------------------------------------------------------------
       4. Le scan est consommé, et ce qu'il a coûté est noté

       On compte APRÈS la réponse d'OpenAI : une panne de leur côté ne doit
       pas retirer un scan à la cliente. On enregistre la consommation réelle
       plutôt que de l'estimer.
       --------------------------------------------------------------------- */
    const usage = openaiData.usage || {};
    await db("scans_photo", {
      method: "POST",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({
        user_id: userId,
        jour,
        modele: MODELE,
        jetons_envoyes: usage.prompt_tokens ?? null,
        jetons_recus: usage.completion_tokens ?? null,
      }),
    }).catch((e) => console.error("Compteur non écrit :", e));

    /* ---------------------------------------------------------------------
       5. Une forme exploitable, quoi que le modèle ait répondu
       --------------------------------------------------------------------- */
    const jsonMatch = content.match(/```(?:json)?\s*([\s\S]*?)\s*```/) || [null, content];
    const jsonString = jsonMatch[1] || content;

    let analysis: any;
    try {
      analysis = JSON.parse(jsonString.trim());
    } catch {
      return json(502, { error: "reponse-illisible" });
    }

    const toNumber = (value: unknown): number => {
      const n = typeof value === "string" ? parseFloat(value) : Number(value);
      return Number.isFinite(n) ? n : 0;
    };

    const rawFoods = Array.isArray(analysis?.foods) ? analysis.foods : [];
    const foods = rawFoods.map((food: any) => ({
      name: typeof food?.name === "string" && food.name.trim() ? food.name : "Aliment",
      portionGrams: toNumber(food?.portionGrams),
      calories: toNumber(food?.calories),
      protein: toNumber(food?.protein),
      carbs: toNumber(food?.carbs),
      fat: toNumber(food?.fat),
    }));

    const sum = (key: "calories" | "protein" | "carbs" | "fat") =>
      foods.reduce((total: number, f: any) => total + toNumber(f[key]), 0);

    return json(200, {
      mealName: typeof analysis?.mealName === "string" ? analysis.mealName : "Photo analysée",
      foods,
      totalCalories: analysis?.totalCalories !== undefined ? toNumber(analysis.totalCalories) : sum("calories"),
      totalProtein: analysis?.totalProtein !== undefined ? toNumber(analysis.totalProtein) : sum("protein"),
      totalCarbs: analysis?.totalCarbs !== undefined ? toNumber(analysis.totalCarbs) : sum("carbs"),
      totalFat: analysis?.totalFat !== undefined ? toNumber(analysis.totalFat) : sum("fat"),
      etiquetteLue: analysis?.etiquetteLue === true,
      notes: typeof analysis?.notes === "string" ? analysis.notes : "",
      /* Ce qu'il lui reste : la cliente ne peut pas lire le compteur elle-même. */
      restants: Math.max(0, SCANS_PAR_JOUR - dejaFaits - 1),
    });
  } catch (error) {
    console.error("Erreur de la fonction :", error);
    return json(500, { error: "erreur-interne" });
  }
});
