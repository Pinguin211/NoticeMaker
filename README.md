# NoticeMaker 📄⚡

Moteur live de génération de documents PDF multi-projets basé sur **React**, **TypeScript**, **@react-pdf/renderer** et **react-pdf**.

---

## 🚀 Démarrage Rapide

```bash
# 1. Installer les dépendances
npm install

# 2. Démarrer le serveur de développement live
npm run dev

# → L'application s'ouvre sur http://localhost:7001
```

---

## 🎯 Fonctionnalités Principales

1. **Architecture Multi-Projets sous `public/pdf/`** :
   Chaque sous-dossier de `public/pdf/` constitue un projet PDF indépendant. Le sélecteur du frontend détecte automatiquement les nouveaux projets et permet de basculer instantanément de l'un à l'autre.
2. **Système de Variables Dédié (`vars.json`)** :
   Séparation nette entre le gabarit (`index.json`) et les données métier (`vars.json`). Remplacement récursif des expressions `{{ key.subkey }}` (ex: `{{ product.serialNumber }}`, `{{ client.name }}`) avec support des valeurs par défaut (`{{ title | default: 'Sans titre' }}`).
3. **Palette Exhaustive de Primitives Atomiques** :
   Composants de base natifs (`view`, `row`, `column`, `spacer`, `divider`, `text`, `link`, `image`, `table`, `slot`, `component`) pour tout composer directement en JSON sans écrire de TypeScript.
4. **Imports Modulaires & Réutilisables (`components/`)** :
   Les composants complexes (bandeaux d'alerte, cartouches de signature, cartes produits, en-têtes) sont créés dans des fichiers JSON sous `components/` et inclus à volonté avec passage de variables locales (`vars`).
5. **Visualiseur PDF.js Live avec Zoom & Mémoire de Scroll** :
   Rendu canvas haute fidélité avec gestion du zoom (Ctrl+Molette et boutons), redimensionnement responsive et persistance automatique de la position de scroll entre les actualisations.
6. **Éditeur Multi-Fichiers Intégré** :
   Panneau rétractable permettant d'éditer `index.json`, `vars.json` et les sous-composants directement dans le navigateur avec rendu live synchronisé et diagnostic d'erreurs en temps réel.
7. **Téléchargement direct du PDF compilé** en un clic.

---

## 📁 Structure d'un Projet PDF

Pour ajouter un nouveau document, créez simplement un sous-dossier dans `public/pdf/<nom-du-projet>/` :

```
public/pdf/mon-nouveau-projet/
├── index.json          # Structure du document et des pages
├── vars.json           # Dictionnaire de données dynamiques
├── components/         # Sous-composants réutilisables (optionnel)
│   ├── alert-box.json
│   └── header-bar.json
└── assets/             # Logos, schémas, photos (optionnel)
    └── logo.png
```

---

## 🧩 Primitives Atomiques Disponibles en JSON

| Type | Description |
| :--- | :--- |
| `view` | Conteneur Flexbox universel (direction, alignement, bordures, padding, fond, wrap, break). |
| `row` | Conteneur horizontal flex (`flexDirection: "row"`, `gap`, `align`, `justify`). |
| `column` | Conteneur vertical flex (`flexDirection: "column"`, `gap`, `align`, `justify`). |
| `spacer` | Espaceur vertical (`height`) ou dynamique (`flex: 1`). |
| `divider` | Ligne de séparation horizontale (`thickness`, `color`, `marginVertical`). |
| `text` | Texte brut ou enrichi avec segments inline gras/couleur/italique. |
| `link` | Lien hypertexte cliquable (`href`). |
| `image` | Image bitmap/vectorielle avec résolution d'URL relative (`assets/photo.png`). |
| `table` | Grille tabulaire avec en-têtes, largeurs de colonnes configurables et alternance de lignes. |
| `component` | Inclusion d'un composant JSON externe avec variables locales. |
| `slot` | Emplacement d'injection des enfants pour les composants conteneurs. |

---

## 🛠️ Commandes Disponibles

- `npm run dev` : Lance le serveur Vite de développement sur le port 7001.
- `npm run build` : Compilation TypeScript rigoureuse et packaging de production.
- `npm run preview` : Aperçu du bundle de production.

