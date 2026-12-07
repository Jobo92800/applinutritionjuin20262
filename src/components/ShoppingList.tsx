import { useState } from 'react';
import { Check, Plus, Trash2, Download, ShoppingCart, CheckCheck, X, Calendar, ChevronDown, Users } from 'lucide-react';
import { useData } from '../contexts/DataContext';
import { isoLocal, lundiDeLaSemaine } from '../lib/dateLocale';
import { rangerParRayon, resumeDuRayon, RAYON_AUTRES } from '../lib/rayons';
import { useAuth } from '../contexts/AuthContext';
import { ShoppingItem } from '../types';
import { PERSONNES_MIN, PERSONNES_MAX, nombreDePersonnes } from '../lib/repasPlanifie';

export default function ShoppingList() {
  const { shoppingList, updateShoppingList, generateShoppingList, mealPlans } = useData();
  const { user, definirFoyerPersonnes } = useAuth();
  const personnes = nombreDePersonnes(user?.profile?.foyerPersonnes);
  const [refusEnregistrement, setRefusEnregistrement] = useState(false);
  const [newItem, setNewItem] = useState({ name: '', quantity: 1, unit: 'pièce', category: RAYON_AUTRES });

  /*
    Les rayons se replient.

    Quatre-vingt-quatorze articles font une liste interminable dans les
    rayons : elle replie ce qu'elle a fini et garde sous les yeux ce qui
    reste. Le pli est une commodité personnelle — il vit dans le
    navigateur de cet appareil, par cliente, et son absence ne gêne rien :
    sans stockage, tout s'ouvre, comme avant.
  */
  const CLE_PLIS = user ? `rayonsReplies_${user.id}` : '';
  const [replies, setReplies] = useState<Set<string>>(() => {
    try {
      const garde = CLE_PLIS ? localStorage.getItem(CLE_PLIS) : null;
      return new Set<string>(garde ? JSON.parse(garde) : []);
    } catch {
      return new Set<string>();
    }
  });

  const basculerRayon = (cle: string) => {
    setReplies((avant) => {
      const apres = new Set(avant);
      if (apres.has(cle)) apres.delete(cle);
      else apres.add(cle);
      try { if (CLE_PLIS) localStorage.setItem(CLE_PLIS, JSON.stringify([...apres])); } catch { /* sans stockage, le pli ne survit pas au rechargement */ }
      return apres;
    });
  };
  const [showWeekSelector, setShowWeekSelector] = useState(false);
  const [, setSelectedWeekStart] = useState('');

  const categories = [
    { key: 'fruits-legumes', name: '🍎 Fruits et légumes', color: 'bg-green-100' },
    { key: 'boucherie-charcuterie', name: '🥩 Boucherie / Charcuterie', color: 'bg-red-100' },
    { key: 'poisson', name: '🐟 Poisson', color: 'bg-blue-100' },
    { key: 'produits-laitiers', name: '🥛 Produits laitiers', color: 'bg-blue-50' },
    { key: 'epicerie-salee', name: '🧂 Épicerie salée', color: 'bg-yellow-100' },
    { key: 'epicerie-sucree', name: '🍯 Épicerie sucrée', color: 'bg-pink-100' },
    { key: 'boisson', name: '🥤 Boisson', color: 'bg-cyan-100' },
    { key: 'surgeles', name: '🧊 Surgelés', color: 'bg-cyan-200' },
    { key: 'boulangerie-patisserie', name: '🥖 Boulangerie / Pâtisserie', color: 'bg-orange-100' },
    { key: 'bio-dietetique', name: '🌱 Produit Bio / Diététiques', color: 'bg-green-200' },
    { key: 'condiments-assaisonnements', name: '🧄 Condiments / Assaisonnements', color: 'bg-amber-100' },
    { key: 'complements-alimentaires', name: '💊 Compléments Alimentaires', color: 'bg-purple-100' },
    /*
      Le rayon qui rattrape tout. Sans lui, un article rangé dans un rayon
      inconnu — ou ajouté sans toucher au menu déroulant — restait invisible
      tout en comptant dans « X / Y articles cochés ».
    */
    { key: RAYON_AUTRES, name: '📦 Autres', color: 'bg-gray-100' }
  ];

  const toggleItemCheck = (itemId: string) => {
    const updatedList = shoppingList.map(item =>
      item.id === itemId ? { ...item, checked: !item.checked } : item
    );
    updateShoppingList(updatedList);
  };

  const removeItem = (itemId: string) => {
    const updatedList = shoppingList.filter(item => item.id !== itemId);
    updateShoppingList(updatedList);
  };

  const markAllAsDone = () => {
    // "J'ai fait mes courses" : on décoche tout pour pouvoir réutiliser la même
    // liste la semaine suivante (comportement voulu).
    const updatedList = shoppingList.map(item => ({ ...item, checked: false }));
    updateShoppingList(updatedList);
  };

  const clearAllItems = () => {
    if (window.confirm('Êtes-vous sûr de vouloir supprimer tous les articles de votre liste de courses ?')) {
      updateShoppingList([]);
    }
  };

  const addItem = () => {
    if (!newItem.name.trim()) return;

    const item: ShoppingItem = {
      id: Date.now().toString(),
      name: newItem.name,
      quantity: newItem.quantity,
      unit: newItem.unit,
      category: newItem.category,
      checked: false
    };

    updateShoppingList([...shoppingList, item]);
    setNewItem({ name: '', quantity: 1, unit: 'pièce', category: RAYON_AUTRES });
  };

  // Le lundi de la semaine (règle partagée, voir lib/dateLocale).
  const getWeekStart = (date: Date = new Date()) => lundiDeLaSemaine(date);

  // Fonction pour obtenir la fin de la semaine (dimanche)
  const getWeekEnd = (weekStart: Date) => {
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekEnd.getDate() + 6);
    return weekEnd;
  };

  // Obtenir les semaines disponibles avec des repas planifiés
  const getAvailableWeeks = () => {
    if (!user) return [];
    
    const userMealPlans = mealPlans.filter(plan => plan.userId === user.id);
    const weeks = new Set<string>();
    
    userMealPlans.forEach(plan => {
      const planDate = new Date(plan.date);
      const weekStart = getWeekStart(planDate);
      weeks.add(isoLocal(weekStart));
    });
    
    return Array.from(weeks)
      .sort((a, b) => new Date(b).getTime() - new Date(a).getTime()) // Tri décroissant (plus récent en premier)
      .map(weekStartStr => {
        const weekStart = new Date(weekStartStr);
        const weekEnd = getWeekEnd(weekStart);
        const mealCount = userMealPlans.filter(plan => {
          const planDate = new Date(plan.date);
          return planDate >= weekStart && planDate <= weekEnd;
        }).length;
        
        return {
          weekStart: weekStartStr,
          label: `${weekStart.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} - ${weekEnd.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}`,
          mealCount
        };
      });
  };

  /*
    Changer le nombre de personnes régénère la liste tout de suite.

    Sans cela, l'écran annoncerait « pour 2 personnes » au-dessus de
    quantités calculées pour une seule, et il n'y a rien à l'écran qui
    permette de s'en apercevoir. Le réglage est enregistré d'abord : si la
    base le refuse, on ne régénère pas, et on le dit.
  */
  const changerPersonnes = async (n: number) => {
    setRefusEnregistrement(false);
    const enregistre = await definirFoyerPersonnes(n);
    if (!enregistre) {
      setRefusEnregistrement(true);
      return;
    }
    if (user && shoppingList.length > 0) {
      generateShoppingList(user.id, isoLocal(getWeekStart()));
    }
  };

  const generateFromMealPlan = (weekStart?: string) => {
    if (user) {
      generateShoppingList(user.id, weekStart);
    }
  };

  const handleQuickGenerate = () => {
    // Génération rapide pour la semaine courante
    const currentWeekStart = isoLocal(getWeekStart());
    generateFromMealPlan(currentWeekStart);
    setShowWeekSelector(false);
  };

  const handleWeekSelection = (weekStart: string) => {
    setSelectedWeekStart(weekStart);
    generateFromMealPlan(weekStart);
    setShowWeekSelector(false);
  };

  const exportList = () => {
    const content = shoppingList
      .map(item => `${item.checked ? '✓' : '☐'} ${item.quantity} ${item.unit} ${item.name}`)
      .join('\n');
    
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'liste-courses.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  const availableWeeks = getAvailableWeeks();

  /* Rien ne se perd : la somme des rayons vaut toujours shoppingList.length. */
  const groupedItems = rangerParRayon(shoppingList, categories.map((c) => c.key))
    .map(({ cle, articles }) => ({
      ...(categories.find((c) => c.key === cle) || categories[categories.length - 1]),
      items: articles,
    }));

  const checkedCount = shoppingList.filter(item => item.checked).length;
  const totalCount = shoppingList.length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="titre-1">Liste <b>de courses</b></h1>
          <p className="text-gray-600 mt-2">
            {checkedCount} / {totalCount} articles cochés
            {personnes > 1 && (
              <>
                {' · '}
                <span className="text-mab-aqua-texte">pour {personnes} personnes</span>
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 mt-4 md:mt-0">
          <label data-visite="courses-personnes" className="flex items-center gap-2 rounded-full border border-mab-filet bg-white px-3 py-2 text-sm text-ardoise-700">
            <Users className="h-4 w-4 text-mab-aqua-texte" aria-hidden="true" />
            <span className="whitespace-nowrap">Courses pour</span>
            <select
              value={personnes}
              onChange={(e) => changerPersonnes(Number(e.target.value))}
              className="bg-transparent font-medium text-ardoise-700 focus:outline-none"
              aria-label="Nombre de personnes pour la liste de courses"
            >
              {Array.from({ length: PERSONNES_MAX - PERSONNES_MIN + 1 }, (_, i) => PERSONNES_MIN + i).map((n) => (
                <option key={n} value={n}>
                  {n} personne{n > 1 ? 's' : ''}
                </option>
              ))}
            </select>
          </label>
          <div className="relative">
            <button
              onClick={() => setShowWeekSelector(!showWeekSelector)}
              data-visite="courses-generer"
              className="flex items-center space-x-2 bg-marine-700 text-white px-4 py-2 rounded-lg hover:bg-marine-800 transition-colors"
            >
              <Calendar className="w-4 h-4" />
              <span>Générer depuis les repas</span>
              <ChevronDown className="w-4 h-4" />
            </button>
            
            {/* Dropdown pour sélectionner la semaine */}
            {showWeekSelector && (
              <div className="absolute right-0 mt-2 w-80 bg-white rounded-lg shadow-carte border border-gray-200 z-10">
                <div className="p-4 border-b border-gray-200">
                  <h3 className="font-semibold text-gray-800 mb-2">Choisir la période</h3>
                  <p className="text-sm text-gray-600">Sélectionnez la semaine pour générer votre liste de courses</p>
                </div>
                
                <div className="p-2 max-h-64 overflow-y-auto">
                  {/* Option pour la semaine courante */}
                  <button
                    onClick={handleQuickGenerate}
                    className="w-full text-left px-4 py-3 hover:bg-green-50 rounded-lg transition-colors border-b border-gray-100"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="font-medium text-green-600">📅 Semaine courante</div>
                        <div className="text-sm text-gray-600">
                          {getWeekStart().toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} - {getWeekEnd(getWeekStart()).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}
                        </div>
                      </div>
                      <div className="text-xs bg-green-100 text-green-700 px-2 py-1 rounded-full">
                        Recommandé
                      </div>
                    </div>
                  </button>
                  
                  {/* Semaines avec repas planifiés */}
                  {availableWeeks.length > 0 ? (
                    <>
                      <div className="px-4 py-2 text-xs font-medium text-gray-500 uppercase tracking-wide">
                        Semaines avec repas planifiés
                      </div>
                      {availableWeeks.map((week) => (
                        <button
                          key={week.weekStart}
                          onClick={() => handleWeekSelection(week.weekStart)}
                          className="w-full text-left px-4 py-3 hover:bg-gray-50 rounded-lg transition-colors"
                        >
                          <div className="flex items-center justify-between">
                            <div>
                              <div className="font-medium text-gray-800">{week.label}</div>
                              <div className="text-sm text-gray-600">{week.mealCount} repas planifiés</div>
                            </div>
                            <div className="text-xs bg-blue-100 text-blue-700 px-2 py-1 rounded-full">
                              {week.mealCount}
                            </div>
                          </div>
                        </button>
                      ))}
                    </>
                  ) : (
                    <div className="px-4 py-6 text-center text-gray-500">
                      <Calendar className="w-8 h-8 mx-auto mb-2 text-gray-300" />
                      <p className="text-sm">Aucun repas planifié</p>
                      <p className="text-xs text-gray-400">Planifiez des repas pour générer une liste</p>
                    </div>
                  )}
                </div>
                
                <div className="p-3 border-t border-gray-200 bg-gray-50">
                  <button
                    onClick={() => setShowWeekSelector(false)}
                    className="w-full text-center text-sm text-gray-600 hover:text-gray-800 transition-colors"
                  >
                    Annuler
                  </button>
                </div>
              </div>
            )}
          </div>
          
          <button
            onClick={exportList}
            className="flex items-center space-x-2 bg-marine-700 text-white px-4 py-2 rounded-lg hover:bg-marine-800 transition-colors"
          >
            <Download className="w-4 h-4" />
            <span>Exporter</span>
          </button>
        </div>
      </div>

      {refusEnregistrement && (
        <p className="flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <X className="mt-0.5 h-4 w-4 flex-shrink-0" aria-hidden="true" />
          <span>
            Le réglage n'a pas pu être enregistré. Votre liste n'a pas changé.
            Réessayez : s'il revient, prévenez votre centre.
          </span>
        </p>
      )}

      {/*
        Ce que « pour plusieurs personnes » veut dire, et ce que ça ne veut
        pas dire. Les quantités sont celles de SON assiette, multipliées :
        de quoi faire les courses, pas une consigne de manger davantage.
        Sans cette phrase, une cliente qui voit ses quantités doubler peut
        croire que son programme a changé.
      */}
      {personnes > 1 && totalCount > 0 && (
        <p className="flex items-start gap-2 rounded-2xl border border-mab-filet bg-mab-wash px-4 py-3 text-sm text-ardoise-600">
          <Users className="mt-0.5 h-4 w-4 flex-shrink-0 text-mab-aqua-texte" aria-hidden="true" />
          <span>
            Les quantités sont multipliées par {personnes} pour vos courses.
            Votre assiette, elle, ne change pas : les portions de vos recettes
            restent les vôtres.
          </span>
        </p>
      )}

      {/* Fermer le dropdown si on clique ailleurs */}
      {showWeekSelector && (
        <div 
          className="fixed inset-0 z-5" 
          onClick={() => setShowWeekSelector(false)}
        />
      )}

      {/* Boutons d'actions rapides */}
      {totalCount > 0 && (
        <div className="bg-white rounded-xl p-4 border border-gray-200">
          <h3 className="text-sm font-medium text-gray-700 mb-3">Actions rapides</h3>
          <div className="flex flex-col sm:flex-row gap-3">
            <button
              onClick={markAllAsDone}
              className="flex items-center justify-center space-x-2 bg-marine-100 text-marine-800 px-4 py-2.5 rounded-full hover:bg-marine-200 transition-colors flex-1 font-medium"
            >
              <CheckCheck className="w-4 h-4" />
              <span>J'ai fait mes courses</span>
            </button>
            
            <button
              onClick={clearAllItems}
              className="flex items-center justify-center space-x-2 bg-white border border-red-200 text-red-600 px-4 py-2.5 rounded-full hover:bg-red-50 transition-colors flex-1 font-medium"
            >
              <X className="w-4 h-4" />
              <span>Tout supprimer</span>
            </button>
          </div>
        </div>
      )}

      {/* Progress Bar */}
      {totalCount > 0 && (
        <div className="bg-white rounded-xl p-6 border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-gray-700">Progression</span>
            <span className="text-sm text-gray-500">{Math.round((checkedCount / totalCount) * 100)}%</span>
          </div>
          <div className="w-full bg-gray-200 rounded-full h-2">
            <div
              className="bg-green-600 h-2 rounded-full transition-all duration-300"
              style={{ width: `${(checkedCount / totalCount) * 100}%` }}
            />
          </div>
        </div>
      )}

      {/* Add New Item */}
      <div className="bg-white rounded-xl p-6 border border-gray-200">
        <h2 className="text-lg font-semibold text-gray-800 mb-4">Ajouter un article</h2>
        <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
          <input
            type="text"
            placeholder="Nom de l'article"
            className="md:col-span-2 px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent"
            value={newItem.name}
            onChange={(e) => setNewItem({ ...newItem, name: e.target.value })}
            onKeyPress={(e) => e.key === 'Enter' && addItem()}
          />
          
          <input
            type="number"
            min="1"
            className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent"
            value={newItem.quantity}
            onChange={(e) => setNewItem({ ...newItem, quantity: parseInt(e.target.value) || 1 })}
          />
          
          <select
            className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent"
            value={newItem.category}
            onChange={(e) => setNewItem({ ...newItem, category: e.target.value })}
          >
            {categories.map(category => (
              <option key={category.key} value={category.key}>{category.name}</option>
            ))}
          </select>
          
          <button
            onClick={addItem}
            className="flex items-center justify-center space-x-2 bg-rose-500 text-white px-6 py-2 rounded-full font-semibold hover:bg-rose-600 transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Ajouter</span>
          </button>
        </div>
      </div>

      {/* Shopping List */}
      {groupedItems.length > 0 ? (
        <div className="space-y-6">
          {groupedItems.map((category) => (
            <div key={category.key} className="bg-white rounded-xl border border-gray-200 overflow-hidden">
              <button
                type="button"
                onClick={() => basculerRayon(category.key)}
                aria-expanded={!replies.has(category.key)}
                aria-controls={`rayon-${category.key}`}
                className={`w-full text-left px-6 py-4 ${category.color} ${replies.has(category.key) ? '' : 'border-b'} flex items-center justify-between gap-4`}
              >
                <span>
                  <span className="block font-semibold text-gray-800">{category.name}</span>
                  <span className="block text-sm text-gray-600">{resumeDuRayon(category.items)}</span>
                </span>
                <ChevronDown
                  aria-hidden="true"
                  className={`w-5 h-5 shrink-0 text-gray-600 transition-transform ${replies.has(category.key) ? '-rotate-90' : ''}`}
                />
              </button>
              <div id={`rayon-${category.key}`} hidden={replies.has(category.key)} className="p-6">
                <div className="space-y-3">
                  {category.items.map((item) => (
                    <div
                      key={item.id}
                      className={`flex items-center space-x-4 p-3 rounded-lg border ${
                        item.checked ? 'bg-gray-50 border-gray-200' : 'bg-white border-gray-300'
                      }`}
                    >
                      <button
                        onClick={() => toggleItemCheck(item.id)}
                        className={`w-6 h-6 rounded-full border-2 flex items-center justify-center transition-colors ${
                          item.checked
                            ? 'bg-marine-700 border-green-600 text-white'
                            : 'border-gray-300 hover:border-green-400'
                        }`}
                      >
                        {item.checked && <Check className="w-4 h-4" />}
                      </button>
                      
                      <div className={`flex-1 ${item.checked ? 'line-through text-gray-500' : 'text-gray-800'}`}>
                        <span className="font-medium">{item.name}</span>
                        <span className="text-sm text-gray-500 ml-2">
                          {item.quantity} {item.unit}
                        </span>
                      </div>
                      
                      <button
                        onClick={() => removeItem(item.id)}
                        className="p-2 text-red-500 hover:bg-red-50 rounded-full transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="text-center py-12">
          <div className="w-16 h-16 bg-marine-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <ShoppingCart className="w-8 h-8 text-marine-700" />
          </div>
          <h3 className="text-xl font-medium text-gray-500 mb-2">Liste vide</h3>
          <p className="text-gray-400">Ajoutez des articles ou générez une liste depuis vos repas planifiés</p>
        </div>
      )}
    </div>
  );
}