# API Phase 4 — état des lieux sur le serveur en production

**Date :** 2026-12-03
**Serveur :** `https://web.gooswing.com`
**Comparé à :** [spec REST API Phase 4](2026-11-27-rest-api-phase-4-redesign-routes.fr.md) (version du 2026-12-04, routes 128–214)
**Version anglaise :** [2026-12-03-odoo-phase-4-status.md](2026-12-03-odoo-phase-4-status.md)

## Méthode

- Chaque route a été appelée **en étant connecté** avec le compte de test (`goswing.simtest`, un utilisateur normal, pas un partenaire), avec de vrais identifiants d'événement, de lieu et d'organisateur quand la route en prend un.
- **Route présente :** le serveur répond en JSON (200, ou une erreur JSON 4xx comme `403`, `404 not_found`, `422`).
- **Route absente :** le serveur répond avec la page HTML « Page non trouvée » d'Odoo (ou `405 Method Not Allowed` quand le chemin existe seulement pour une autre méthode).
- Les routes d'écriture (POST / PUT / PATCH / DELETE) ont été appelées avec un corps vide, donc rien n'a été créé. La seule vraie écriture : suivre puis ne plus suivre un lieu avec le compte de test. La route 150 (webhook de paiement) n'a pas été appelée.

## Résumé

Ces chiffres ne concernent que les **nouvelles** routes de la Phase 4 (128–214). Les routes des phases précédentes (1–127), qui font tourner l'app aujourd'hui, fonctionnent toujours ; ce rapport ne les re-teste pas une par une.

| | Nombre |
| --- | --- |
| Nouvelles routes de la spec (128–214) | 87 |
| En ligne | **9** (128–135, 212) |
| Absentes | **78** |
| Bugs trouvés sur les routes en ligne | 3 (voir « Bugs ») |

Également fait :

- **§ C.2 format des événements :** fait (voir « Modifications des routes existantes »).
- **§ C.3 types de billets :** fait.
- **§ R.1 type de partenaire :** fait.

Pas encore fait :

- **§ C.1 recherche et filtres d'événements :** pas fait.

## Ce qui fonctionne

### Lieux (§ D) — routes 128–135

| Route | Résultat |
| --- | --- |
| **128** GET `/v1/venues` | ✅ 22 lieux. Tous ont `organizerId`. 20 ont `coverImageUrl` et `logoUrl`. |
| **129** GET `/v1/venues/:id` | ✅ Format complet du § D.1. |
| **130** GET `/v1/venues/:id/events` | ✅ |
| **131** GET `/v1/venues/:id/similar` | ⚠️ Fonctionne pour Le 13e Art (liste vide), **500** pour Jazz Music Bar. Voir « Bugs ». |
| **132** GET `/v1/venues/:id/media` | ✅ Répond (vide pour Le 13e Art). |
| **133** PUT `/v1/me/followed-venues/:venueId` | ✅ Fonctionne, mais voir « Changement de spec depuis ton début ». |
| **134** DELETE `/v1/me/followed-venues/:venueId` | ✅ |
| **135** GET `/v1/me/followed-venues` | ✅ |

### Heures d'affluence (§ D.8) — route 212

✅ GET `/v1/venues/:id/popular-times` répond `404` avec `details.reason: "not_enough_data"` pour tous les lieux aujourd'hui, comme le prévoit la spec. L'app masque alors la carte. Rien à changer.

### Modifications des routes existantes

