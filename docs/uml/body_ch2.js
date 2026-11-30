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
    ...chapterHeading('CHAPITRE II', "DIAGNOSTIC DE L'EXISTANT ET CAHIER DES CHARGES", false),
    p(
      "La réussite d'un projet de transformation numérique au sein d'une structure d'appui à l'entrepreneuriat repose avant tout sur une compréhension fine de son écosystème organisationnel, de ses processus métiers et de son infrastructure technologique initiale. Avant de concevoir et de déployer la plateforme « IML Digit », il s'est avéré indispensable de réaliser un diagnostic exhaustif de l'existant au sein de l'Incubateur Multisectoriel de Libreville (IML). Ce deuxième chapitre expose, dans une première section, l'audit fonctionnel et technique du système en place ainsi que la démarche méthodologique d'investigation adoptée sur le terrain. Dans une seconde section, il présente l'analyse critique des dysfonctionnements relevés à travers une matrice SWOT et un arbre des problèmes, avant de formaliser le cahier des charges fonctionnel et technique qui gouverne la réalisation de la nouvelle solution."
    ),

    // =========================================================================
    // SECTION 1 : AUDIT ET ANALYSE DE L'EXISTANT
    // =========================================================================
    sectionHeading("Section 1 : Audit et analyse de l'existant"),
    p(
      "L'audit de l'existant vise à dresser un état des lieux objectif et rigoureux des pratiques opérationnelles, des flux d'information et du patrimoine technologique de l'Incubateur Multisectoriel de Libreville (IML). Cette étape fondamentale permet de comprendre comment les porteurs de projets sont accueillis, instruits, sélectionnés et accompagnés au quotidien par l'équipe d'encadrement."
    ),

    // 1.1
    subSectionHeading('1.1. Cartographie fonctionnelle et technique (RSN / MTIC)'),
    p(
      "L'analyse de l'architecture existante de l'IML s'articule autour de deux dimensions complémentaires : d'une part, la cartographie fonctionnelle qui retrace la chaîne de valeur métier de l'incubation et, d'autre part, la cartographie technique qui recense l'infrastructure Réseaux et Systèmes Numériques (RSN) ainsi que les Moyens et Technologies de l'Information et de la Communication (MTIC) mobilisés par les équipes."
    ),
    subSubHeading('A. Cartographie fonctionnelle des processus métiers de l’IML'),
    p(
      "Sur le plan fonctionnel, le parcours traditionnel d'un entrepreneur au sein de l'incubateur s'articule autour de cinq (5) macro-processus séquentiels, fortement tributaires de démarches physiques et de formulaires papier :"
    ),
    bullet(
      '1. Réception et enregistrement des candidatures',
      "Lors des appels à candidatures ou au fil de l'eau, les porteurs de projets déposent un dossier physique au secrétariat de l'incubateur (formulaire imprimé, plan d'affaires sommaire, photocopie de pièce d'identité) ou transmettent des pièces par courrier électronique. L'assistante administrative enregistre manuellement l'arrivée sur un cahier de registre papier puis dans un classeur Excel local."
    ),
    bullet(
      '2. Instruction et examen d’éligibilité',
      "Les chargés de projets (Agents IML) vérifient la complétude des dossiers administratifs et techniques. Les échanges avec les candidats pour demander des pièces manquantes s'effectuent par appels GSM ou messages WhatsApp informels. Les dossiers présélectionnés sont imprimés pour être présentés en comité d'admission."
    ),
    bullet(
      '3. Décision d’admission et affectation des intervenants',
      "Le comité d'évaluation statue sur l'acceptation ou le rejet du projet. En cas d'avis favorable, la Direction Générale et le chargé de projet désignent un coach ou mentor référent adapté au secteur d'activité (Agroalimentaire, Numérique, Éco-construction, Santé, Services). L'affectation est communiquée au mentor par téléphone ou e-mail sans canal de transmission standardisé."
    ),
    bullet(
      '4. Suivi opérationnel, mentorat et émargement',
      "L'accompagnement s'organise théoriquement selon le cycle officiel en quatre (4) jalons : (1) Diagnostic & Cadrage, (2) Modèle Économique, (3) Gestion & Comptabilité, et (4) Accès au Marché. Les séances de coaching donnent lieu à des feuilles d'émargement papier signées en présentiel et à des comptes-rendus rédigés sous Microsoft Word par les experts, stockés sur leurs ordinateurs personnels et transmis épisodiquement à l'incubateur."
    ),
    bullet(
      '5. Gestion des espaces et bilan de cohorte',
      "Parallèlement, l'incubateur gère la mise à disposition de ses salles de réunion, de conférence et de formation (coworking, masterclasses). Cette gestion s'appuie sur un cahier de réservation physique à l'accueil. En fin de cohorte, la Direction consolide manuellement les indicateurs sur tableur pour éditer des attestations papier remises aux lauréats."
    ),
    ...insertFig('c2_process.png', 'Figure II.1', "Cartographie fonctionnelle du processus manuel existant et points de rupture identifiés."),

    subSubHeading('B. Cartographie technique : Infrastructure RSN et écosystème MTIC'),
    p(
      "Sur le plan technologique, l'audit du parc informatique, de la connectivité réseau (RSN) et des outils digitaux (MTIC) en usage à l'IML avant notre intervention a révélé une infrastructure locale opérationnelle mais totalement dépourvue d'outils applicatifs interconnectés :"
    ),
    bullet(
      'Infrastructure Réseau local (LAN / WLAN)',
      "L'IML dispose d'un accès Internet par fibre optique haut débit distribué par un routeur passerelle (192.168.1.1). Le réseau local repose sur un sous-réseau privé unique (192.168.1.0/24) en DHCP dynamique, relayé par deux points d'accès Wi-Fi (un SSID pour le personnel administratif et un SSID invité pour les incubés et visiteurs). Il n'existe aucun cloisonnement logique par VLAN ni de serveur d'application local dédié."
    ),
    bullet(
      'Parc matériel et postes clients',
      "L'équipe permanente (Direction Générale, Chargés de projets, Assistante administrative, Comptabilité) travaille sur des ordinateurs portables individuels équipés de Windows 10 et Windows 11 Professionnel, connectés au réseau Wi-Fi avec deux imprimantes multifonctions partagées."
    ),
    bullet(
      'Patrimoine logiciel et outils bureautiques (MTIC)',
      "En l'absence de base de données relationnelle et d'application métier centralisée, l'information est gérée au moyen d'outils bureautiques bureautiques isolés : classeurs Microsoft Excel (.xlsx) pour les listes de candidats et cohortes, documents Microsoft Word (.docx) pour les comptes-rendus d'entretiens et fiches d'évaluation, et dossiers locaux partagés par clés USB."
    ),
    bullet(
      'Canaux de communication et présence en ligne',
      "Les interactions avec les candidats et les coachs transitent principalement par les comptes WhatsApp personnels des agents, des appels téléphoniques directs et une boîte de messagerie Gmail générique. La vitrine numérique se limitait à une page sur les réseaux sociaux, sans portail transactionnel permettant de postuler ou de suivre un dossier à distance."
    ),
    makeTable(
      ['Domaine audité', 'Éléments en place à l’IML', 'Usage opérationnel', 'Limites et vulnérabilités constatées'],
      [
        ['Réseau & Connectivité (RSN)', 'Routeur Fibre + 2 bornes Wi-Fi (LAN 192.168.1.0/24)', 'Accès Internet partagé pour le personnel et les usagers', 'Absence de serveur local, aucun découpage VLAN entre staff et visiteurs'],
        ['Persistance des données', 'Fichiers Excel (.xlsx) dispersés sur postes individuels', 'Suivi des cohortes, annuaires, fiches de présence', 'Aucune base de données relationnelle ; redondances, risque élevé de perte et conflits de versions'],
        ['Gestion Documentaire (GED)', 'Dossiers Windows locaux, clés USB et pièces jointes e-mails', 'Archivage des statuts, CNI, fiches projets et bilans', 'Absence de centralisation et d’indexation ; recherche lente et risque d’égarement'],
        ['Communication & Convocations', 'WhatsApp personnel des agents, appels GSM, boîte Gmail', 'Rappels de rendez-vous, convocations aux comités', 'Historique disséminé sur les téléphones des agents ; défaut de mémoire institutionnelle'],
        ['Logistique & Réservation', 'Cahier de registre papier et tableau blanc mural', 'Réservation des salles de formation et réunion', 'Conflits de créneaux fréquents ; manque de visibilité à distance pour les coachs externes'],
      ],
      [22, 26, 26, 26]
    ),
    tableCaption("Tableau II.1 : Synthèse de la cartographie fonctionnelle et technique (RSN / MTIC) de l'existant à l'IML."),
    ...insertFig('c2_rsn.png', 'Figure II.2', "Topologie de l'infrastructure Réseau (RSN 192.168.1.0/24) et écosystème MTIC non intégré."),

    // 1.2
    subSectionHeading("1.2. Méthode d'investigation et collecte de données"),
    p(
      "Afin d'asseoir notre diagnostic sur des éléments factuels et représentatifs de la réalité du terrain, nous avons mis en œuvre une méthodologie d'investigation triangulée combinant trois techniques complémentaires de recueil de données :"
    ),
    bullet(
      '1. Entretiens semi-directifs individuels et collectifs',
      "Un guide d'entretien qualitatif a été administré auprès des acteurs clés de l'écosystème de l'incubateur : la Direction Générale (orientations stratégiques, indicateurs bailleurs), les Chargés de projets (instruction opérationnelle, suivi des cohortes), l'Assistante Administrative (accueil physique, gestion des salles, réclamations), ainsi que quatre (4) coachs et mentors externes et dix (10) entrepreneurs incubés."
    ),
    bullet(
      '2. Observation participante et chronométrage des tâches',
      "En immersion directe dans les locaux de l'IML, nous avons suivi le déroulement complet du traitement d'un dossier de candidature, de la planification d'une séance de mentorat et de l'organisation d'une réservation de salle. Cette observation a permis de mesurer les temps réels d'exécution et de détecter les frictions non formalisées par les utilisateurs."
    ),
    bullet(
      '3. Analyse documentaire et inventaire des supports métiers',
      "L'ensemble des documents en circulation à l'IML a été recensé et analysé : formulaires d'adhésion papier, grilles de sélection des comités, modèles de fiches de reporting des coachs, feuilles d'émargement et maquettes d'attestations de fin de parcours. Cet inventaire a directement servi de base à la conception du modèle de données de la future plateforme."
    ),
    makeTable(
      ['Partie prenante consultée', 'Échantillon', 'Méthode d’investigation', 'Besoins et irritants majeurs exprimés'],
      [
        ['Direction Générale', '2 responsables', 'Entretiens stratégiques et revue des rapports', 'Obtenir des indicateurs fiables en temps réel (KPIs), superviser les affectations et éliminer les attestations falsifiables.'],
        ['Chargés de projets (Agents IML)', '3 agents', 'Entretiens approfondis et ateliers de travail', 'Centraliser les dossiers, automatiser les convocations, instruire les candidatures sans ressaisir les données sur Excel.'],
        ['Assistante Administrative', '1 responsable', 'Observation directe au poste d’accueil', 'En finir avec les dossiers papier incomplets, gérer le planning des salles en ligne et simplifier les feuilles d’émargement.'],
        ['Coachs & Mentors référents', '4 experts', 'Questionnaires et entretiens ciblés', 'Accéder rapidement aux dossiers des incubés assignés, planifier les séances (présentiel/visio) et consigner les comptes-rendus en ligne.'],
        ['Porteurs de projets (Incubés)', '10 entrepreneurs', 'Questionnaires d’évaluation et échanges directs', 'Déposer sa candidature en ligne, suivre l’état d’avancement en temps réel par un code et recevoir des convocations claires.'],
      ],
      [22, 14, 26, 38]
    ),
    tableCaption("Tableau II.2 : Synthèse de la campagne d'investigation et recueil des besoins auprès des parties prenantes."),

    // =========================================================================
    // SECTION 2 : CRITIQUE DE L'EXISTANT ET FORMALISATION DU BESOIN
    // =========================================================================
    sectionHeading("Section 2 : Critique de l'existant et formalisation du besoin"),
    p(
      "La confrontation entre les exigences de professionnalisation de l'IML et la réalité des pratiques manuelles a permis d'établir un diagnostic critique sans équivoque, justifiant la conception d'un outil numérique sur mesure."
    ),

    // 2.1
    subSectionHeading('2.1. Analyse critique et diagnostic dysfonctionnel (Audit IT / SWOT)'),
    p(
      "L'audit met en lumière cinq (5) dysfonctionnements majeurs entravant l'efficacité opérationnelle et le développement de l'incubateur :"
    ),
    bullet(
      '1. Éparpillement des données et ruptures d’information',
      "Les informations relatives à un même bénéficiaire sont morcelées entre des registres papier, des fichiers Excel individuels, des e-mails et des fils de discussion WhatsApp. Retrouver l'historique complet d'un dossier nécessite en moyenne 15 à 20 minutes de recherche."
    ),
    bullet(
      '2. Opacité du processus pour le porteur de projet',
      "Après avoir déposé son dossier, le candidat n'a aucune visibilité sur l'instruction de sa demande, ce qui provoque des déplacements récurrents et des sollicitations téléphoniques répétées auprès du secrétariat."
    ),
    bullet(
      '3. Déficit de traçabilité des séances de coaching',
      "Les séances de travail et les recommandations formulées par les coachs ne sont pas centralisées dans une base unique. Plusieurs comptes-rendus restent sur les ordinateurs des mentors externes, privant l'IML d'une mémoire capitalisée de ses accompagnements."
    ),
    bullet(
      '4. Conflits réguliers d’occupation des salles',
      "La gestion sur cahier papier engendre des doublons de réservation pour la salle de réunion et la salle multimédia, pénalisant l'organisation des ateliers et des événements partenaires."
    ),
    bullet(
      '5. Vulnérabilités de sécurité et absence d’auditabilité',
      "Aucun mécanisme de contrôle d'accès basé sur les rôles (RBAC) n'est appliqué aux fichiers partagés. Aucune journalisation des modifications (Audit Log) n'existe, et les attestations papier ne comportent aucun système cryptographique ou QR Code permettant de vérifier leur authenticité auprès des banques partenaires."
    ),
    ...insertFig('c2_problems.png', 'Figure II.3', "Arbre des problèmes de l'existant et traduction en objectifs pour la plateforme IML Digit."),
    p(
      "Pour synthétiser ce diagnostic stratégique et technique, la matrice SWOT ci-dessous confronte les facteurs internes et externes propres à l'IML :"
    ),
    ...insertFig('c2_swot.png', 'Figure II.4', "Matrice SWOT analytique du système d'information et d'accompagnement de l'IML."),
    makeTable(
      ['FORCES (Atouts internes)', 'FAIBLESSES (Limites internes)'],
      [
        [
          "• Incubateur multisectoriel public de référence à Libreville.\n• Équipe d'encadrement dynamique et réseau d'experts pluridisciplinaires.\n• Méthodologie d'accompagnement structurée autour de 4 jalons métiers clairs.\n• Locaux bien équipés avec connectivité Internet par fibre optique.",
          "• Gestion manuelle dispersée sur classeurs Excel et supports papier.\n• Absence de guichet web de candidature et de portail de suivi en temps réel.\n• Pas de GED centralisée permettant la prévisualisation rapide des pièces.\n• Absence de contrôle d'accès granulaire (RBAC) et de journal d'audit des actions.\n• Lenteur de consolidation des statistiques d'activité pour les bilans bailleurs.",
        ],
      ],
      [50, 50]
    ),
    new Paragraph({ spacing: { before: 80, after: 80 } }),
    makeTable(
      ['OPPORTUNITÉS (Facteurs externes favorables)', 'MENACES (Risques externes)'],
      [
        [
          "• Volonté gouvernementale forte de digitalisation des services publics au Gabon.\n• Utilisation massive du smartphone et de WhatsApp chez les entrepreneurs locaux.\n• Disponibilité de technologies web open source modernes (React, Node.js, PostgreSQL) sans coût de licence récurrent.\n• Exigence croissante des bailleurs de fonds (BAD, PNUD, AFD) pour des indicateurs d'impact traçables et certifiés.",
          "• Risque de perte définitive de données critiques en cas de panne sur un poste individuel.\n• Saturation de l'équipe administrative face à la hausse continue des candidatures.\n• Risque de falsification des attestations papier de fin de parcours.\n• Perte d'attractivité face aux structures privées proposant des parcours digitalisés.",
        ],
      ],
      [50, 50]
    ),
    tableCaption("Tableau II.3 : Matrice diagnostique SWOT approfondie de l'écosystème IML."),

    // 2.2
    subSectionHeading('2.2. Cahier des charges et spécifications'),
    p(
      "En réponse directe aux dysfonctionnements établis, le cahier des charges formalise les objectifs du projet, la matrice des droits d'accès ainsi que l'ensemble des spécifications fonctionnelles et non-fonctionnelles de la plateforme « IML Digit »."
    ),
    subSubHeading('A. Objectifs généraux et opérationnels du système'),
    bullet('Objectif 1 — Zéro papier pour les candidatures', "Dématérialiser l'ensemble du processus de candidature avec un formulaire multi-étapes en ligne et l'attribution automatique d'un code unique de dossier (format IML-AAAA-XXXX)."),
    bullet('Objectif 2 — Transparence et suivi en temps réel', "Permettre au candidat de suivre l'avancement de son dossier en ligne sans création de compte complexe, et offrir à l'incubé une visibilité claire sur ses 4 jalons d'incubation."),
    bullet('Objectif 3 — Fluidité de l’accompagnement et du mentorat', "Permettre à la Direction et aux agents d'affecter un chargé de suivi et un coach référent en quelques clics, avec notification multicanale (e-mail et WhatsApp), planification des séances (présentiel ou visio intégrée) et centralisation des comptes-rendus."),
    bullet('Objectif 4 — Coffre-fort documentaire (GED) et pilotage stratégique', "Centraliser les pièces justificatives dans une GED sécurisée dotée d'une prévisualisation rapide, et fournir à la Direction un cockpit de pilotage en temps réel avec délivrance de certificats vérifiables par QR Code."),

    subSubHeading('B. Spécifications fonctionnelles par module métier'),
    p(
      "Le périmètre fonctionnel de la plateforme couvre l'ensemble de la chaîne de valeur de l'incubation, découpée en huit (8) modules interconnectés :"
    ),
    makeTable(
      ['Module', 'Intitulé fonctionnel', 'Description des fonctionnalités attendues', 'Profils utilisateurs'],
      [
        ['MOD-01', 'Portail Public & Candidature en ligne', 'Vitrine institutionnelle, formulaire de candidature en 4 étapes avec dépôt de pièces jointes (CV, business plan), génération du matricule IML-AAAA-XXXX et interface de suivi public.', 'Public, Candidats'],
        ['MOD-02', 'Instruction & Admission des dossiers', 'Tableau de bord de tri des candidatures, examen des pièces dans la visionneuse, notation d’éligibilité, admission en 1 clic et conversion automatique en fiche Bénéficiaire.', 'Agents IML, Direction'],
        ['MOD-03', 'Affectation & Coordination des intervenants', 'Attribution d’un Chargé de dossier (Agent) et d’un Coach référent par dossier, génération automatique du briefing par e-mail et lien direct WhatsApp.', 'Direction Générale, Agents IML'],
        ['MOD-04', 'Parcours en 4 Jalons & Progression', 'Feuille de route officielle structurée en 4 étapes (Diagnostic, Business Model, Gestion, Marché), validation séquentielle des livrables et jauge de progression de 0 à 100 %.', 'Agents IML, Coachs, Bénéficiaires'],
        ['MOD-05', 'Agenda, Visioconférence & Convocations', 'Planification des séances individuelles ou collectives, salon de visioconférence Jitsi Meet généré en 1 clic, convocations par e-mail/WhatsApp et pointage des présences.', 'Agents IML, Coachs, Bénéficiaires'],
        ['MOD-06', 'Espace Coach & Comptes-rendus de séance', 'Vue étanche réservée à chaque coach restreinte à ses dossiers assignés, saisie des comptes-rendus d’accompagnement, durée pointée et recommandations horodatées.', 'Coachs / Mentors, Agents IML'],
        ['MOD-07', 'Gestion Électronique des Documents (GED)', 'Classement centralisé des pièces justificatives et livrables par dossier, contrôle de conformité et prévisualisation instantanée des documents Word (.docx) et PDF.', 'Agents IML, Direction, Coachs'],
        ['MOD-08', 'Réservation de Salles & Annuaire', 'Demandes de réservation en ligne pour les espaces de formation/réunion, arbitrage par l’administration et annuaire des acteurs de l’écosystème.', 'Public, Agents IML, Direction'],
      ],
      [10, 24, 46, 20]
    ),
    tableCaption("Tableau II.4 : Matrice des exigences fonctionnelles des huit modules de la plateforme IML Digit."),

    subSubHeading('C. Spécifications techniques et non-fonctionnelles'),
    p(
      "Les exigences non-fonctionnelles garantissent la robustesse, la sécurité et la pérennité de la solution dans son environnement d'exploitation :"
    ),
    makeTable(
      ['Exigence non-fonctionnelle', 'Spécification technique retenue', 'Moyen de vérification / Critère de succès'],
      [
        ['Sécurité & Authentification', 'Cookies de session chiffrés HttpOnly (SameSite=Lax), mots de passe hachés avec Argon2id, protection anti-CSRF par en-tête dédié (X-Requested-With: iml-digital).', 'Tests unitaires d’intrusion et validation OWASP ; aucun jeton exposé dans le localStorage.'],
        ['Contrôle d’accès granulaire (RBAC)', 'Filtrage strict au niveau middleware API (requireAuth, requirePermission) et cloisonnement par dossier (un coach ne voit que ses assignations).', 'Vérification automatisée par tests Vitest (codes HTTP 401 et 403 systématiques en cas d’accès non autorisé).'],
        ['Performance & Réactivité', 'Temps de réponse API inférieur à 100 ms en local, mise en cache mémoire des conversions de fichiers (.docx) et rafraîchissement réactif de l’interface avec TanStack Query.', 'Chronométrage des requêtes HTTP et mesure de la taille du bundle compilé.'],
        ['Validation des données', 'Validation stricte de toutes les données entrantes par schémas Zod côté API et formulaires typés côté frontend avec React Hook Form.', 'Rejet immédiat des requêtes non conformes avec messages d’erreurs explicites (code HTTP 400).'],
        ['Traçabilité intégrale', 'Enregistrement de chaque action sensible (création, modification, affectation, décision) dans une table immuable AuditLog avec identifiant utilisateur, adresse IP et horodatage.', 'Inspection du journal d’audit depuis le cockpit d’administration.'],
        ['Ergonomie & Responsive Design', 'Interface adaptée aux écrans de bureau, tablettes et smartphones (notamment iPhone Safari), respect de la charte graphique IML (Bleu Nuit, Turquoise, Corail).', 'Conformité aux critères d’accessibilité WCAG et absence de zoom forcé sur mobile.'],
      ],
      [22, 42, 36]
    ),
    tableCaption("Tableau II.5 : Matrice des spécifications techniques et non-fonctionnelles du système."),
    p(
      "En conclusion de ce deuxième chapitre, le diagnostic approfondi des processus et des outils de l'IML a mis en évidence la nécessité impérieuse de remplacer la gestion manuelle par une solution web intégrée et sécurisée. Le cahier des charges ainsi formalisé constitue le référentiel d'exigences qui a guidé l'ensemble des choix d'architecture, de modélisation et d'implémentation développés dans les chapitres suivants."
    )
  );

