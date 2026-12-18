/*
  Ce qu'une recette au format v2 apporte en plus, et que l'écran de la v1 ne
  savait pas montrer : les huit valeurs nutritionnelles au lieu de quatre, le
  point nutrition, les atouts micronutritionnels et leur seuil, la note pro,
  et les marques citées avec la mention qui les accompagne obligatoirement.

  Tout est muet pour une recette v1 : rien ne s'affiche, l'écran reste celui
  d'avant. C'est ce qui permet aux deux formats de cohabiter sans que la
  cliente voie des trous dans les anciennes recettes.
*/
import { Recipe } from '../types';
import { contenuDuPalier, estVersionUnique } from '../lib/palier';

interface Props {
  recipe: Recipe;
}

/** Les huit valeurs, pour une portion, du Palier affiché. */
export function NutritionComplete({ recipe }: Props) {
  if (recipe.format !== 'v2' || !recipe.palierAffiche) return null;
  const n = contenuDuPalier(recipe.tiers, recipe.palierAffiche).nutrition;

  const lignes: Array<[string, string, boolean]> = [
    ['Énergie', `${Math.round(n.kcal)} kcal`, true],
    ['Protéines', `${n.protein.toFixed(1)} g`, true],
    ['Glucides', `${n.carbs.toFixed(1)} g`, true],
    ['dont sucres', `${n.sugars.toFixed(1)} g`, false],
    ['Lipides', `${n.fat.toFixed(1)} g`, true],
    ['dont acides gras saturés', `${n.saturates.toFixed(1)} g`, false],
    ['Fibres', `${n.fibre.toFixed(1)} g`, true],
    ['Sel', `${n.salt.toFixed(2)} g`, true],
  ];

  return (
    <div className="mt-6">
      <h3 className="font-semibold text-gray-800 mb-1">Pour une portion</h3>
      {/*
        « DE VOTRE PALIER » NE VAUT QUE SI LA RECETTE EST DÉCLINÉE.

        Sur une recette à version unique, la phrase laisserait croire que ces
        huit valeurs ont été calculées pour cette cliente-là. Elles l'ont été
        pour tout le monde. Repéré à l'aperçu, pas dans le code : lire la
        phrase à l'écran, sous les bons chiffres, est ce qui la trahit.
      */}
      <p className="text-xs text-gray-500 mb-3">
        {estVersionUnique(recipe.tiers)
          ? 'Valeurs calculées à partir de la table Ciqual 2025, sur le poids des ingrédients de cette recette — la même pour tous les Paliers.'
          : 'Valeurs calculées à partir de la table Ciqual 2025, sur le poids des ingrédients de votre Palier.'}
      </p>
      <dl className="divide-y divide-gray-100 rounded-lg border border-gray-200 overflow-hidden">
        {lignes.map(([nom, valeur, fort]) => (
          <div
            key={nom}
            className={`flex justify-between px-4 py-2 ${fort ? 'bg-white' : 'bg-gray-50'}`}
          >
            <dt className={`${fort ? 'text-gray-800' : 'text-gray-500 pl-4 text-sm'}`}>{nom}</dt>
            <dd className={`${fort ? 'font-semibold text-gray-900' : 'text-gray-600 text-sm'}`}>
              {valeur}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** Le point nutrition, les atouts et la note pro. */
export function TextesRecette({ recipe }: Props) {
  if (recipe.format !== 'v2') return null;
  const atouts = recipe.micronutrientHighlights || [];

  return (
    <div className="space-y-5 mt-6">
      {recipe.nutritionPoint && (
        <div className="rounded-lg bg-marine-50 border border-marine-150 p-4">
          <h3 className="font-semibold text-gray-800 mb-1">Le point nutrition</h3>
          <p className="text-gray-700 leading-relaxed">{recipe.nutritionPoint}</p>
        </div>
      )}

      {atouts.length > 0 && (
        <div>
          <h3 className="font-semibold text-gray-800 mb-2">Ce qu'elle apporte</h3>
          <ul className="space-y-1">
            {atouts.map((a, i) => (
              <li key={i} className="text-gray-700">
                <span className="font-medium">{a.nutrient}</span>
                {a.claim && a.claim !== 'descriptif' && (
                  <span className="ml-2 text-xs rounded-full bg-gray-100 px-2 py-0.5 text-gray-600">
                    {a.claim}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {recipe.proNote && (
        <div>
          <h3 className="font-semibold text-gray-800 mb-1">Le conseil</h3>
          <p className="text-gray-700 leading-relaxed">{recipe.proNote}</p>
        </div>
      )}
    </div>
  );
}

/**
 * Les marques citées dans la recette.
 *
 * La mention « Collaboration commerciale » est obligatoire dès qu'une marque
 * partenaire apparaît. Elle est donc affichée ici même si la recette ne l'a
 * pas renseignée : mieux vaut une mention générique qu'une recette
 * commerciale qui n'en porte aucune.
 */
export function Partenaires({ recipe }: Props) {
  const marques = recipe.partnerProducts || [];
  if (recipe.format !== 'v2' || marques.length === 0) return null;

  return (
    <div className="mt-6 rounded-lg border border-gray-200 bg-gray-50 p-4">
      <p className="text-xs uppercase tracking-wide text-gray-500 mb-2">
        {marques[0]?.disclosure || 'Collaboration commerciale'}
      </p>
      <ul className="space-y-1">
        {marques.map((m, i) => (
          <li key={i} className="text-gray-700">
            <span className="font-medium">{m.brand}</span>
            {m.promo && <span className="ml-2 text-rose-600 font-medium">{m.promo}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Le Palier sur lequel la recette est affichée.
 *
 * Discret, et sans sélecteur : ce n'est pas un choix qu'on lui propose. Il
 * répond seulement à la question « pourquoi ces quantités-là ? ».
 */
export function BadgePalier({ recipe }: Props) {
  if (recipe.format !== 'v2' || !recipe.palierAffiche) return null;

  /*
    UNE SEULE VERSION : LE BADGE NE PEUT PAS DIRE « PALIER 2 ».

    Il affirmerait, infobulle comprise, que les quantités ont été ajustées aux
    besoins de cette cliente-là. Sur une recette à version unique, elles ne
    l'ont pas été — c'est la même part pour tout le monde. Un badge qui ment
    est plus coûteux qu'un badge absent : il se croit, et il ne se vérifie pas.
  */
  if (estVersionUnique(recipe.tiers)) {
    return (
      <span
        className="inline-flex items-center rounded-full bg-gray-100 px-3 py-1 text-xs font-medium text-gray-600"
        title="Les quantités de cette recette sont les mêmes pour tous les Paliers."
      >
        Version unique
      </span>
    );
  }

  return (
    <span
      className="inline-flex items-center rounded-full bg-marine-50 px-3 py-1 text-xs font-medium text-marine-700"
      title="Les quantités sont ajustées à vos besoins, fixés avec votre centre."
    >
      Palier {recipe.palierAffiche.replace('P', '')}
    </span>
  );
}
