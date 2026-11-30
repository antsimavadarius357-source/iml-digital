  function insertFig(file, num, title, maxW = 590, maxH = 500) {
    let figPath = path.join(__dirname, 'docs', 'uml', file);
    if (!fs.existsSync(figPath)) {
      figPath = path.join(__dirname, 'docs', 'figures', file);
    }
    if (!fs.existsSync(figPath)) throw new Error('Figure manquante : ' + figPath);
    const buf = fs.readFileSync(figPath);
    const w0 = buf.readUInt32BE(16);
    const h0 = buf.readUInt32BE(20);
    const k = Math.min(maxW / w0, maxH / h0, 1);
    return [
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 200, after: 80 },
        children: [new ImageRun({ type: 'png', data: buf, transformation: { width: Math.round(w0 * k), height: Math.round(h0 * k) } })],
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 60, after: 200 },
        children: [
          new TextRun({ text: `${num} : `, bold: true, size: 21, font: 'Times New Roman', color: NAVY }),
          new TextRun({ text: title, italics: true, size: 21, font: 'Times New Roman', color: SLATE_MUTED }),
        ],
      }),
    ];
  }

  // =========================================================================
  // CONCLUSION GÉNÉRALE
  // =========================================================================
  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 300, after: 200 },
      children: [
        new TextRun({
          text: 'CONCLUSION GÉNÉRALE',
          bold: true,
          size: 32, // 16pt
          font: 'Times New Roman',
          color: NAVY,
        }),
      ],
    }),
    p(
      "Parvenu au terme de notre stage de fin de cycle au sein de l'Incubateur Multisectoriel de Libreville (IML), il convient d'en dresser le bilan synthétique au regard de la problématique initiale et des objectifs académiques et professionnels fixés."
    ),
    p(
      "Notre travail s'est articulé autour d'un défi concret et pressant : remédier aux limites critiques d'une gestion manuelle et fragmentée du suivi des entrepreneurs en concevant et déployant une solution numérique souveraine, moderne et accessible à tous les acteurs de l'écosystème. La réponse apportée s'est matérialisée par la réalisation intégrale de la plateforme « IML Digit », fondée sur un découpage architectural découplé 3-tiers (React 19, TypeScript, Tailwind CSS, Node.js, Express, PostgreSQL et Prisma ORM)."
    ),
    p(
      "Les résultats opérationnels obtenus valident la démarche adoptée :"
    ),
    bullet(
      'Dématérialisation intégrale de l’admission',
      "Le dépôt des dossiers s'effectue désormais en ligne via un tunnel ergonomique multi-étapes, réduisant le délai d'enregistrement de 48 heures à moins de 3 secondes avec attribution automatique d'un code de suivi unique (IML-AAAA-XXXX)."
    ),
    bullet(
      'Cloisonnement et fluidité du mentorat',
      "L'affectation des intervenants s'opère en quelques clics avec transmission automatisée du briefing par e-mail et WhatsApp. Les coachs bénéficient d'un espace sécurisé et étanche restreint à leurs dossiers assignés pour planifier leurs séances (présentielles ou visio Jitsi Meet) et consigner leurs comptes-rendus."
    ),
    bullet(
      'Transparence et pilotage décisionnel en temps réel',
      "Les bénéficiaires visualisent à tout moment leur progression sur les 4 jalons officiels, tandis que la Direction Générale dispose d'un cockpit décisionnel consolidé avec export instantané de bilans statistiques fiables pour les bailleurs de fonds."
    ),
    bullet(
      'Sécurisation et certification numérique infalsifiable',
      "L'émission de certificats de fin d'incubation vérifiables publiquement par QR Code protège les lauréats et offre aux banques locales un moyen inviolable d'authentifier les entreprises accompagnées."
    ),
    p(
      "Sur le plan personnel et académique, ce projet consacre l'application pratique des enseignements dispensés à l'INPTIC en Réseaux et Systèmes Numériques (RSN) et Métiers des TIC (MTIC). Il nous a permis de développer une double compétence d'ingénierie logicielle et d'administration système sécurisée, tout en renforçant notre sens de la pédagogie, de l'écoute active et de la conduite du changement face aux réalités du terrain."
    ),
    p(
      "Certes, le déploiement d'IML Digit n'est pas un point d'arrivée mais le point de départ d'une trajectoire plus vaste. Les perspectives dégagées au Chapitre V — notamment la migration vers le Datacenter National (ANINF), l'interconnexion par API avec l'ANPI et les banques, et le développement d'une Progressive Web App (PWA) mobile — permettront de hisser l'IML au rang d'incubateur de référence en Afrique Centrale. Nous formons le vœu que cet outil continue de catalyser la réussite de la jeunesse entrepreneuriale gabonaise."
    ),

    // =========================================================================
    // TABLE DES RÉFÉRENCES (BIBLIOGRAPHIE ET WEBOGRAPHIE)
    // =========================================================================
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 600, after: 200 },
      children: [
        new TextRun({
          text: 'TABLE DES RÉFÉRENCES',
          bold: true,
          size: 28, // 14pt
          font: 'Times New Roman',
          color: NAVY,
        }),
      ],
    }),

    subSubHeading('1. Ouvrages méthodologiques et académiques (Norme ISO 690 / APA)'),
    bullet('[1] ROQUES, Pascal. (2020)', "Modélisation des systèmes d’information avec UML 2.5 et les Design Patterns. Paris : Éditions Eyrolles, 384 p."),
    bullet('[2] NANCI, Dominique & ESPINASSE, Bernard. (2018)', "Ingénierie des systèmes d’information : Merise deuxième génération (4e édition). Paris : Vuibert, 416 p."),
    bullet('[3] SOMMERVILLE, Ian. (2019)', "Génie Logiciel : Principes, méthodes et outils (10e édition). Paris : Pearson Education France, 864 p."),
    bullet('[4] MARTIN, Robert C. (2018)', "Clean Architecture: A Craftsman’s Guide to Software Structure and Design. Boston : Prentice Hall, 432 p."),
    bullet('[5] FAYOLLE, Alain. (2017)', "L’ingénierie de l’accompagnement entrepreneurial : concepts, méthodes et pratiques. Bruxelles : De Boeck Supérieur, 256 p."),

    subSubHeading('2. Documentation technique et spécifications normatives'),
    bullet('[6] OWASP FOUNDATION. (2025)', "Top 10 Web Application Security Risks. OWASP Top 10 Guidelines, disponible en ligne sur : https://owasp.org/www-project-top-ten/"),
    bullet('[7] POSTGRESQL GLOBAL DEVELOPMENT GROUP. (2026)', "PostgreSQL 16 Documentation. Manuel officiel d’administration et requêtage SQL, en ligne : https://www.postgresql.org/docs/16/"),
    bullet('[8] PRISMA ENTERPRISE. (2026)', "Prisma ORM: Next-generation ORM for Node.js & TypeScript. Documentation officielle, disponible sur : https://www.prisma.io/docs/"),
    bullet('[9] REACT CORE TEAM. (2026)', "React 19 Official Documentation & Architecture. Guide des composants interactifs, en ligne : https://react.dev/"),
    bullet('[10] VITE CORE TEAM. (2026)', "Vite: Next Generation Frontend Tooling. Documentation officielle des modules et compilation, en ligne : https://vitejs.dev/"),
    bullet('[11] MICROSOFT CORPORATION. (2025)', "TypeScript Language Specification v5.x. Documentation officielle du typage statique, en ligne : https://www.typescriptlang.org/"),
    bullet('[12] INPTIC GABON. (2026)', "Guide méthodologique d’élaboration et de soutenance des rapports de stage de fin de cycle (L2/L3 — RSN/MTIC). Libreville, Gabon, 10 p."),

    // =========================================================================
    // ANNEXES : CAHIER DES CAPTURES D'ÉCRAN ET EXTRAITS DU SYSTÈME
    // =========================================================================
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 600, after: 200 },
      children: [
        new TextRun({
          text: "ANNEXES : CAHIER DES CAPTURES D'ÉCRAN DE LA PLATEFORME ET DU CODE SOURCE",
          bold: true,
          size: 28, // 14pt
          font: 'Times New Roman',
          color: NAVY,
        }),
      ],
    }),
    p(
      "Les annexes ci-après rassemblent les captures d'écran des interfaces clés de la plateforme opérationnelle « IML Digit », de ses tableaux de bord administratifs (Direction, Agent et Planification) ainsi que des extraits significatifs du code source développé."
    ),

    // PARTIE A : INTERFACES PUBLIQUES
    subSectionHeading("A. Interfaces du Portail Public et d'Admissions"),
    subSubHeading("Annexe 1 : Page d'accueil institutionnelle (Landing Page)"),
    p("Vitrine publique de l'incubateur présentant les programmes d'accompagnement, la certification numérique et les accès membres."),
    ...insertFig('annexe_01_landing.png', 'Capture A.1', "Page d'accueil officielle de la plateforme IML Digit (Bannière et présentation)."),

    subSubHeading("Annexe 2 : Présentation des programmes et filières d'incubation"),
    p("Section présentant les différents parcours d'accueil (Porteur d'idée, Startup, TPE/PME, Coopérative) et les secteurs prioritaires de l'IML."),
    ...insertFig('annexe_02_programmes.png', 'Capture A.2', "Catalogue interactif des offres d'accompagnement et programmes de l'IML."),

    subSubHeading("Annexe 3 : Tunnel de candidature en ligne (Étape 1 sur 4)"),
    p("Guichet de candidature dématérialisé avec sélection dynamique du profil de structure, du stade de maturité et géolocalisation gabonaise."),
    ...insertFig('annexe_04_candidater_step1.png', 'Capture A.3', "Formulaire de candidature en ligne (/candidater) - Profil de la structure."),

    subSubHeading("Annexe 4 : Portail public de suivi de dossier par code unique"),
    p("Interface permettant à chaque candidat de renseigner son code IML-AAAA-XXXX pour consulter l'instruction de sa demande en temps réel."),
    ...insertFig('annexe_05_suivi_dossier.png', 'Capture A.4', "Interface publique de suivi en temps réel du statut d'une candidature (/suivi)."),

    subSubHeading("Annexe 5 : Guichet de réservation des salles de l'IML"),
    p("Formulaire dédié à la réservation des espaces de travail (coworking, salle de conférence, multimédia) avec arbitrage administratif."),
    ...insertFig('annexe_06_reserver_salle.png', 'Capture A.5', "Formulaire de réservation des salles et espaces collaboratifs (/reserver-salle)."),

    subSubHeading("Annexe 6 : Espace de connexion sécurisé (Staff, Direction et Coachs)"),
    p("Portail d'authentification professionnel étanche avec contrôle de session par cookies HttpOnly et redirection selon le rôle RBAC."),
    ...insertFig('annexe_08_connexion.png', 'Capture A.6', "Page d'accès à l'espace professionnel et administratif (/connexion)."),

    // PARTIE B : DASHBOARDS MÉTIERS ET GOUVERNANCE
    subSectionHeading("B. Tableaux de Bord Métiers (Direction, Agent et Planification)"),
    subSubHeading("Annexe 7 : Cockpit Stratégique de la Direction Générale"),
    p("Tableau de bord de pilotage exécutif présentant en temps réel la répartition sectorielle, l'avancement moyen des cohortes et le journal d'audit."),
    ...insertFig('annexe_09_dashboard_direction.png', 'Capture B.1', "Tableau de bord de la Direction Générale : KPI sectoriels et cohortes."),

    subSubHeading("Annexe 8 : Guichet Opérationnel des Chargés de Projets (Agent IML)"),
    p("Interface quotidienne des agents IML : traitement des dossiers bénéficiaires, affectation des coachs référents et contrôle documentaire."),
    ...insertFig('annexe_10_dashboard_agent.png', 'Capture B.2', "Tableau de bord opérationnel de l'Agent d'incubation."),

    subSubHeading("Annexe 9 : Module de Planification et Gestion des Rendez-vous"),
    p("Agenda interactif centralisant les créneaux d'accompagnement, les convocations multicanales et les liens de visioconférence sécurisés Jitsi Meet."),
    ...insertFig('annexe_11_planification_rdv.png', 'Capture B.3', "Module de gestion et de planification des rendez-vous de coaching."),

    subSubHeading("Annexe 10 : Module d'Instruction et de Tri des Candidatures"),
    p("Registre d'instruction des nouvelles candidatures permettant l'examen des pièces jointes et l'admission en 1 clic."),
    ...insertFig('annexe_12_candidatures_agent.png', 'Capture B.4', "Interface d'instruction et de gestion des candidatures soumises."),

    subSubHeading("Annexe 11 : Gestion Électronique des Documents (GED) avec prévisualisation"),
    p("Visionneuse documentaire intégrée dans la fiche bénéficiaire permettant la lecture directe d'un document Word (.docx) sans téléchargement."),
    ...insertFig('fig_4_2_capture_ged_dossier.png', 'Capture B.5', "Visionneuse documentaire intégrée (GED) avec prévisualisation directe Word."),

    subSubHeading("Annexe 12 : Carnet de bord d'un bénéficiaire et suivi des 4 jalons"),
    p("Suivi longitudinal d'un incubé affichant le statut des 4 jalons d'incubation, les dates d'entretien et les comptes-rendus coach."),
    ...insertFig('fig_4_4_capture_suivi_parcours.png', 'Capture B.6', "Interface de suivi individuel en 4 jalons et historique des séances de coaching."),

    // PARTIE C : EXTRAITS DU CODE SOURCE
    subSectionHeading("C. Extraits Clés de l'Architecture et du Code Source"),
    subSubHeading("Annexe 13 : Schéma relationnel Prisma ORM (Modèle de données)"),
    p("Définition déclarative fortement typée des entités Beneficiary, Pathway, Project et Assignment sous PostgreSQL."),
    ...insertFig('annexe_code_1.png', 'Code C.1', "Extrait schema.prisma : Modélisation des bénéficiaires et parcours d'incubation."),

    subSubHeading("Annexe 14 : Middleware d'Authentification et Contrôle RBAC"),
    p("Implémentation de la sécurité backend sous Node.js/Express : vérification des cookies HttpOnly chiffrés et étanchéité des permissions."),
    ...insertFig('annexe_code_2.png', 'Code C.2', "Extrait backend/src/middleware/auth.ts : Sessions HttpOnly et middleware requirePermission."),

    subSubHeading("Annexe 15 : Géolocalisation adaptive gabonaise et formulaires React"),
    p("Structure de données typée intégrant les 9 provinces, les départements et les arrondissements réels de Libreville pour l'autocomplétion."),
    ...insertFig('annexe_code_3.png', 'Code C.3', "Extrait frontend/src/.../PublicApplicationPage.tsx : Découpage administratif gabonais.")
  );

