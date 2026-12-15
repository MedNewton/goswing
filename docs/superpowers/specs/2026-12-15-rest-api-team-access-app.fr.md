# GoSwing — Accès équipe dans l'app (mode équipe) : spec backend

**Date :** 2026-12-15
**Statut :** prête pour OPTIDEEP.
**Apps :** l'app mobile (`goswing`). Le site (`goswing-admin`) est déjà fait pour cette partie : Équipe et permissions est en ligne.
**Complète :** la Phase 5 (`2026-12-07-rest-api-phase-5-admin-website.fr.md`), surtout § A.3 (rôles), § D (adhésions), § F (équipe et invitations), § K (porte), § N (musique) et § M (avis).

## Ce que sont les « Accès »

Un lieu ou un organisateur (un **partenaire**) donne des accès à son équipe dans GoSwing Business (le site, § F de la Phase 5). Le propriétaire invite une personne par e-mail ou téléphone et lui donne :

- un **rôle** : `owner`, `admin` ou `member` ;
- des **permissions dans l'app** : `entry`, `music` et/ou `social` ;
- un **périmètre d'événements** (`eventAccess`) : tous les événements, ou seulement certains.

Les admins travaillent sur le site. **Les membres travaillent uniquement dans l'app mobile.** Cette spec couvre ce côté app, le **mode équipe** :

1. **Profils partenaires.** L'app montre les partenaires dont vous faites partie et vos invitations en attente. Vous acceptez ou refusez dans l'app, et vous passez de votre profil personnel à un profil partenaire. Un appui long sur l'onglet Profil permet de changer.
2. **Accueil** d'un profil partenaire. Les événements de ce soir et une carte par permission (« 146 / 240 entrés », « 148 demandes de morceaux », « 3 avis à traiter »).
3. **Entrée** (équipe de porte). Scan des QR codes, liste d'invités, check-in, encaissement à la porte, stats de porte, et un mode hors ligne.
4. **Musique** (DJ, équipe musique). Demandes de morceaux, liste de vote, vote en direct (pause, reprise, marquer joué) et statistiques musique.
5. **Social** (community manager). Dans cette phase : **lecture des avis et réponses aux avis uniquement**.

La plupart repose sur des routes de la Phase 5 que le site utilise déjà et qui sont **en ligne** (vérifié le 2026-12-15 avec le compte de test propriétaire). Ce document liste :

- ce qui doit être vrai pour les **membres** (§ B). Ce n'est pas encore testable : nous n'avons qu'un compte de test propriétaire ;
- les **petits ajouts** dont l'app a besoin (§ C–F, nouvelles routes **380–385**) ;
- l'ordre de travail (§ G).

**Hors périmètre (inchangé depuis la Phase 5) :**
- Le Social au-delà des avis : messagerie, commentaires, publications, médias et stories, modification de la page publique, groupe communautaire. Le design les contient ; ils viendront avec Communauté / Messagerie.
- Le côté artiste (« gérer la musique depuis mon profil artiste », « Artistes avec accès » pour les artistes du line-up). Il dépend du Line-up, qui est exclu.
- Les paiements : mode test (Phase 5 § A.9). L'encaissement à la porte enregistre la carte ou les espèces, sans mouvement d'argent.

**Références :** « § X » est une section de ce document. « Phase 5 § X » est une section de la spec Phase 5. Les numéros de route suivent le catalogue commun : la Phase 5 s'arrête à 376 et ce document utilise **380–385**.

> **Commencer ici.**
> 1. Vérifier les règles des membres du § B. Elles sont la base de tout le mode équipe.
> 2. Puis corriger le bug d'en-tête du § B.3, une correction d'une ligne.
> 3. Puis faire les ajouts dans l'ordre du § G. L'app est construite d'après cette spec. Comme le site, elle masque un bloc tant que sa route répond un `404` HTML (Phase 5 § V.3), donc chaque route livrée débloque un écran.

---

## Sommaire

