/**
 * @file engine/pageRefRegistry.ts
 * @description Registre des numéros de page pour les destinations PDF (sommaire / page-ref).
 * Muté pendant la 1re passe de layout React-PDF ; lu pendant la 2e passe via `render`.
 */
import { createContext } from 'react'

export interface PageRefRegistry {
  register(id: string, pageNumber: number): void
  get(id: string): number | null
  clear(): void
}

export function createPageRefRegistry(): PageRefRegistry {
  const map = new Map<string, number>()
  return {
    register(id, pageNumber) {
      if (!id) return
      // Garde la première page si l'élément wrappe sur plusieurs pages
      if (!map.has(id)) {
        map.set(id, pageNumber)
      }
    },
    get(id) {
      if (!id) return null
      return map.has(id) ? (map.get(id) as number) : null
    },
    clear() {
      map.clear()
    },
  }
}

export const PageRefContext = createContext<PageRefRegistry | null>(null)

/** Titres de bookmarks PDF dérivés des ids de pages connus. */
const BOOKMARK_TITLES: Record<string, string> = {
  'user-sommaire': 'Sommaire',
  'user-guide-inscription': "Demande d'inscription",
  'user-guide-connexion': 'Connexion & mot de passe',
  'user-guide-compte': 'Mon compte',
  'user-guide-catalogues': 'Catalogues & recherche',
  'user-guide-panier-ajout': 'Ajouter au panier',
  'user-guide-paniers-creer': 'Créer un panier',
  'user-guide-paniers-suivi': 'Suivre un panier / devis',
  'user-guide-budgets': 'Budgets',
  'user-guide-demandes-livre': "Demande d'ajout de livre",
  'user-guide-aide': "Tickets d'aide",
  'user-guide-utilisateurs': 'Gérer et inviter les collaborateurs',
  'user-guide-tags': 'Tags',
  'user-guide-statistiques': 'Statistiques',
  'user-guide-financeur-budgets': 'Financeur — Budgets',
  'user-guide-financeur-paniers': 'Financeur — Paniers',
  'user-guide-financeur-utilisateurs': 'Financeur — Utilisateurs',
  'admin-sommaire': 'Sommaire',
  'admin-guide-inscriptions': "Demandes d'inscription",
  'admin-guide-clients': 'Ajout de clients',
  'admin-guide-demandes-livre': "Demandes d'ajout de livre",
  'admin-guide-campagnes': 'Campagnes ArticleOverload',
  'admin-guide-synchronisation': 'Synchronisation fournisseurs',
  'admin-guide-paniers': 'Paniers & devis',
  'admin-guide-tickets': 'Tickets support',
  'admin-guide-contacts': 'Mailing / contacts',
  'admin-guide-parametres': 'Paramétrage système',
}

export function getPageBookmarkTitle(pageId: string | undefined): string | undefined {
  if (!pageId) return undefined
  if (BOOKMARK_TITLES[pageId]) return BOOKMARK_TITLES[pageId]
  return pageId
    .replace(/^(user|admin)-guide-/, '')
    .replace(/^(user|admin)-/, '')
    .replace(/-/g, ' ')
}
