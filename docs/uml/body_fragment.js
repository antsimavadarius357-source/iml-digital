  function insertFig(file, num, title, maxW = 600, maxH = 640) {
    const figPath = path.join(__dirname, 'docs', 'uml', file);
    const items = [];
    if (fs.existsSync(figPath)) {
      const buf = fs.readFileSync(figPath);
      const w0 = buf.readUInt32BE(16);
      const h0 = buf.readUInt32BE(20);
      const k = Math.min(maxW / w0, maxH / h0, 1);
      items.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 220, after: 80 },
          children: [new ImageRun({ type: 'png', data: buf, transformation: { width: Math.round(w0 * k), height: Math.round(h0 * k) } })],
        })
      );
    } else {
      throw new Error('Figure manquante : ' + figPath);
    }
    items.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 60, after: 240 },
        children: [
          new TextRun({ text: `${num} : `, bold: true, size: 21, font: 'Times New Roman', color: NAVY }),
          new TextRun({ text: title, italics: true, size: 21, font: 'Times New Roman', color: SLATE_MUTED }),
        ],
      })
    );
    return items;
  }

  children.push(
    sectionHeading("Section 2 : Architecture, modélisation et banc d'essai"),
    p("Une fois les choix technologiques arrêtés, la phase de conception consiste à modéliser le système d'information de la plateforme « IML Digit ». Cette modélisation suit une démarche UML/Merise : le modèle conceptuel de données (MCD) et le modèle logique de données (MLD) décrivent l'information, tandis que les diagrammes de cas d'utilisation, de classes, d'activité et de séquence décrivent les fonctionnalités et le comportement du système. Un banc d'essai a ensuite été constitué pour valider la solution."),

    subSectionHeading('2.1. Modélisation technique et organisationnelle (MCD, MLD, diagrammes UML)'),

    // ---- A. Cas d'utilisation
    subSubHeading("A. Diagramme de cas d'utilisation"),
    p("Le diagramme de cas d'utilisation identifie les acteurs qui interagissent avec la plateforme et les services qu'elle leur rend. Six acteurs ont été retenus, en cohérence avec les rôles du contrôle d'accès (RBAC) :"),
    bullet('Visiteur / Candidat', "Consulte le site institutionnel, soumet sa candidature en ligne, suit son dossier avec son code unique et peut demander la réservation de la salle de l'IML."),
    bullet('Agent IML', "Instruit et évalue les candidatures, gère les fiches des bénéficiaires et de leurs projets, planifie les rendez-vous et classe les documents dans la GED."),
    bullet('Direction', "Accepte ou refuse les candidatures, affecte le chargé de suivi et le coach, délivre les certificats et consulte le tableau de bord des indicateurs."),
    bullet('Coach / Mentor', "Consulte les dossiers qui lui sont affectés, anime les séances, rédige les comptes-rendus et fait avancer les jalons du parcours."),
    bullet('Bénéficiaire', "Suit l'avancement de son parcours et dépose ses documents depuis son espace."),
    bullet('Administrateur', "Gère les utilisateurs, les rôles et les permissions, et consulte le journal d'audit."),
    ...insertFig('usecase.png', 'Figure III.1', "Diagramme de cas d'utilisation de la plateforme IML Digit."),

    // ---- B. MCD
    subSubHeading('B. Modèle conceptuel de données (MCD)'),
    p("Le MCD représente, indépendamment de toute technologie, les entités du domaine, leurs propriétés et les associations qui les relient. Les cardinalités se lisent « minimum, maximum » : par exemple, un utilisateur possède un seul rôle (1,1) alors qu'un rôle peut être attribué à plusieurs utilisateurs (0,n)."),
    makeTable(
      ['Association', 'Entités reliées et cardinalités', 'Règle de gestion'],
      [
        ['Posséder', 'ROLE (0,n) — UTILISATEUR (1,1)', "Chaque utilisateur interne a exactement un rôle ; un rôle regroupe plusieurs utilisateurs."],
        ['Être référent', 'UTILISATEUR (0,n) — BÉNÉFICIAIRE (0,1)', "Un bénéficiaire a au plus un agent référent ; un agent suit plusieurs bénéficiaires."],
        ['Être affecté', 'UTILISATEUR (0,n) — BÉNÉFICIAIRE (0,n)', "Un coach peut être affecté à plusieurs dossiers et un dossier peut avoir plusieurs intervenants."],
        ['Porter', 'BÉNÉFICIAIRE (1,1) — PROJET (0,n)', "Un projet appartient à un seul bénéficiaire ; un bénéficiaire peut porter plusieurs projets."],
        ['Se convertir en', 'CANDIDATURE (0,1) — BÉNÉFICIAIRE (0,1)', "Une candidature acceptée donne naissance à une unique fiche bénéficiaire."],
        ['Planifier / Concerner', 'UTILISATEUR, BÉNÉFICIAIRE — RENDEZ-VOUS (1,1)', "Un rendez-vous relie un intervenant et un bénéficiaire à une date précise."],
        ['Donner lieu à', 'RENDEZ-VOUS (0,1) — SÉANCE (1,1)', "Un rendez-vous réalisé produit au plus une séance pointée avec son compte-rendu."],
        ['Suivre un / Instancier / Comporter', 'BÉNÉFICIAIRE — PARCOURS — MODÈLE — ÉTAPE', "Chaque bénéficiaire a un parcours créé depuis un modèle et composé d'étapes ordonnées (4 jalons)."],
      ],
      [20, 38, 42]
    ),
    tableCaption("Tableau 7 : Principales associations du MCD et règles de gestion associées."),
    ...insertFig('mcd.png', 'Figure III.2', "Modèle conceptuel de données (MCD) de la plateforme IML Digit.", 600, 700),

    // ---- C. MLD
    subSubHeading('C. Modèle logique de données (MLD)'),
    p("Le MLD est obtenu en appliquant les règles de passage du MCD au modèle relationnel : chaque entité devient une table, une association de cardinalités (0,n)-(1,1) se traduit par une clé étrangère placée du côté « 1,1 », et une association (0,n)-(0,n) devient une table d'association (ici « Assignment » et « RolePermission »). Il a été implémenté avec Prisma ORM sur PostgreSQL. Notation : la clé primaire est notée (PK), la clé étrangère (FK), la contrainte d'unicité (UK)."),
    makeTable(
      ['Relation (table)', 'Attributs'],
      [
        ['Role', 'id (PK), code (UK), label'],
        ['User', 'id (PK), email (UK), passwordHash, firstName, lastName, phone, isActive, lockedUntil, lastLoginAt, roleId (FK → Role)'],
        ['Session', 'id (PK), tokenHash (UK), userId (FK → User), expiresAt, revokedAt'],
        ['Program', 'id (PK), name (UK), description, startDate, endDate, isActive'],
        ['Sector', 'id (PK), name (UK)'],
        ['Beneficiary', 'id (PK), fileSeq (UK), type, firstName, lastName, email (UK), status, priority, assignedAgentId (FK → User), programId (FK → Program)'],
        ['Project', 'id (PK), name, description, stage, legalStatus, companySize, beneficiaryId (FK → Beneficiary), sectorId (FK → Sector)'],
        ['Assignment', 'id (PK), (beneficiaryId, userId) (UK), beneficiaryId (FK → Beneficiary), userId (FK → User)'],
        ['Application', 'id (PK), seqNumber (UK), status, applicantData, projectData, evaluationNotes, assignedAgentId (FK → User), beneficiaryId (FK → Beneficiary, UK)'],
        ['Appointment', 'id (PK), datetime, duration, location, status, beneficiaryId (FK → Beneficiary), userId (FK → User)'],
        ['ServiceSession', 'id (PK), durationHours, summary, nextActions, appointmentId (FK → Appointment, UK)'],
        ['PathwayTemplate', 'id (PK), name (UK), description, isActive'],
        ['PathwayTemplateStep', 'id (PK), title, orderIndex, dayOffset, isRequired, templateId (FK → PathwayTemplate)'],
        ['Pathway', 'id (PK), status, progress, beneficiaryId (FK → Beneficiary, UK), templateId (FK → PathwayTemplate)'],
        ['PathwayStep', 'id (PK), title, orderIndex, status, dueDate, completedAt, pathwayId (FK → Pathway)'],
        ['Document', 'id (PK), title, category, filePath, mimeType, sizeBytes, ownerId, ownerType, accessLevel, status, uploadedById (FK → User)'],
        ['FollowUpNote', 'id (PK), sessionDate, topic, content, nextSteps, priority, beneficiaryId (FK → Beneficiary), authorId (FK → User)'],
        ['AuditLog', 'id (PK), action, entityType, entityId, ipAddress, createdAt, userId (FK → User)'],
      ],
      [25, 75]
    ),
    tableCaption("Tableau 8 : Schéma relationnel (MLD) des principales tables de la base de données."),
    ...insertFig('mld.png', 'Figure III.3', "Modèle logique de données (MLD) : tables, clés primaires et clés étrangères.", 600, 700),

    // ---- D. Classes
    subSubHeading('D. Diagramme de classes'),
    p("Le diagramme de classes décrit la structure statique du code métier : les classes, leurs attributs, leurs principales opérations et leurs relations. Les compositions (losange plein) traduisent une dépendance de vie : un parcours ne peut exister sans son bénéficiaire, et une étape sans son parcours. Les classes « Application » et « Beneficiary » portent le cœur du processus d'admission, tandis que « Appointment » et « ServiceSession » portent le suivi des séances de coaching."),
    ...insertFig('classes.png', 'Figure III.4', "Diagramme de classes du domaine métier de la plateforme.", 600, 700),

    // ---- E. Activité
    subSubHeading("E. Diagramme d'activité"),
    p("Le diagramme d'activité décrit le déroulement du processus principal, de la candidature à la notification de la décision, avec les responsabilités réparties en trois couloirs : le candidat, le système et l'équipe de l'IML (agent et direction). Il met en évidence la validation automatique des données, la boucle de correction en cas d'erreur et le point de décision qui déclenche, en cas d'acceptation, la création automatique du dossier bénéficiaire et de son parcours en quatre jalons."),
    ...insertFig('activity.png', 'Figure III.5', "Diagramme d'activité du processus de candidature et d'admission.", 600, 700),

    // ---- F. Séquence
    subSubHeading('F. Diagrammes de séquence'),
    p("Deux scénarios représentatifs sont modélisés. Le premier détaille les échanges entre le candidat, le frontend, l'API, la validation Zod, la base de données et le service de notification lors de la soumission puis de l'acceptation d'une candidature. L'acceptation s'exécute dans une transaction unique, qui garantit que la candidature, le bénéficiaire et le parcours sont créés ensemble ou pas du tout."),
    ...insertFig('sequence1.png', 'Figure III.6', "Diagramme de séquence : soumission et acceptation d'une candidature.", 600, 700),
    p("Le second scénario illustre la planification d'un rendez-vous de coaching puis la rédaction du compte-rendu. Il montre le rôle du middleware RBAC, qui vérifie la session et les droits à chaque requête, et du contrôle de l'affectation du coach au dossier avant toute saisie."),
    ...insertFig('sequence2.png', 'Figure III.7', "Diagramme de séquence : planification d'un rendez-vous et compte-rendu de séance.", 600, 700),

    // ---- 2.2
    subSectionHeading('2.2. Environnement de test et de simulation'),
    p("Avant tout déploiement en utilisation réelle, nous avons mis en place un environnement de test reproduisant les conditions d'exploitation de l'Incubateur Multisectoriel de Libreville. Cet environnement a permis d'éprouver la robustesse de la solution sans altérer les opérations courantes."),
    bullet('1. Configuration matérielle et logicielle du banc d’essai', "Le banc d'essai a été déployé sur une station de travail sous Windows 11 (processeur multi-cœurs, 16 Go de RAM, SSD NVMe), équipée de Node.js v20, d'une instance PostgreSQL dédiée (port 5433) et d'un script PowerShell (`start-dev.ps1`) qui lance simultanément la base de données, le serveur API (port 4000) et le serveur frontend Vite (port 5173)."),
    bullet('2. Peuplement par jeu d’essai (database seeding)', "Le script `prisma/seed.ts` initialise l'environnement avec les rôles RBAC officiels, les secteurs d'activité prioritaires au Gabon, les modèles de parcours d'incubation et des comptes de test représentatifs de chaque profil (direction, chargés de projets, assistante administrative, coachs et porteurs de projets)."),
    bullet('3. Simulation des communications', "Lorsque les identifiants SMTP de production ne sont pas configurés, le service `email.service.ts` bascule automatiquement en mode `[SIMULATION EMAIL]` : destinataires, horaires et liens de visioconférence sont journalisés dans la console du serveur au lieu d'être envoyés, ce qui permet de tester les convocations et les notifications sans spammer de vraies boîtes mail."),
    bullet('4. Tests automatisés et recette fonctionnelle', "Les règles métier et la sécurité (authentification, permissions, validation des données) sont couvertes par des tests automatisés exécutés avec Vitest (`npm test`), complétés par une recette manuelle des parcours principaux : candidature, admission, affectation, rendez-vous, compte-rendu et délivrance de certificat."),
    bullet('5. Passage vers la production', "Une fois la recette validée en local, la même base de code est publiée : frontend sur Vercel, API Node/Express sur Render, avec redirection des appels `/api/v1` vers l'API et variables d'environnement distinctes de celles du banc d'essai."),
    p("Cette section a permis de modéliser le système sous ses angles statique, dynamique et fonctionnel, puis de valider l'architecture sur un banc d'essai complet avant sa mise en production.")
  );

