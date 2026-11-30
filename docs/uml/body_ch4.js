  function insertFig(file, num, title, maxW = 600, maxH = 600) {
    const figPath = path.join(__dirname, 'docs', 'uml', file);
    if (!fs.existsSync(figPath)) throw new Error('Figure manquante : ' + figPath);
    const buf = fs.readFileSync(figPath);
    const w0 = buf.readUInt32BE(16);
    const h0 = buf.readUInt32BE(20);
    const k = Math.min(maxW / w0, maxH / h0, 1);
    return [
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 220, after: 80 },
        children: [new ImageRun({ type: 'png', data: buf, transformation: { width: Math.round(w0 * k), height: Math.round(h0 * k) } })],
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 60, after: 240 },
        children: [
          new TextRun({ text: `${num} : `, bold: true, size: 21, font: 'Times New Roman', color: NAVY }),
          new TextRun({ text: title, italics: true, size: 21, font: 'Times New Roman', color: SLATE_MUTED }),
        ],
      }),
    ];
  }

  children.push(
    ...chapterHeading('CHAPITRE IV', 'DÉPLOIEMENT, CONFIGURATION ET MESURE DES RÉSULTATS', false),
    p("Les chapitres précédents ont permis de diagnostiquer l'existant, de justifier les choix technologiques et de modéliser la plateforme « IML Digit ». Ce quatrième chapitre présente la concrétisation du projet. La première section décrit la procédure de mise en œuvre : configuration, mise en production sur une infrastructure cloud, puis les incidents réels rencontrés et les ajustements techniques qui en ont découlé. La seconde section expose la démarche de validation (tests automatisés, recette opérationnelle) et la mesure des performances, avec les résultats obtenus ainsi que les limites constatées."),

    // =================== SECTION 1
    sectionHeading("Section 1 : Procédure de mise en œuvre et d'exécution"),
    p("La plateforme a été construite de façon itérative entre le 9 octobre et le 23 novembre 2026, soit 94 livraisons (commits) versionnées dans un dépôt Git. La figure IV.1 résume les quatre grandes périodes de ce déroulement : le socle technique, les modules métier, la mise en ligne, puis la stabilisation."),
    ...insertFig('chrono.png', 'Figure IV.1', "Chronologie de réalisation et de mise en œuvre de la plateforme IML Digit (octobre – novembre 2026).", 600, 260),

    // ---- 1.1
    subSectionHeading('1.1. Étapes de configuration et de mise en production'),
    subSubHeading('A. Environnements de travail'),
    p("Deux environnements coexistent. Le premier, local, sert au développement et aux tests : il fonctionne sur le poste de travail avec une base PostgreSQL locale et se lance par un seul script (`start-dev.ps1`). Le second, distant, est l'environnement de production accessible aux utilisateurs de l'IML par navigateur, sur ordinateur comme sur mobile."),
    makeTable(
      ['Élément', 'Environnement local (développement)', 'Environnement de production'],
      [
        ['Frontend (React, Vite)', 'Serveur Vite, port 5173', 'Vercel : bundle compilé, distribué en HTTPS (iml-digital.vercel.app)'],
        ['Backend (Node.js, Express)', 'API sur le port 4000 (`tsx watch`)', 'Render : service web Node exécutant `npm start`'],
        ['Base de données', 'PostgreSQL local, port 5433 (`npm run dev:db`)', 'PostgreSQL hébergé par Supabase'],
        ['Liaison front–API', 'Proxy Vite vers `localhost:4000`', 'Règle de réécriture Vercel : `/api/v1/*` vers l\'API Render'],
        ['Envoi des e-mails', 'Mode simulation ou SMTP', 'Relais HTTPS `api/send-email.js` hébergé sur Vercel'],
        ['Déclenchement', 'Script `start-dev.ps1` (3 services)', 'Déploiement automatique à chaque `git push` sur `main`'],
      ],
      [22, 38, 40]
    ),
    tableCaption("Tableau IV.1 : Comparaison des environnements local et de production."),
    ...insertFig('deploy.png', 'Figure IV.2', "Architecture de déploiement de la plateforme IML Digit en production (Vercel, Render, Supabase).", 600, 330),

    subSubHeading('B. Procédure de mise en production'),
    p("La mise en production suit sept étapes ordonnées, chacune accompagnée d'un contrôle de vérification :"),
    makeTable(
      ['N°', 'Étape', 'Action réalisée', 'Contrôle de vérification'],
      [
        ['1', 'Externalisation des paramètres', "Les secrets et réglages sont placés dans des variables d'environnement (`DATABASE_URL`, `DIRECT_URL`, `SESSION_SECRET`, `FRONTEND_URL`, `STORAGE_DIR`, `PORT`, `NODE_ENV`) et jamais dans le code. Un fichier `.env.example` documente la liste sans aucune valeur secrète.", 'Le dépôt ne contient aucun secret ; le démarrage échoue si une variable obligatoire manque.'],
        ['2', 'Base de données', "Création du projet PostgreSQL sur Supabase puis application du schéma Prisma (`prisma db push`) et chargement des référentiels (`prisma/seed.ts` : rôles, permissions, secteurs, modèles de parcours).", 'Tables et index créés ; rôles et permissions présents.'],
        ['3', 'Compte administrateur', "Création du premier compte par le script `create-admin` à partir de variables d'environnement (e-mail et mot de passe fort), sans mot de passe en clair dans le dépôt.", 'Connexion possible ; mot de passe stocké haché (argon2id).'],
        ['4', 'Contrôle qualité avant livraison', "Compilation TypeScript stricte du frontend et du backend (`tsc`) et génération du bundle de production (`vite build`).", 'Code retour 0 exigé, sinon la livraison est refusée.'],
        ['5', 'Déploiement du backend', "Service web Render relié au dépôt GitHub ; la commande `npm start` applique le schéma, charge les référentiels puis lance le serveur Express.", "Route `/api/v1/health` renvoie « ok »."],
        ['6', 'Déploiement du frontend', "Projet Vercel relié au même dépôt ; le fichier `vercel.json` définit la réécriture `/api/v1/*` vers Render, la redirection de toutes les pages vers `index.html` (application à page unique) et les en-têtes de cache.", "Le site s'ouvre en HTTPS ; les appels d'API aboutissent."],
        ['7', "Relais d'e-mails", "Render bloquant les ports SMTP sortants, l'envoi des convocations passe par une fonction serverless Vercel en HTTPS (port 443) qui transmet au serveur SMTP.", "Un e-mail de test est reçu dans la boîte du destinataire."],
      ],
      [5, 17, 48, 30]
    ),
    tableCaption("Tableau IV.2 : Procédure de mise en production et contrôles associés."),
    p("Plusieurs choix de configuration renforcent la sécurité et la fiabilité en exploitation. L'API s'appuie sur le middleware Helmet pour les en-têtes de sécurité, sur une limitation du nombre de requêtes (`express-rate-limit`), sur des sessions stockées sous forme de jetons hachés transmis par cookie `HttpOnly`, et sur un en-tête anti-CSRF obligatoire pour toute requête modifiante. Côté Vercel, la page `index.html` est servie sans cache afin que chaque mise à jour soit visible immédiatement, tandis que les fichiers compilés du dossier `/assets` sont mis en cache un an (`immutable`), ce qui accélère les visites suivantes."),

    // ---- 1.2
    subSectionHeading('1.2. Incidents rencontrés et ajustements techniques'),
    p("La mise en production et l'usage réel par les équipes de l'IML ont fait apparaître des anomalies. Pour chacune, la démarche a consisté à identifier la cause, à corriger puis à vérifier. Cette réalité se lit dans l'historique du dépôt : sur les 94 livraisons, 49 sont des corrections (52 %) et 28 des nouvelles fonctionnalités (30 %), les 17 restantes portant sur la documentation, la refonte de code ou la configuration (figure IV.3). Ces corrections ont suivi chaque retour d'usage, sans mise en pause du service."),
    ...insertFig('commits.png', 'Figure IV.3', "Répartition par nature des 94 commits du dépôt (source : historique Git).", 520, 340),
    makeTable(
      ['Réf.', 'Domaine', 'Incident constaté', 'Cause identifiée', 'Ajustement réalisé'],
      [
        ['INC-01', 'Déploiement Render', "Le service ne démarrait pas après la mise en ligne.", "Chemin de la commande de démarrage incorrect.", "Correction de la commande `start` du backend (réalisé le 20 nov.)."],
        ['INC-02', 'Liaison front–API', "Les appels d'API du site en ligne échouaient.", "L'adresse du backend dans la règle de réécriture Vercel ne correspondait pas au service Render.", "Mise à jour de `vercel.json` vers l'adresse correcte (20 nov.)."],
        ['INC-03', 'E-mails', "Aucun e-mail de convocation n'était délivré depuis la production.", "Render bloque les ports SMTP sortants.", "Création d'un relais HTTPS sur Vercel (`api/send-email.js`), dépôt complet du dossier joint (21 nov.)."],
        ['INC-04', 'E-mails', "Requêtes qui expirent (délai de passerelle) et interface qui attend l'envoi.", "Envoi synchrone, sans délai maximal de connexion.", "Délais stricts de connexion, envoi non bloquant : l'interface répond immédiatement ; statut de simulation affiché honnêtement."],
        ['INC-05', 'E-mails', "Convocations non reçues par certains destinataires.", "Fautes de saisie d'adresse (par exemple « glail.com »).", "Correction automatique des domaines courants et avertissement avant envoi."],
        ['INC-06', 'Données', "Chiffres et personnes fictifs visibles dans les listes (démonstration).", "Données de démonstration codées en dur dans l'application.", "Suppression de toutes les données de repli ; états vides explicites ; outil de purge des données de test."],
        ['INC-07', 'Notifications', "Une même candidature produisait plusieurs alertes.", "Alertes générées à plusieurs endroits du flux.", "Dédoublonnage : une candidature produit une seule alerte (22 nov.)."],
        ['INC-08', 'Mise à jour du site', "Les utilisateurs voyaient une ancienne version après déploiement.", "Mise en cache de `index.html` par le navigateur.", "En-têtes anti-cache stricts sur `index.html` dans `vercel.json` (22 nov.)."],
        ['INC-09', 'Mobile iPhone', "Zoom automatique à la saisie ; listes de suggestions invisibles sur Safari.", "Police des champs inférieure à 16 px ; élément `datalist` mal géré sur iOS.", "Champs à 16 px sur mobile ; remplacement des `datalist` par des listes déroulantes natives."],
        ['INC-10', 'Accessibilité', "Avertissement de l'éditeur sur la balise viewport.", "Attribut `maximum-scale` qui empêche l'agrandissement de la page (critère WCAG 1.4.4).", "Balise viewport simplifiée, sans blocage du zoom (22 nov.)."],
        ['INC-11', 'Droits d\'accès', "Échec d'affectation d'un coach par la Direction (erreur 403).", "Permission d'écriture sur les dossiers non accordée au rôle Direction.", "Matrice RBAC enrichie ; validation de l'existence et de l'état actif du coach avant enregistrement."],
        ['INC-12', 'GED', "Ouverture lente des documents Word volumineux.", "Conversion en HTML recalculée à chaque consultation.", "Cache mémoire du résultat de conversion, côté serveur et côté navigateur."],
      ],
      [8, 12, 24, 26, 30]
    ),
    tableCaption("Tableau IV.3 : Registre des incidents rencontrés et des ajustements techniques."),
    p("Ce registre met en évidence deux enseignements. Premièrement, la majorité des incidents sont liés au passage du poste local à une infrastructure cloud gratuite : blocage de ports, adresses d'API, cache du navigateur. Deuxièmement, les retours des utilisateurs, notamment sur téléphone, ont orienté plusieurs correctifs d'ergonomie qu'un test en laboratoire n'aurait pas révélés. Ces ajustements ont rendu la plateforme à la fois plus fiable et plus adaptée au contexte d'usage de l'IML, où une part importante des candidats se connectent depuis un téléphone."),

    // =================== SECTION 2
    sectionHeading('Section 2 : Tests, recette technique et mesure de performance (KPIs)'),
    p("La validation de la plateforme repose sur une démarche en cinq niveaux, du plus technique au plus proche de l'usage réel. Les résultats présentés ci-après proviennent de mesures réalisées sur le code et sur le site déployé ; lorsqu'un chiffre est une estimation, cela est précisé."),

    // ---- 2.1
    subSectionHeading('2.1. Protocole de validation et recette opérationnelle'),
    ...insertFig('tests.png', 'Figure IV.4', "Démarche de validation de la plateforme en cinq niveaux.", 600, 300),
    makeTable(
      ['Niveau', 'Objectif', 'Moyen utilisé', 'Résultat obtenu'],
      [
        ['1. Intégrité statique', "Détecter les erreurs de typage avant exécution.", "Compilateur TypeScript strict (`tsc`) sur le frontend et le backend.", "0 erreur sur les deux projets (code retour 0)."],
        ['2. Tests automatisés de l\'API', "Vérifier les routes, la validation des données et les règles métier.", "Vitest et Supertest ; base de données simulée (mock Prisma).", "34 tests : 28 réussis, 6 obsolètes (voir ci-dessous)."],
        ['3. Sécurité et cloisonnement', "S'assurer qu'un rôle ne peut pas accéder aux données d'un autre.", "Tests d'authentification, de verrouillage de compte, d'en-tête CSRF et de périmètre par rôle.", "Contrôles 401, 403, 404 et 429 conformes pour les cas testés."],
        ['4. Recette opérationnelle (UAT)', "Valider les parcours métier de bout en bout.", "Scénarios déroulés sur le site en ligne par l'équipe.", "10 scénarios, tous conformes (tableau IV.6)."],
        ['5. Mesures de performance', "Quantifier la rapidité et la taille de l'application.", "Chronométrage de la compilation, mesure du bundle et de la latence de l'API.", "Voir section 2.2."],
      ],
      [18, 28, 30, 24]
    ),
    tableCaption("Tableau IV.4 : Protocole de validation et résultats par niveau."),

    subSubHeading('A. Tests automatisés de l\'API'),
    p("La suite de tests automatisés comprend 34 tests répartis dans quatre fichiers. Elle couvre l'authentification (connexion, mauvais mot de passe, compte verrouillé, session expirée, protection CSRF), la gestion des utilisateurs (création avec mot de passe haché, désactivation avec révocation des sessions, protection du dernier administrateur), le périmètre des bénéficiaires par rôle ainsi que l'export CSV sécurisé contre l'injection de formules. L'exécution complète dure environ 25 secondes."),
    makeTable(
      ['Fichier de tests', 'Domaine couvert', 'Tests', 'Réussis', 'Obsolètes'],
      [
        ['health.test.ts', "Disponibilité de l'API et route inconnue (404 JSON)", '2', '2', '0'],
        ['auth.test.ts', 'Authentification et autorisations', '10', '8', '2'],
        ['users.test.ts', 'Gestion des utilisateurs et mots de passe', '10', '9', '1'],
        ['beneficiaries.test.ts', 'Périmètre, droits, création, export', '12', '9', '3'],
        ['Total', '', '34', '28 (82 %)', '6 (18 %)'],
      ],
      [26, 40, 10, 12, 12]
    ),
    tableCaption("Tableau IV.5 : Résultats de l'exécution de la suite de tests automatisés (Vitest)."),
    ...insertFig('pie.png', 'Figure IV.5', "Résultat de l'exécution des 34 tests automatisés.", 440, 300),
    p("Il faut interpréter ces résultats avec rigueur. Les six tests en échec ne révèlent pas de faille : ils vérifient des règles de droits d'accès qui ont été volontairement assouplies depuis leur écriture, par exemple l'ouverture de certaines actions au rôle Direction et la consultation de la liste des utilisateurs par d'autres profils. Les tests, écrits lors des premières phases, n'ont pas été mis à jour après cette évolution du modèle RBAC. Leur actualisation constitue donc une tâche de maintenance à planifier ; elle figure dans les perspectives de ce chapitre."),

    subSubHeading('B. Recette opérationnelle de bout en bout'),
    p("La recette consiste à dérouler les scénarios métier réels de l'IML sur le site en ligne, avec les rôles concernés. Chaque scénario est rattaché à une exigence du cahier des charges."),
    makeTable(
      ['ID', 'Scénario testé', 'Résultat attendu', 'Verdict'],
      [
        ['REC-01', "Un candidat dépose sa candidature publique (4 étapes) avec pièces jointes depuis un ordinateur puis depuis un iPhone.", "Dossier enregistré, code de suivi unique délivré, saisie fluide sur mobile sans zoom intempestif.", 'Conforme'],
        ['REC-02', "Le candidat suit son dossier avec son code et ajoute un document complémentaire.", "Statut visible en temps réel ; le document est rattaché au dossier sans passer par l'e-mail.", 'Conforme'],
        ['REC-03', "L'agent instruit la candidature et l'admet en un clic.", "Création de la fiche bénéficiaire et de son parcours ; candidat informé.", 'Conforme'],
        ['REC-04', "La Direction affecte un chargé de suivi et un coach au dossier.", "Affectation enregistrée ; briefing transmis par e-mail ou WhatsApp.", 'Conforme'],
        ['REC-05', "Un coach se connecte et consulte uniquement ses dossiers.", "Aucun dossier hors périmètre visible ; accès refusé sinon.", 'Conforme'],
        ['REC-06', "Planification d'un rendez-vous en présentiel ou en visioconférence, puis envoi de la convocation.", "Convocation reçue par le destinataire ; rendez-vous visible dans l'agenda ; aucun envoi automatique non souhaité.", 'Conforme'],
        ['REC-07', "Rédaction d'un compte-rendu de séance par le coach.", "Compte-rendu consultable dans le dossier, avec la durée pointée.", 'Conforme'],
        ['REC-08', "Dépôt et consultation de documents dans la GED, dont un fichier Word.", "Prévisualisation sans téléchargement ; ouverture rapide à la seconde consultation.", 'Conforme'],
        ['REC-09', "Demande de réservation de salle par un externe puis décision de l'équipe.", "Référence délivrée, statut mis à jour, suppression possible depuis le tableau de bord.", 'Conforme'],
        ['REC-10', "Création d'un compte coach par l'administrateur et première connexion.", "Compte créé avec mot de passe temporaire ; accès à l'espace professionnel après authentification.", 'Conforme'],
      ],
      [8, 38, 42, 12]
    ),
    tableCaption("Tableau IV.6 : Cahier de recette opérationnelle de la plateforme IML Digit."),
    p("Les figures IV.6 et IV.7 présentent deux écrans de la plateforme déployée, pris sur le site en ligne : le guichet de candidature et la page de connexion à l'espace professionnel."),
    ...insertFig('shot_candidater.png', 'Figure IV.6', "Guichet de candidature en ligne (étape 1 sur 4 : profil de la structure).", 560, 360),
    ...insertFig('shot_connexion.png', 'Figure IV.7', "Page de connexion à l'espace professionnel et d'administration.", 560, 360),

    // ---- 2.2
    subSectionHeading('2.2. Analyse des résultats et tableaux de bord (KPIs)'),
    p("L'évaluation s'appuie sur trois familles d'indicateurs : les indicateurs techniques mesurés, les indicateurs métier estimés par comparaison avec la situation initiale, et enfin les tableaux de bord que la plateforme offre à ses utilisateurs."),
    subSubHeading('A. Indicateurs techniques mesurés'),
    makeTable(
      ['Indicateur', 'Valeur mesurée', 'Lecture'],
      [
        ['Erreurs de typage (frontend et backend)', '0', "Compilation stricte réussie sur les deux projets."],
        ['Durée de génération du bundle de production', '8,3 secondes (`vite build`)', "Livraison rapide ; déploiement automatique possible à chaque correctif."],
        ['Taille du fichier JavaScript principal', "2,78 Mo, soit 746 Ko compressés (gzip)", "Supérieure à la recommandation de 500 Ko : le chargement initial est long sur connexion lente (voir limites)."],
        ['Taille de la feuille de style', '201 Ko, soit 26 Ko compressés', 'Acceptable.'],
        ['Volume de code', "Environ 6 200 lignes (backend) et 38 900 lignes (frontend) de TypeScript", "Projet de taille significative, 13 modules de routes et 78 points d'accès."],
        ['Durée de la suite de tests', 'Environ 25 secondes', "Retour rapide pour les développeurs."],
        ['Latence de `/api/v1/health` en production (requêtes à chaud)', "De 1,1 à 4,1 secondes (médiane 3,1 s)", "Temps élevé, lié à l'hébergement gratuit (voir limites)."],
        ['Première requête après inactivité de l\'API', "Jusqu'à 60 secondes (démarrage à froid)", "Réveil du service Render gratuit après une période sans trafic."],
      ],
      [34, 30, 36]
    ),
    tableCaption("Tableau IV.7 : Indicateurs techniques mesurés sur le code et sur le site déployé (novembre 2026)."),
    ...insertFig('latency.png', 'Figure IV.8', "Temps de réponse de l'API en production pour cinq requêtes consécutives à chaud.", 520, 340),
    p("Ces mesures montrent une application saine du point de vue de la qualité du code et de la rapidité de livraison, mais des performances d'exécution en production encore perfectibles. Elles ne remettent pas en cause l'usage : un agent qui travaille de façon continue profite d'un service déjà « réveillé » et la latence reste de quelques secondes. Elles imposent en revanche de traiter la question de l'hébergement avant une montée en charge."),

    subSubHeading('B. Indicateurs métier : comparaison avant / après'),
    p("Avant IML Digit, le suivi reposait sur des registres, des tableurs et des échanges par e-mail ou par téléphone, comme l'a montré le diagnostic du chapitre II. Le tableau suivant compare cette situation avec celle obtenue grâce à la plateforme. Les valeurs « avant » sont des estimations recueillies auprès de l'équipe ; les valeurs « après » correspondent au comportement observé lors de la recette."),
    makeTable(
      ['Indicateur', 'Avant (estimation)', 'Après (observé)', 'Apport'],
      [
        ["Enregistrement d'une candidature", "Saisie manuelle sur registre ou tableur, délai de plusieurs heures à plusieurs jours", "Immédiat : le candidat dépose lui-même son dossier et reçoit un code de suivi", "Suppression de la ressaisie et du délai"],
        ["Retrouver un dossier et ses pièces", "Plusieurs minutes de recherche entre fichiers et e-mails", "Quelques secondes : recherche unifiée et GED intégrée", "Gain de temps quotidien pour les agents"],
        ["Affecter un coach et le briefer", "Appels et transmission manuelle de fichiers, parfois plusieurs jours", "Quelques secondes : modale d'affectation, e-mail et lien WhatsApp", "Prise en charge plus rapide"],
        ["Archivage des comptes-rendus de séance", "Partiel et dispersé selon les coachs", "Centralisés dans le dossier du bénéficiaire", "Mémoire institutionnelle complète"],
        ["Planification des salles", "Registre papier, risque de doublons", "Planning centralisé avec décision tracée", "Réduction des conflits d'horaires"],
        ["Suivi pour le candidat", "Aucune visibilité, relances par téléphone", "Page de suivi par code, statut en temps réel", "Transparence et moins de sollicitations"],
        ["Traçabilité des actions", "Inexistante", "Journal d'audit horodaté de chaque action sensible", "Contrôle et sécurité"],
        ["Accès depuis un téléphone", "Non prévu", "Site adapté aux mobiles, y compris iPhone, et accessible par QR code", "Accessibilité accrue des candidats"],
      ],
      [22, 28, 30, 20]
    ),
    tableCaption("Tableau IV.8 : Comparaison de la situation avant et après le déploiement d'IML Digit."),

    subSubHeading('C. Tableaux de bord mis à disposition de l\'IML'),
    p("La plateforme met à disposition des vues de pilotage adaptées à chaque profil. Le tableau de bord de la Direction regroupe les candidatures reçues et leur état, le nombre de dossiers suivis, la répartition par stade et par secteur ainsi que l'état des demandes de salle. L'espace des agents permet d'instruire les candidatures, d'affecter les référents, de contrôler les documents et de convoquer les porteurs de projets. L'espace des coachs se limite aux dossiers qui leur sont affectés, avec leurs rendez-vous et leurs comptes-rendus. Enfin, la page de suivi publique permet au candidat de connaître l'avancement de son dossier sans compte."),

    subSubHeading('D. Limites constatées et perspectives'),
    makeTable(
      ['Limite constatée', 'Conséquence', 'Action recommandée'],
      [
        ["Hébergement gratuit de l'API : démarrage à froid pouvant atteindre 60 secondes", "Première requête très lente après une période d'inactivité", "Passer à une offre payante ou mettre en place une requête périodique de maintien en éveil."],
        ["Bundle JavaScript principal de 2,78 Mo", "Chargement initial long sur connexion mobile lente", "Découper le code par page (chargement différé, `import()` dynamique)."],
        ["6 tests automatisés obsolètes après l'évolution des droits", "Couverture de test affaiblie sur la partie RBAC", "Mettre à jour les tests selon la matrice de permissions actuelle."],
        ["Tests de l'API sans base de données réelle", "Les requêtes Prisma ne sont pas validées bout en bout", "Ajouter des tests d'intégration sur une base PostgreSQL de test."],
        ["Absence de test de charge et de supervision continue", "Comportement sous forte affluence non connu", "Réaliser un test de charge et installer une supervision (disponibilité, erreurs)."],
        ["Schéma appliqué par `db push` avec perte de données acceptée au démarrage", "Risque lors d'une évolution destructive du schéma", "Adopter les migrations Prisma versionnées (`migrate deploy`) pour la production."],
      ],
      [34, 30, 36]
    ),
    tableCaption("Tableau IV.9 : Limites de la solution et actions recommandées."),

    p("Au terme de ce chapitre, la plateforme « IML Digit » est opérationnelle en production et répond aux principaux besoins identifiés au chapitre II : dépôt de candidature en ligne, instruction, affectation, suivi des séances, gestion documentaire, réservation de salles et traçabilité. La démarche de test a validé la qualité du code et les parcours métier, tout en révélant des axes d'amélioration clairement identifiés, principalement l'hébergement, le poids de l'application et la mise à jour des tests. Ces constats ouvrent la voie aux perspectives présentées en conclusion générale.")
  );