- A. Écrans et routes utilisées
- B. Membres : règles d'accès à garantir
- C. Profils partenaires, invitations et accueil
- D. Entrée (porte)
- E. Musique
- F. Social (avis) et notifications
- G. Ordre de travail
- H. Décisions

---

## A. Écrans et routes utilisées

« En ligne » = a répondu 200 pour le compte de test propriétaire le 2026-12-15. Tous les appels `/v1/admin/*` sont envoyés avec `X-Organizer-Id` = le profil partenaire au nom duquel l'utilisateur agit.

| Écran (design) | Utilise (en ligne) | Nouveau ou modifié |
|---|---|---|
| Sélecteur de profil : profil personnel, profils partenaires, carte d'invitation | 232 `GET /v1/admin/memberships`, 247 `GET /v1/me/team-invitations`, 248 accepter, 249 refuser | EXT 232 `include=today` (§ C.1), EXT 247 (§ C.2) |
| « Ce que débloque chaque permission », « Défini par … dans GoSwing Business » | 232 (`role`, `permissions`, `eventAccess`) | EXT 232 `grantedBy` (§ C.1) |
| Accueil partenaire (événements de ce soir, cartes par permission) | — | **380** `GET /v1/admin/staff/events` (§ C.3) |
| Sélecteur d'événement (« Tous ce soir », une puce par événement) | 321 `GET /v1/admin/door/guests` (`events[]`) | 380 |
| Entrée · Scan (QR, code billet, carte de résultat, encaissement, derniers scans) | 182 `POST /v1/admin/checkins`, 184 encaissement, 183 annulation, 317 journal de scan (`staffUserId`) | EXT 182 champs hors ligne (§ D.2) |
| Entrée · Invités (recherche, filtres, check-in, encaissement, annulation) | 185 `GET /v1/admin/events/:id/guests`, 321 (tous ce soir), 315 en lot | EXT 185 `updatedSince` (§ D.3) |
| Entrée · Stats (entrés / attendus / taux de présence, arrivées par 30 min, par type de billet, paiements à la porte, par équipe de porte) | 316 résumé porte, 318 stats porte, 319 paiements porte | EXT 318 `byStaff` (§ D.4) |
| Entrée · bandeau hors ligne « Hors ligne · 12 check-ins à synchroniser » | — | **381** `POST /v1/admin/checkins/sync` (§ D.2) |
| Musique · Demandes (les plus demandés, les plus récents, ajouter à la liste, écarter, voir les écartés) | 108 `GET /v1/admin/song-suggestions?groupBy=track` | **382**, **383** écarter / rétablir (§ E.2) |
| Musique · Liste de vote (brouillon, publier, réordonner, choix perso, ajout auto du top) | 176–179, 342 | EXT 176/177/178 (§ E.3) |
| Musique · Direct (pause, reprise, marquer joué, votes, votants) | 176, 178, 342 | EXT 176 `voterCount` (§ E.3) |
| Musique · Stats (événement, et sur tous les événements du partenaire) | — | **384**, **385** (§ E.4) |
| Musique · verrou « Géré par l'artiste · lecture seule » | `musicSettings.managedBy` (Phase 5 § G.8) | `canEditMusic` dans 380, 403 `music_managed_by_artist` (§ E.1) |
| Social · Avis (liste, répondre, modifier la réponse) | 102 liste, 103 stats, 104–107 réponses | les membres avec `social` peuvent lire 102–103 (§ B.1) |
| « Votre accès à X a été retiré », « Permission Musique retirée par un admin » | 403 `not_a_member`, 403 `forbidden_permission` | push `team.member_removed`, `team.member_updated` (§ F.2) |

La recherche de morceaux pour « ajouter vos choix » utilise la recherche publique Deezer depuis l'app (pas de route Odoo), avec le format Deezer déjà accepté par la route 177 (Phase 5 § N).

---

## B. Membres : règles d'accès à garantir