- **§ C.2 format des événements (routes 1, 2 et la liste publique) :** ✅ `status`, `doorsOpenAt`, `lastEntryAt`, `minAge`, `fromPriceCents`, `fromRegularPriceCents`, `currency`, `isFree`, `payAtVenueEnabled`, `maxTicketsPerOrder`, `lineupPreview`, `musicMode`, `isSaved`, `distanceKm` sont tous là.
  - L'objet lieu s'appelle **`venueInfo`** (l'ancienne chaîne `venue` est gardée). Ça convient à l'app, et la spec dit maintenant `venueInfo` aussi.
  - `venueInfo.registered` et `hostPartnerType` (§ R.3) sont là. ✅
- **§ C.3 types de billets (route 3) :** ✅ `salePriceCents`, `doorPriceCents`, `benefits`, `seatsAvailable`, `salesStartAt`, `salesEndAt`, `isOnSale` sont là.
- **§ R.1 `partnerType` sur les organisateurs :** ✅ (`"venue"` pour GoSwing Paris).
- **§ C.1 recherche et filtres d'événements (route 1) :** ❌ pas fait. `q`, `city`, `limit`, `isFree` et les autres paramètres ne changent rien : les mêmes 11 événements reviennent sous forme de liste simple.
- **La musique qui existait déjà (Phase 2) :** les suggestions de morceaux fonctionnent toujours (routes 51–53, et la liste admin, route 108). Les nouvelles fonctions musique de la Phase 4 ci-dessous sont séparées et absentes.

## Bugs sur les routes en ligne

1. **La route 131 renvoie une erreur 500.** GET `/v1/venues/ee60a44d-c82b-4d17-a300-727b62981bf9/similar` (Jazz Music Bar) → `500 {"error": {"code": "internal_error"}}`. Le 13e Art fonctionne. Sans doute un lieu avec un `venueType` ou des styles musicaux renseignés passe par un chemin de code qui plante.
2. **Les slugs de catégories perdent les lettres accentuées.** Dans `categories` :
   - « Marché de Noël » → `march-de-no-l`
   - « Événement culturel » → `v-nement-culturel`

   Correctif : translittérer avant de créer le slug (é → e, ë → e), ce qui donne `marche-de-noel` et `evenement-culturel`. Les slugs existants doivent être corrigés une fois.
3. **`partyTypes` est vide sur tous les événements** (et `musicStyles` sur la plupart). L'app se rabat maintenant sur `category`, mais les filtres de Découvrir et l'onglet À propos des lieux ont besoin de ces tags. Est-ce que le formulaire d'événement les enregistre ?

## Changement de spec depuis ton début (2026-12-04)

**Les alertes de lieu sont maintenant séparées du suivi** (§ D.7). La cloche de la page lieu active ou désactive seulement les alertes de nouveaux événements, et le bouton Suivre sert seulement à suivre.

- **Route 133 :** ne plus accepter ni renvoyer `notifyNewEvents`. Suivre ne doit pas activer les alertes.
- **Nouvelles routes 213–214 :** PUT / DELETE `/v1/me/venue-alerts/:venueId` → `{ "venueId", "notifyNewEvents" }`.
- **Route 129 :** renvoyer `notifyNewEvents` pour l'utilisateur connecté, à côté de `isFollowing`.
- Les détails sont au § D.7 de la spec.

## Routes absentes

Toutes répondent « Page non trouvée » (ou 405) aujourd'hui.

### Classements Découvrir (§ E)

| Route | Méthode | Chemin |
| --- | --- | --- |
| 136 | GET | `/v1/discover/places` |
| 137 | GET | `/v1/discover/artists` |

### Artistes et line-ups (§ F)

| Route | Méthode | Chemin |
| --- | --- | --- |
| 138 | GET | `/v1/artists` |
| 139 | GET | `/v1/artists/:id` |
| 140 | GET | `/v1/artists/:id/gigs` |
| 141 | GET | `/v1/events/:id/lineup` |
| 142 | PUT | `/v1/me/followed-artists/:artistId` |
| 143 | DELETE | `/v1/me/followed-artists/:artistId` |
| 144 | GET | `/v1/me/followed-artists` |

### Paiement et réservation (§ G)

| Route | Méthode | Chemin |
| --- | --- | --- |
| 145 | POST | `/v1/reservation-holds` |
| 146 | PATCH | `/v1/reservation-holds/:holdId` |
| 147 | DELETE | `/v1/reservation-holds/:holdId` |
| 148 | POST | `/v1/reservations/:id/payments` |
| 149 | GET | `/v1/payments/:paymentId` |
| 150 | POST | `/v1/webhooks/payments/:provider` (pas appelée) |
| 151 | POST | `/v1/me/payment-methods/setup` (405) |
| 152 | GET | `/v1/me/payments` |

### Réservations (§ H)

| Route | Méthode | Chemin |
| --- | --- | --- |
| 153 | PATCH | `/v1/reservations/:id` (405 : seul GET existe) |

### Avis (§ I)

| Route | Méthode | Chemin |
| --- | --- | --- |
| 154 | GET | `/v1/me/review-eligibility` |
| 155 | POST | `/v1/venues/:id/reviews` |
| 156 | POST | `/v1/organizers/:id/reviews` (405 : seul GET existe) |
| 157 | GET | `/v1/venues/:id/reviews` |
| 158 | GET | `/v1/events/:id/reviews` (405 : seul POST existe) |
| 159 | PUT / DELETE | `/v1/reviews/:id/helpful` |

### Musique : état, votes en direct, morceaux enregistrés (§ J)

| Route | Méthode | Chemin |
| --- | --- | --- |
| 160 | GET | `/v1/events/:id/music` |
| 161 | POST | `/v1/events/:id/music/unlock` |
| 162 | GET | `/v1/events/:id/vote-list` |
| 163 | PUT | `/v1/vote-lists/:voteListId/tracks/:trackId/vote` |
| 164 | DELETE | `/v1/vote-lists/:voteListId/tracks/:trackId/vote` |
| 165 | GET | `/v1/me/saved-songs` |
| 166 | PUT | `/v1/me/saved-songs` |
| 167 | DELETE | `/v1/me/saved-songs/:id` |

### Profil et compte (§ K)

| Route | Méthode | Chemin |
| --- | --- | --- |
| 168 | GET | `/v1/usernames/:username/availability` |
| 169 | POST | `/v1/me/avatar` |
| 170 | POST | `/v1/me/profile/cancel-deletion` |
| 171 | POST | `/v1/me/data-export` |

### Admin (§ L)

| Route | Méthode | Chemin |
| --- | --- | --- |
| 172 | GET | `/v1/admin/artists` |
| 173 | POST | `/v1/admin/artists` |
| 174 | PATCH | `/v1/admin/artists/:id` |
| 175 | PUT | `/v1/admin/events/:id/lineup` |
| 176 | GET | `/v1/admin/events/:id/vote-lists` |
| 177 | POST | `/v1/admin/events/:id/vote-lists` |
| 178 | PATCH | `/v1/admin/vote-lists/:id` |
| 179 | DELETE | `/v1/admin/vote-lists/:id` |
| 180 | GET | `/v1/admin/events/:id/venue-code` |
| 181 | POST | `/v1/admin/events/:id/venue-code/rotate` |
| 182 | POST | `/v1/admin/checkins` |
| 183 | DELETE | `/v1/admin/checkins/:checkinId` |
| 184 | POST | `/v1/admin/tickets/:ticketId/collect-payment` |
| 185 | GET | `/v1/admin/events/:id/guests` |

Les routes admin ont été appelées avec un compte qui n'est pas partenaire. Une route présente répondrait `403 no_organizer` (comme `/v1/admin/song-suggestions`), pas « Page non trouvée ».

### Social : médias, profils, publications, stories, « à la une » (§ Q)

| Route | Méthode | Chemin |
| --- | --- | --- |
| 186 | POST | `/v1/media` |
| 187 | GET | `/v1/users/:idOrUsername` |
| 188 | GET | `/v1/users/:id/posts` |
| 189 | POST | `/v1/users/:id/follow` |
| 190 | DELETE | `/v1/users/:id/follow` |
| 191 | GET | `/v1/users/:id/followers` |
| 192 | GET | `/v1/users/:id/following` |
| 193 | POST | `/v1/posts` |
| 194 | GET | `/v1/posts/:id` |
| 195 | PATCH | `/v1/posts/:id` |
| 196 | DELETE | `/v1/posts/:id` |
| 197 | POST | `/v1/posts/:id/report` |
| 198 | POST | `/v1/stories` |
| 199 | GET | `/v1/users/:id/stories` |
| 200 | POST | `/v1/stories/:id/views` |
| 201 | GET | `/v1/stories/:id/viewers` |
| 202 | GET | `/v1/me/stories/archive` |
| 203 | GET | `/v1/users/:id/highlights` |
| 204 | GET | `/v1/highlights/:id` |
| 205 | POST | `/v1/highlights` |
| 206 | PATCH | `/v1/highlights/:id` |
| 207 | DELETE | `/v1/highlights/:id` |
| 208 | GET | `/v1/organizers/:id/posts` |
| 209 | GET | `/v1/venues/:id/posts` |
| 210 | POST | `/v1/admin/organizers/:id/posts` |
| 211 | DELETE | `/v1/admin/posts/:id` |

### Alertes de lieu (§ D.7, nouveau)

| Route | Méthode | Chemin |
| --- | --- | --- |
| 213 | PUT | `/v1/me/venue-alerts/:venueId` |
| 214 | DELETE | `/v1/me/venue-alerts/:venueId` |

## Non vérifié ici

- **Prérequis du § B et les autres changements « EXT » :** seuls les § C.1, C.2, C.3 et R.1 ont été vérifiés.
- **Tâches planifiées du § M** (expiration des réservations temporaires, rappels, suppression, etc.) : invisibles de l'extérieur.
- **Réponses pour un compte partenaire :** le compte de test n'est pas partenaire, donc les réponses admin pour un vrai partenaire n'ont pas été vues.

## Ordre conseillé

Ce qui débloque le plus d'écrans de l'app en premier :

1. **Les bugs 1–3 ci-dessus**, et le changement suivi / alertes sur la route 133.
2. **§ J musique (160–167), puis le côté admin (176–181).** La page événement affiche déjà les cartes musique et attend ces routes.
3. **§ F artistes et line-ups (138–144, 172–175).**
4. **§ I avis (154–159).**
5. **§ G paiement et réservation (145–152), et § H (153).**
6. **§ E classements Découvrir (136–137).**
7. **§ K profil (168–171), puis § Q social (186–211).**
