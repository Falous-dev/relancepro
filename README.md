# RelancePro

Micro-SaaS de **relance de devis** et de **demande d’avis Google par e-mail uniquement** (sans SMS), conçu avec une interface éditoriale suisse sobre et une architecture légère prête pour un déploiement local ou Docker.

## Fonctionnalités MVP

- **Page vitrine publique (`/`) & accès application (`/app`)** : présentation produit orientée B2B local (fonctionnement, comparatif e-mail vs SMS, tarifs, FAQ) avec accès direct vers `/app` (connexion / création de compte démo).
- **Compte commerce** : authentification par e-mail/mot de passe, nom d’enseigne, lien fiche Google Review, signature e-mail, fuseau horaire et délai initial d’envoi avis (J+1 ou J+2).
- **Formulaire rapide « Nouveau suivi »** : création en quelques secondes d’un suivi `Devis` ou `Avis Google` (prénom, e-mail, montant optionnel, date de référence).
- **Automatisations e-mail planifiées (worker cron)** :
  - **Avis Google** : envoi initial à J+1 ou J+2, puis **relance unique à J+7** uniquement si le lien n’a pas été cliqué.
  - **Devis** : relance à **J+3** puis **J+5**, arrêt immédiat dès qu’un suivi passe à `Accepté`, `Refusé`, `Arrêté` ou `Désinscrit`.
- **Tableau de bord** : 3 compteurs (envoyés, cliqués/ouverts, à relancer), tableau filtrable (type, statut, recherche), actions rapides (`Accepté`, `Refusé`, `Stop`), export CSV compatible Excel (UTF-8 BOM + protection anti-injection de formules).
- **Éditeur de modèles FR** : 4 modèles sobres personnalisables avec variables `{{prenom}}`, `{{enseigne}}`, `{{lien_avis}}` et aperçu en direct.
- **Conformité & pages publiques** : lien de désinscription (`opt-out`) obligatoire sur chaque e-mail + entête `List-Unsubscribe`, pages publiques `/p/unsubscribe/:token` et `/p/confirm/:token`.

## Stack technique

- **Frontend** : React 19, TypeScript, Vite, CSS éditorial suisse (`#F7F6F2`, `#FFFFFF`, `#E2E0D8`, `#141413`, `#1D4ED8`).
- **Backend** : Node.js 22, TypeScript, Express, Zod, JWT, `bcryptjs`, `node-cron`.
- **Base de données** : SQLite (`better-sqlite3`, mode WAL).
- **E-mail** : abstraction multi-provider (`console` en dev, `smtp` via Nodemailer, `resend` via API REST).

## Démarrage rapide en local

### Prérequis

- Node.js 22+
- npm 10+

### Installation

```bash
cp .env.example .env
npm run install:all
```

Lancer l’API et le frontend dans deux terminaux :

```bash
# Terminal 1 — Backend (http://localhost:3001)
npm run dev:backend

# Terminal 2 — Frontend (http://localhost:5173)
npm run dev:frontend
```

En mode `EMAIL_PROVIDER=console` (par défaut), les e-mails générés par le worker sont affichés dans la console du backend et enregistrés dans le journal de l’onglet **Compte**.

### Exécuter le worker manuellement

Vous pouvez cliquer sur **« Traiter les relances dues »** dans le tableau de bord, ou lancer une passe unique en CLI :

```bash
npm --prefix backend run worker:once
```

## Configuration e-mail (SMTP / Resend)

Copiez `.env.example` vers `.env` et adaptez les variables :

### Option 1 — SMTP (Nodemailer)

```env
EMAIL_PROVIDER=smtp
EMAIL_FROM_NAME="Atelier Dupont"
EMAIL_FROM_ADDRESS=suivi@atelier-dupont.fr
SMTP_HOST=smtp.votre-fournisseur.fr
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=votre-utilisateur
SMTP_PASS=votre-mot-de-passe
```

### Option 2 — Resend

```env
EMAIL_PROVIDER=resend
EMAIL_FROM_NAME="Atelier Dupont"
EMAIL_FROM_ADDRESS=suivi@atelier-dupont.fr
RESEND_API_KEY=re_xxxxxxxxx
```

> En production, définissez impérativement un `JWT_SECRET` aléatoire d’au moins 24 caractères (`openssl rand -hex 32`) ainsi que `APP_URL` et `API_PUBLIC_URL` avec votre domaine HTTPS public (nécessaire pour les liens de suivi et de désinscription).

## Déploiement Docker

```bash
cp .env.example .env
# Renseigner JWT_SECRET, APP_URL, API_PUBLIC_URL et le provider e-mail dans .env
docker compose up -d --build
```

L’image multi-stage compile le frontend et le sert directement depuis le serveur Express sur le port `3001`, avec persistance SQLite dans le volume `relancepro_data`.

## Tests & build

```bash
npm test
npm run build
```

## Limites connues du MVP

- **Mono-instance SQLite** : adapté à un volume PME / artisan ; pour une montée en charge multi-instances, migrer SQLite vers PostgreSQL et isoler le worker dans une file dédiée.
- **Suivi d’ouverture (pixel 1×1)** : les clients mail modernes (Apple Mail Privacy Protection, proxys d’images) peuvent bloquer ou précharger le pixel ; l’indicateur de clic sur `{{lien_avis}}` reste plus fiable.
- **Authentification** : 1 compte par commerce sans récupération de mot de passe par e-mail dans ce MVP.
- **Délivrabilité** : en production, configurez les enregistrements DNS SPF, DKIM et DMARC sur le domaine utilisé dans `EMAIL_FROM_ADDRESS`.