La Phase 5 § F.1 les définit. L'app dépend de chaque ligne ci-dessous. Nous n'avons pu tester qu'en **propriétaire** : merci de tester chaque ligne avec un vrai compte `member`.

### B.1 Ce qu'un membre peut appeler

Pour un `member`, avec `X-Organizer-Id` = le partenaire :

| Routes | `entry` | `music` | `social` | aucune |
|---|---|---|---|---|
| 60, 232, 233, 247–249, `/v1/me/*` | ✓ | ✓ | ✓ | ✓ |
| **380** événements équipe (§ C.3) | ✓ | ✓ | ✓ | ✓ (aucun événement renvoyé) |
| 182–185, 315, 316–319, 321, **381** (porte) | ✓ événements dans `eventAccess` | — | — | — |
| 108, 176–181, 342, **382–385** (musique) | — | ✓ événements dans `eventAccess` | — | — |
| 102, 103 (lire les avis), 104–107 (réponses) | — | — | ✓ | — |
| Tout le reste sous `/v1/admin/*` (CRUD événements 66–89, réservations 90–94, invités, finances, équipe, vérification…) | 403 `forbidden_permission`, `details.required: "admin"` |

**Changement par rapport à la Phase 5 :** les membres avec `social` peuvent aussi appeler **102 et 103**. La matrice de la Phase 5 n'ouvrait que 104–107, donc un membre pouvait répondre à un avis sans pouvoir lister les avis.

**Périmètre d'événements :**
- La route 380 ne renvoie que les événements dans l'`eventAccess` du membre.
- Les routes 321 et 108 (sans `eventId`) ne renvoient que les lignes des événements du périmètre.
- Un appel sur un événement hors périmètre renvoie **403 `forbidden_permission`** avec `details.required: "eventAccess"`.
- La route 182 (scan) a un cas particulier : un billet d'un événement hors périmètre répond **`wrong_event`**, comme aujourd'hui, pour que la porte affiche « Billet pour un autre événement ». Elle ne répond pas 403.

**Propriétaires et admins :**
- Ils ont toutes les permissions sur tous les événements (Phase 5 § A.3).
- L'app ne montre à un admin que les outils de ses `permissions[]`. L'API ne les limite pas par permission.

### B.2 Erreurs auxquelles l'app réagit

| Réponse | Quand | Ce que fait l'app |
|---|---|---|
| 403 `not_a_member` (en ligne) | L'utilisateur a été retiré du partenaire, ou l'a quitté. | Retour au profil personnel, message « Votre accès à X a été retiré », rechargement de 232. |
| 403 `forbidden_permission` + `details.required` = `entry`, `music` ou `social` | La permission a été retirée pendant que l'app était ouverte. | Rechargement de 232, fermeture de l'outil, message « Permission Musique retirée par un admin ». |
| 403 `forbidden_permission` + `details.required` = `eventAccess` | L'événement a été retiré du périmètre du membre. | Rechargement de 380. |
| 403 `partner_not_verified` | Les routes porte et musique sont soumises à la vérification (Phase 5 § A.4). | L'outil affiche « Disponible quand X sera vérifié ». |

### B.3 Bug : les routes exemptées doivent ignorer un `X-Organizer-Id` périmé

- **Aujourd'hui :** `GET /v1/admin/memberships` (232) répond **403 `not_a_member`** quand la requête porte un `X-Organizer-Id` dont l'utilisateur ne fait plus partie.
- **Attendu :** la Phase 5 § D liste 232 comme **exemptée** de `X-Organizer-Id`. Les routes exemptées (60–65, 115, 230, 232, 233, 246–249, `/v1/me/*`) doivent **ignorer** l'en-tête.
- **Pourquoi c'est important :** c'est précisément le moment où l'app a besoin de 232 : après un retrait d'accès, pour savoir quels profils restent.

---

## C. Profils partenaires, invitations et accueil

### C.1 EXT route 232 — GET `/v1/admin/memberships`

Nouveau paramètre optionnel : `include=today` (liste séparée par des virgules, seulement `today` pour l'instant). Nouveaux champs sur chaque élément :

| Champ | Type | Notes |
|---|---|---|
| `grantedBy` | `{ "name": "Inès" }` \| null | Qui a donné ou modifié en dernier cette adhésion. Le sélecteur affiche « Défini par Inès (fondatrice) dans GoSwing Business ». `null` pour le propriétaire. |
| `today` | objet \| null | Seulement avec `include=today`. `null` quand le partenaire n'a pas d'événement dans la fenêtre. |

`today` (fenêtre : événements où `(doorsOpenAt ou startsAt) − 2 h ≤ maintenant < endsAt`, ou qui commencent avant 06:00 le lendemain dans le fuseau du partenaire, limités à l'`eventAccess` du membre) :

```json
{
  "eventCount": 2,
  "firstStartsAt": "2026-12-15T21:45:00Z",
  "ticketsSold": 320,
  "checkedIn": 146,
  "songRequests": 148,
  "reviewsToAnswer": 3
}
```

- `ticketsSold` et `checkedIn` comptent des billets (Phase 5 § J.0). Les envoyer seulement quand l'adhésion a `entry` (ou est propriétaire ou admin), sinon `null`.
- `songRequests` compte les suggestions distinctes (invité, morceau) (Phase 5 § O.0). L'envoyer seulement avec `music`, sinon `null`.
- `reviewsToAnswer` compte les avis du partenaire sans réponse. L'envoyer seulement avec `social`, sinon `null`. Il n'est pas limité à ce soir.

Ces champs construisent les sous-titres du sélecteur : « Ce soir · 2 événements · 320 invités », « Ce soir · 148 demandes ».

### C.2 EXT route 247 — GET `/v1/me/team-invitations`

La carte d'invitation dit « Kasa Nights vous a invité · Organisateur · permission Social ». En dessous, elle liste ce que permet chaque permission, puis les boutons Accepter et Refuser. Chaque élément doit porter :

| Champ | Notes |
|---|---|
| `partner { id, name, initials, logoUrl, partnerType }` | `partnerType` donne le libellé « Lieu » ou « Organisateur ». |
| `invitedBy { displayName }` | « envoyée par Awa » |
| `role`, `permissions[]` | déjà spécifiés |
| `eventAccess` | **nouveau** : `"all"` ou `{ "count": 2, "titles": ["Deep House Session", "Afro Night"] }`. L'app affiche « Tous les événements » ou « 2 événements ». |
| `expiresAt` | déjà spécifié |

**Push :** `team.invitation_sent` doit arriver sur les appareils de l'invité quand il a déjà un compte (la Phase 5 § O le prévoit). Utiliser le lien profond `gooswing://team-invitations`.

### C.3 Route 380 — GET `/v1/admin/staff/events`

Les événements sur lesquels l'appelant peut travailler, pour l'accueil partenaire, le sélecteur d'événement et la liste d'événements de Musique. Les membres peuvent appeler cette route, contrairement à la route 75 (liste des événements), qui leur est fermée.

**Accès :** propriétaire, admin, membre (toute permission). **Soumise à vérification :** non. Ne renvoie aucun événement quand le partenaire n'est pas vérifié, car un partenaire non vérifié n'a pas d'événement publié.

**Paramètres**

| Paramètre | Notes |
|---|---|
| `window` | `tonight` (par défaut ; même fenêtre qu'au § C.1), `upcoming` (début ≥ maintenant, les 30 prochains jours) ou `past` (terminés dans les 30 derniers jours). |
| `permission` | optionnel `entry \| music \| social`. Ne garde que les événements où l'appelant a cette permission. |
| `limit`, `cursor` | 20 par défaut, 50 max. |

**Réponse 200**

```json
{
  "items": [
    {
      "id": "uuid",
      "title": "Deep House Session",
      "startsAt": "2026-12-15T22:00:00Z",
      "endsAt": "2026-12-16T04:00:00Z",
      "doorsOpenAt": "2026-12-15T21:45:00Z",
      "lastEntryAt": "2026-12-16T01:00:00Z",
      "venueName": "Studio Neuf",
      "heroImageUrl": "https://… | null",
      "status": "published",
      "myPermissions": ["entry", "music"],
      "door": { "ticketsSold": 240, "checkedIn": 146, "unpaidTickets": 18, "dueCents": 32400, "currency": "EUR" },
      "music": {
        "mode": "both",
        "managedBy": "both",
        "canEditMusic": true,
        "suggestionsCloseAt": "2026-12-15T21:00:00Z",
        "votingOpensAt": "2026-12-15T22:00:00Z",
        "songRequests": 148,
        "voteList": { "id": "uuid", "status": "draft", "trackCount": 5 }
      }
    }
  ],
  "nextCursor": null,
  "hasMore": false
}
```

**Règles**
- `myPermissions` sont les permissions de l'appelant sur cet événement : un propriétaire ou un admin a tout, un membre a ses `permissions[]` quand l'événement est dans son `eventAccess`. Les événements où la liste serait vide ne sont pas renvoyés.
- `door` n'est présent que si `entry` est dans `myPermissions`, sinon `null`. Les compteurs sont les mêmes que ceux de la route 316.
- `music` n'est présent que si `music` est dans `myPermissions`, sinon `null`.
  - `mode` vaut `both | vote | suggest | none` (`musicSettings` de l'événement).
  - `canEditMusic` est expliqué au § E.1.
  - `voteList` est la liste actuelle de l'événement (ouverte, sinon le brouillon ou la liste fermée la plus récente), ou `null`.
- `lastEntryAt` est la règle de porte « dernière entrée » quand le lieu en fixe une, sinon `null`.
- `ETag` / `304` obligatoires. L'accueil interroge la route toutes les 30 s.

---

## D. Entrée (porte)

La Phase 5 § K fait référence. L'app utilise les mêmes routes que l'écran check-in du site. Ajouts :

### D.1 Parcours de scan (en ligne, pour référence)

- Le scanner envoie `POST /v1/admin/checkins` (182) avec `{ eventId, qrValue }`, ou `{ eventId, ticketCode }` pour un code tapé.
- La carte de résultat affiche un des quatre états. Les trois premiers viennent de `result` ; « non valide ce soir » vient des codes d'erreur :
  - valide, avec `checked_in` ;
  - paiement dû à la porte, avec `payment_due`. L'encaissement passe par 184 avec `checkInAfterPayment: true` ;
  - « ne pas laisser entrer », avec `banned` ;
  - non valide ce soir, avec `already_checked_in` (affiche l'heure et qui a fait le check-in), `wrong_event` (affiche « Passer à … ») ou un billet annulé.
- Le mode « Tous ce soir » envoie le scan sans `eventId`. **Merci de confirmer** que 182 accepte `eventId: null` quand l'appelant peut travailler sur plusieurs événements ce soir. Le serveur trouve alors l'événement du billet et vérifie qu'il est dans le périmètre et dans la fenêtre de ce soir.
  - Si oui : le résultat ajoute `eventId` et `eventTitle`.
  - Sinon : l'app scanne un événement à la fois, et `wrong_event` renvoie `otherEventId` / `otherEventTitle` pour que l'app propose « Passer à {e} ».

### D.2 Check-ins hors ligne

La porte n'a souvent pas de réseau. Hors ligne, l'app :
- continue de scanner avec la liste d'invités téléchargée (§ D.3) ;
- marque les invités comme entrés sur l'appareil ;
- met les scans en file d'attente.

Au retour du réseau, elle envoie la file.

**EXT route 182 :** nouveaux champs optionnels.

| Champ | Notes |
|---|---|
| `clientScanId` | UUID créé par l'app. **Clé d'idempotence par utilisateur :** la même valeur renvoyée donne le premier résultat, sans nouveau check-in ni nouvelle ligne de journal. |
| `scannedAt` | Heure ISO du scan sur l'appareil. Acceptée de `doorsOpenAt − 2 h` jusqu'à maintenant plus 2 minutes d'écart d'horloge ; sinon 422 `invalid_scanned_at`. Enregistrée comme heure du check-in, et comme `at` dans le journal de scan. |
| `offline` | booléen. Enregistré sur la ligne du journal de scan, pour que le journal du site affiche « synchronisé ». |
| `gate` | Libellé optionnel, 1 à 20 caractères (« Porte 1 »). Enregistré sur le check-in et la ligne du journal. Renvoyé dans les éléments de 317 et dans `byStaff` de 318. Le design affiche « Vous · Porte 1 ». |

**Route 381 — POST `/v1/admin/checkins/sync`**

Envoie les scans en attente en un seul appel. **Accès :** comme 182. **Soumise à vérification :** oui.

```json
// requête (100 éléments max, dans l'ordre des scans)
{ "items": [ { "clientScanId": "uuid", "eventId": "uuid", "qrValue": "…", "scannedAt": "ISO", "method": "qr", "gate": "Porte 1" } ] }
// 200
{ "results": [ { "clientScanId": "uuid", "result": "checked_in", "checkinId": "uuid", "checkedInAt": "ISO", "error": null },
               { "clientScanId": "uuid", "result": "error", "error": { "code": "already_checked_in", "checkedInAt": "ISO", "checkedInBy": "Sami" } } ] }
```

- Chaque élément exécute la logique de 182, idempotente sur `clientScanId`. Les éléments acceptent `qrValue`, `ticketCode` ou `ticketId`, comme 182.
- Un échec ne bloque pas les autres. 422 `too_many` au-delà de 100 éléments.
- **Règle de conflit :** deux portes peuvent faire entrer le même billet hors ligne. Le `scannedAt` **le plus ancien** l'emporte. L'autre élément reçoit `already_checked_in`, avec l'heure et le nom du gagnant.
- **Encaissement hors ligne :** l'élément ajoute `collect { "method": "cash" | "card_terminal", "amountCents": 1300 }`. Il exécute la logique de 184 avant le check-in, avec `collectedAt = scannedAt`. Le mode test s'applique : aucun mouvement d'argent.

### D.3 EXT route 185 — liste d'invités pour le hors ligne

- Nouveau paramètre `updatedSince` (ISO). Il ne renvoie que les billets dont le check-in, le paiement ou la validité ont changé depuis. Chaque élément porte `updatedAt`. Les billets supprimés ou annulés reviennent avec leur nouveau statut, pour que l'app les retire.
- `limit` peut aller jusqu'à **500** pour cette route, pour télécharger une liste complète en quelques pages.
- La réponse ajoute `serverTime` (ISO). L'app l'envoie comme prochain `updatedSince`.
- Avec `updatedSince`, l'`ETag` reste valable.

Pareil pour **321** (tous ce soir).

### D.4 EXT route 318 — stats de porte : par équipe de porte

Ajoute le bloc « Par équipe de porte » (une ligne par membre de l'équipe : « Vous · Porte 1 · 68 check-ins ») :

```json
"byStaff": [ { "staff": { "userId": "uuid", "name": "Nora" }, "gate": "Porte 1", "checkins": 38 } ]
```

- Les compteurs sont les premiers check-ins par billet faits par cet utilisateur. Les check-ins annulés sont retirés.
- `gate` est la porte la plus récente de l'utilisateur sur cet événement, ou `null`.

---

## E. Musique

La Phase 5 § N fait référence. Les outils DJ utilisent les routes 108, 176–179 et 342 pour un événement.

### E.1 Qui peut modifier la musique d'un événement (`canEditMusic`)

`musicSettings.managedBy` vaut `artist | team | both` (Phase 5 § G.8). Le design affiche une vue en lecture seule quand la musique n'est pas gérée par l'équipe : « La musique de cet événement est gérée par Moreau depuis son profil artiste. Vous pouvez suivre les demandes, la liste de vote, les votes en direct et les stats. »

| `managedBy` | Propriétaire, admin, membre avec `music` |
|---|---|
| `team`, `both` | peut modifier |
| `artist` | **lecture seule**, mais seulement tant qu'au moins un artiste du line-up de l'événement a un accès musique artiste. Tant que l'accès artiste n'existe pas (Line-up, exclu), `artist` se comporte comme `both`, pour qu'aucun événement ne reste sans personne pour gérer sa musique. |

- La route 380 renvoie le résultat dans `music.canEditMusic`.
- Les écritures refusées par cette règle répondent **403 `music_managed_by_artist`**, avec `details.artistName`. Cela vaut pour 177, 178, 179, 342 et 382–383.
- Les lectures restent autorisées.

### E.2 Écarter des demandes

Le DJ masque les demandes qu'il ne jouera pas. « Voir les 3 écartés » les fait revenir.

**Route 382 — POST `/v1/admin/events/:id/song-suggestions/dismiss`**

`{ "trackKeys": ["deezer:3135556"] }` → **204**.
- Marque ces morceaux comme écartés pour cet événement. C'est par événement, pas par utilisateur : toute l'équipe musique voit la même liste.
- Idempotent.
- Ligne d'activité `music.suggestion_dismissed`.

**Route 383 — DELETE `/v1/admin/events/:id/song-suggestions/dismiss`**

`{ "trackKeys": [...] }` pour en rétablir certains, ou sans corps pour tout rétablir → **204**.

**EXT route 108** (`groupBy=track`) :
- Chaque ligne ajoute `dismissed` (booléen).
- Nouveau paramètre `dismissed=exclude` (par défaut), `only` ou `include`.
- La réponse ajoute `dismissedCount`.
- Un morceau écarté qui reçoit une nouvelle suggestion reste écarté.

### E.3 Détails de la liste de vote

| Route | Changement |
|---|---|
| EXT 176 | Chaque liste ajoute `voterCount` (invités distincts ayant voté), à côté de `totalVotes`. L'en-tête du direct affiche « 1 240 votes · 312 votants ». |
| EXT 177, 178 | Nouveau champ de liste `autoAddTop` (entier 0–10, 0 par défaut). À la fermeture des suggestions de l'événement (`suggestionsCloseAt`), une tâche ajoute les N morceaux les plus demandés qui ne sont ni écartés ni déjà dans la liste. Elle les ajoute au brouillon de l'événement, ou à la liste ouverte s'il y en a une. Elle ajoute chaque morceau une seule fois, écrit l'activité `music.auto_added` et laisse `autoAddTop` tel quel. L'interrupteur du design : « Ajouter automatiquement le top des demandes · ajoute les 3 morceaux les plus demandés à la fermeture des suggestions ». |
| 178 | Réordonner : merci de confirmer que `trackIds` dans le nouvel ordre est accepté en `draft` et en `open`. Le DJ monte et descend les morceaux. |

### E.4 Stats musique

**Route 384 — GET `/v1/admin/events/:id/music-insights`**

```json
{
  "songRequests": 148,
  "suggesters": 61,
  "suggestersShareOfGuests": 0.25,
  "votes": 1240,
  "voters": 74,
  "votersShareOfCheckedIn": 0.51,
  "top": [
    { "trackKey": "deezer:3135556", "title": "Show Me Love", "artistName": "Robin S.", "artworkUrl": "…", "requests": 31, "votes": 142, "status": "played" }
  ],
  "sources": [ { "provider": "deezer", "share": 0.68 }, { "provider": "apple_music", "share": 0.32 } ]
}
```

- `top` contient les 10 morceaux les plus demandés. `status` vaut `played` (`playedAt` renseigné dans une liste de l'événement), `in_list` ou `not_added`.
- `suggestersShareOfGuests` = suggéreurs ÷ `ticketsSold`. `votersShareOfCheckedIn` = votants ÷ `checkedIn`. Les deux valent `null` quand le diviseur est 0.
- `sources` regroupe les suggestions par `provider`.
- `ETag` obligatoire.

**Route 385 — GET `/v1/admin/music-insights`**

Les mêmes chiffres sur tous les événements du partenaire. **Paramètres :** `from`, `to`, les 90 derniers jours par défaut.

```json
{ "eventsWithRequests": 14, "avgRequestsPerEvent": 121, "topTrack": { "title": "Show Me Love", "artistName": "Robin S.", "requests": 212 } }
```

Pour les membres, seuls les événements de leur `eventAccess` comptent.

---

## F. Social (avis) et notifications

### F.1 Avis

- Un membre avec `social` lit les avis avec **102 / 103** (§ B.1) et répond avec **104–107**. Les réponses sont signées du nom du partenaire : « Réponse de Studio Neuf ».
- **Merci de confirmer** qu'une réponse enregistre le membre de l'équipe qui l'a écrite, pour le journal d'activité (« Inès R. a répondu à 3 avis au nom de Studio Neuf »).

### F.2 Notifications au membre

| Événement | Aujourd'hui (Phase 5 § O) | Nécessaire pour l'app |
|---|---|---|
| `team.invitation_sent` | e-mail/SMS, plus push quand la personne a un compte | inchangé ; lien profond `gooswing://team-invitations` |
| `team.member_updated` (permission ou périmètre modifié) | push au membre | ajouter `data { organizerId, permissions, eventAccess }` pour que l'app se mette à jour sans rechargement |
| `team.member_removed` | e-mail uniquement | **ajouter push + in-app** avec `data { organizerId, organizerName }`. L'app affiche « Votre accès à X a été retiré ». |
| `staff.event_tonight` (nouveau, optionnel) | — | push à l'ouverture des portes − 1 h aux membres avec `entry` ou `music` sur l'événement : « Ce soir chez Studio Neuf · ouverture 22:45 ». Désactivé par défaut ; préférence `teamShifts`. |

---

## G. Ordre de travail

1. **§ B.1 et § B.3 :** règles d'accès des membres et bug de l'en-tête exempté. Sans eux, rien ne marche pour un membre.
2. **380** événements équipe. L'accueil partenaire et tous les outils partent de là.
3. **EXT 232** (`today`, `grantedBy`) et **EXT 247** (`eventAccess`) : sélecteur et carte d'invitation.
4. **381**, EXT 182 et EXT 185 : porte hors ligne. Le scan fonctionne en ligne sans eux.
5. **382–383**, EXT 176–178 : demandes DJ et détails de la liste de vote.
6. **384–385** : stats musique.
7. **EXT 318** `byStaff` et notifications du § F.2.

## H. Décisions

| # | Décision | Pourquoi |
|---|---|---|
| H1 | Les membres voient les événements d'un partenaire uniquement via **380**, pas la route 75. | La route 75 renvoie l'événement complet (prix, réglages) pour l'éditeur du site. 380 ne renvoie que ce dont l'équipe a besoin, par permission. |
| H2 | Conflits hors ligne : **le premier scan l'emporte**. | C'est ce qui s'est passé à la porte, et les deux membres de l'équipe voient la même réponse après la synchronisation. |
| H3 | Les demandes écartées sont **par événement**, partagées par l'équipe musique. | Deux DJ le même soir doivent voir la même liste. |
| H4 | `managedBy: artist` se comporte comme `both` tant que l'accès artiste n'existe pas. | Sinon un événement pourrait se retrouver sans personne autorisée à gérer sa musique. |
| H5 | Les outils « Social » autres que les avis restent hors périmètre. | Messagerie et Communauté ne sont pas construites. La permission est déjà enregistrée. |
