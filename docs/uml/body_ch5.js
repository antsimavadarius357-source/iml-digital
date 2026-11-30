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

  // =========================================================================
  // TROISIÈME PARTIE : REMARQUES, SUGGESTIONS ET APPORT DU THÈME
  // =========================================================================
  children.push(
    ...partTitle('TROISIÈME PARTIE', "REMARQUES, SUGGESTIONS ET APPORT DU THÈME"),
    p(
      "Cette troisième et dernière partie adopte une posture réflexive et prospective sur l'ensemble de notre intervention au sein de l'Incubateur Multisectoriel de Libreville (IML). Au-delà de la réussite technique du développement et du déploiement de la plateforme « IML Digit », tout projet de transformation numérique s'inscrit dans un écosystème humain, organisationnel et infrastructurel complexe. Le présent chapitre (Chapitre V) dresse un bilan critique sans complaisance des forces et des fragilités observées sur le terrain, puis formule un ensemble de recommandations opérationnelles, techniques (RSN/Sécurité) et stratégiques indispensables pour inscrire l'outil dans la durée."
    ),

    // =========================================================================
    // CHAPITRE V : ANALYSE CRITIQUE ET RECOMMANDATIONS OPÉRATIONNELLES
    // =========================================================================
    ...chapterHeading('CHAPITRE V', 'ANALYSE CRITIQUE ET RECOMMANDATIONS OPÉRATIONNELLES', false),
    p(
      "L'introduction d'un progiciel centralisé au sein d'une structure publique d'accompagnement entrepreneurial modifie en profondeur les habitudes de travail et révèle des interactions étroites entre l'organisation humaine, les processus métiers et l'infrastructure informatique sous-jacente. Ce chapitre expose, dans une première section, les remarques et le bilan critique issus de notre immersion quotidienne à l'IML. Dans une seconde section, il décline une feuille de route pragmatique articulée autour de recommandations techniques prioritaires (Réseaux, Systèmes et Sécurité) et de préconisations stratégiques et éditoriales destinées à la gouvernance de l'incubateur."
    ),

    // =========================================================================
    // SECTION 1 : REMARQUES ET BILAN CRITIQUE SUR L'ORGANISATION
    // =========================================================================
    sectionHeading("Section 1 : Remarques et bilan critique sur l'organisation"),
    p(
      "L'observation attentive des pratiques au cours des différentes phases de recueil des besoins, d'intégration et de recette de la solution logicielle permet de mettre en lumière des points d'appui solides ainsi que des zones de vulnérabilité structurelle au sein de l'IML."
    ),

    // 1.1
    subSectionHeading('1.1. Points forts constatés'),
    p(
      "L'Incubateur Multisectoriel de Libreville dispose d'atouts majeurs qui justifient son rôle d'acteur de premier plan dans l'écosystème entrepreneurial gabonais :"
    ),
    bullet(
      '1. Engagement et dynamisme des équipes opérationnelles',
      "L'équipe managériale et les chargés de projets font preuve d'une forte disponibilité et d'une réelle passion pour l'encadrement des porteurs de projets. Cet engagement favorise un climat de proximité et de bienveillance propice à la confiance des jeunes entrepreneurs."
    ),
    bullet(
      '2. Richesse et diversité du vivier de projets incubés',
      "L'IML accueille des initiatives entrepreneuriales variées touchant les secteurs prioritaires de la diversification économique gabonaise (Agroalimentaire, Numérique, Énergies renouvelables, Santé, Éco-construction, Artisanat d'art et Services marchands), créant ainsi une saine émulation multisectorielle."
    ),
    bullet(
      '3. Qualité des infrastructures d’accueil physiques',
      "Installé dans des locaux modernes et fonctionnels, l'incubateur met à disposition de ses bénéficiaires des espaces de coworking conviviaux, des salles de formation connectées et un accès Internet haut débit par fibre optique, constituant un environnement propice au travail collaboratif."
    ),
    bullet(
      '4. Adhésion rapide et enthousiasme pour la digitalisation',
      "La Direction et le personnel ont accueilli la démarche de conception d'« IML Digit » avec une grande ouverture d'esprit. L'appropriation des démonstrations et la participation active aux phases de tests confirment la volonté unanime de rompre avec les lourdeurs de la gestion manuelle sur papier."
    ),

    // 1.2
    subSectionHeading('1.2. Dysfonctionnements et fragilités observés'),
    p(
      "En contrepoint de ces atouts, notre regard d'élève-ingénieur a relevé plusieurs axes de fragilité opérationnelle, organisationnelle et technique qui pourraient menacer la pérennité de l'outil si des mesures correctives ne sont pas mises en place :"
    ),
    makeTable(
      ['Domaine d’observation', 'Dysfonctionnement relevé', 'Risque opérationnel ou technique identifié'],
      [
        [
          'Culture numérique & Hétérogénéité des usages',
          'Disparité importante de maîtrise des outils informatiques entre les agents et chez certains coachs externes, attachés aux feuilles de notes manuscrites.',
          'Sous-utilisation des fonctionnalités avancées de la plateforme logicielle et persistance de poches de gestion parallèle sur tableurs non synchronisés.',
        ],
        [
          'Sécurité du réseau local & Postes clients',
          'Circulation fréquente de clés USB non analysées entre postes personnels et professionnels ; absence de segmentation VLAN entre le Wi-Fi des agents et celui des visiteurs/incubés.',
          'Risque de propagation d’infections virales ou de compromission des données confidentielles des porteurs de projets sur le réseau local.',
        ],
        [
          'Politique de sauvegarde & Continuité (PCA)',
          'Absence d’une procédure formalisée et automatisée de sauvegarde externalisée (hors-site) des bases de données et des documents justificatifs.',
          'Vulnérabilité face à une défaillance matérielle majeure, un sinistre ou un blocage accidentel de compte chez l’hébergeur cloud.',
        ],
        [
          'Dépendance à la bande passante Internet',
          'Instabilités ponctuelles de la connexion Internet locale entraînant des interruptions de connectivité lors de la consultation des dossiers ou des pièces GED volumineuses.',
          'Ralentissement temporaire des sessions d’instruction guichet et frustration des utilisateurs lors des journées d’évaluation intensive.',
        ],
        [
          'Formalisation du cadre de mentorat',
          'Absence d’une charte standardisée imposant aux coachs externes un délai strict pour la restitution des comptes-rendus d’accompagnement.',
          'Risque de retard dans la consolidation des dossiers d’avancement des cohortes avant les comités d’arbitrage de la Direction.',
        ],
      ],
      [22, 40, 38]
    ),
    tableCaption("Tableau V.1 : Matrice d'analyse des dysfonctionnements et fragilités organisationnelles observés à l'IML."),

    // =========================================================================
    // SECTION 2 : RECOMMANDATIONS ET FEUILLE DE ROUTE
    // =========================================================================
    sectionHeading("Section 2 : Recommandations et feuille de route"),
    p(
      "Afin de consolider les acquis du projet « IML Digit », de sécuriser son exploitation et d'accompagner la montée en puissance de l'incubateur, nous formulons un ensemble de préconisations opérationnelles réparties selon deux axes complémentaires : les exigences techniques et sécuritaires d'une part, et les leviers stratégiques et éditoriaux d'autre part."
    ),
    ...insertFig('c5_recomms.png', 'Figure V.1', "Structuration des recommandations prioritaires : Volet IT/Sécurité (RSN) et Volet Stratégique/Éditorial."),

    // 2.1
    subSectionHeading('2.1. Recommandations IT et Sécurité (RSN)'),
    p(
      "Dans le prolongement de notre formation en Réseaux et Systèmes Numériques (RSN) à l'INPTIC, nous préconisons quatre chantiers techniques indispensables pour garantir la haute disponibilité, l'intégrité et la souveraineté des données de l'incubateur :"
    ),
    bullet(
      '1. Migration vers un hébergement souverain et conformité APDPP',
      "L'application est actuellement hébergée sur des plateformes PaaS gratuites (Render, Vercel, Supabase). Bien qu'excellentes pour le prototypage et la recette, ces offres présentent des limitations (mise en veille après inactivité, localisation des serveurs à l'étranger). Nous recommandons vivement la migration de la base de données PostgreSQL et du serveur d'API vers les infrastructures cloud souveraines de l'Agence Nationale des Infrastructures Numériques et des Fréquences (ANINF) ou un centre de données national gabonais. Cette démarche garantira une stricte conformité avec la loi n°001/2011 relative à la protection des données à caractère personnel (APDPP)."
    ),
    bullet(
      '2. Segmentation logique du réseau local (VLAN) et sécurisation du Wi-Fi',
      "Il est impératif de reconfigurer les équipements réseau du siège de l'IML pour isoler strictement les flux administratifs des flux usagers. Nous préconisons la mise en place d'au moins trois (3) VLANs étanches sur les switchs et points d'accès : un VLAN 10 (Administration & Serveurs, accès restreint), un VLAN 20 (Coachs & Incubés accrédités) et un VLAN 30 (Invités & Visiteurs, accès Internet exclusif avec portail captif et isolation des clients)."
    ),
    bullet(
      '3. Plan de Continuité d’Activité (PCA) et sauvegardes chiffrées automatisées',
      "La mise en place d'un script d'exportation programmée (`pg_dump`) s'impose. Ce script, exécuté chaque nuit à 02h00, doit générer une archive compressée et chiffrée (AES-256) de la base de données PostgreSQL et du répertoire des documents GED (`uploads/`), puis la synchroniser via SFTP ou API vers un serveur de stockage distant redondant, avec une politique de rétention tournante (7 sauvegardes quotidiennes, 4 hebdomadaires et 12 mensuelles)."
    ),
    bullet(
      '4. Optimisation des performances web (Code-Splitting et PWA)',
      "Pour surmonter la taille du bundle frontend constatée au Chapitre IV (2,78 Mo non compressé) et fluidifier l'utilisation sur réseau mobile à débit variable, l'équipe informatique devra implémenter le découpage dynamique du code (`React.lazy()` et `import()`) afin de ne charger les modules (GED, Rapports, Cartographie) qu'au moment de leur sollicitation. De plus, la transformation du frontend en Progressive Web App (PWA) permettra la mise en cache hors-ligne des formulaires et l'envoi de notifications push directes."
    ),

    // 2.2
    subSectionHeading('2.2. Recommandations stratégiques et éditoriales'),
    p(
      "La réussite technique de la plateforme doit impérativement s'accompagner d'une dynamique d'animation humaine et d'une visibilité institutionnelle renforcée :"
    ),
    bullet(
      '1. Définition d’une ligne éditoriale institutionnelle et valorisation des succès',
      "La vitrine publique d'IML Digit doit être vivante. Nous préconisons l'élaboration d'un calendrier éditorial régulier publiant des articles de fond, des guides pratiques pour entrepreneurs et des fiches « Success Stories » valorisant le parcours des anciens lauréats de l'incubateur. Cette vitrine attirera des candidatures plus qualifiées et renforcera la crédibilité de l'IML auprès des bailleurs."
    ),
    bullet(
      '2. Interconnexion de l’écosystème entrepreneurial (API Bailleurs & ANPI)',
      "L'IML ne doit pas fonctionner en vase clos. À moyen terme, l'incubateur doit ouvrir des passerelles d'échange de données sécurisées (API REST) avec l'Agence Nationale de Promotion des Investissements (ANPI) pour simplifier les formalités de création d'entreprise des incubés, ainsi qu'avec les établissements bancaires et fonds d'amorçage partenaires pour accélérer l'accès aux crédits."
    ),
    bullet(
      '3. Charte d’accompagnement et professionnalisation du réseau de mentors',
      "Il convient de formaliser une « Charte Qualité du Mentorat IML » régissant les engagements réciproques des coachs et de l'incubateur. Cette charte conditionnera la rémunération ou le renouvellement de l'agrément des experts à la saisie systématique des comptes-rendus d'évaluation sur IML Digit sous un délai maximal de 48 heures après chaque séance."
    ),
    bullet(
      '4. Structuration et animation du réseau des Anciens (Alumni)',
      "L'annuaire des lauréats certifiés par QR Code doit servir de tremplin à la création d'un Club Alumni IML. Ce réseau d'anciens bénéficiaires constituera une communauté active capable de faire du mentorat par les pairs, de faciliter l'insertion professionnelle des nouveaux porteurs et de remonter des opportunités d'affaires."
    ),
    p(
      "Afin de synthétiser la mise en œuvre de ces recommandations, le tableau V.2 décline une feuille de route échelonnée selon trois horizons temporels d'exécution :"
    ),
    makeTable(
      ['Axe d’intervention', 'Action recommandée', 'Échéance cible', 'Responsable', 'Bénéfice attendu'],
      [
        ['Sécurité IT', 'Automatisation quotidienne des sauvegardes chiffrées hors-site (dump PG).', 'Court terme (1 mois)', 'Cellule SI', 'Zéro perte de données en cas d’incident matériel.'],
        ['Accompagnement', 'Sessions de formation des agents et coachs avec guide illustré.', 'Court terme (2 mois)', 'Direction / SI', '100 % des séances et comptes-rendus saisis en ligne.'],
        ['Réseau RSN', 'Segmentation VLAN (Admin, Incubés, Visiteurs) et filtrage Wi-Fi.', 'Moyen terme (4 mois)', 'Admin Réseau', 'Protection hermétique des flux de données administratifs.'],
        ['Optimisation Web', 'Découpage du bundle React (Code-Splitting) et passage en PWA.', 'Moyen terme (6 mois)', 'Développeur', 'Réduction de 70 % du temps de premier chargement mobile.'],
        ['Souveraineté Cloud', 'Migration vers le centre de données national (ANINF / Gabon Data).', 'Moyen terme (9 mois)', 'Direction Générale', 'Conformité légale APDPP et suppression des mises en veille.'],
        ['Interconnexion API', 'Ouverture d’API sécurisées avec l’ANPI et les banques partenaires.', 'Long terme (12-18 mois)', 'Cellule SI / Partenaires', 'Accélération des financements et de l’immatriculation des TPE.'],
      ],
      [14, 30, 16, 16, 24]
    ),
    tableCaption("Tableau V.2 : Plan d'actions et feuille de route des recommandations prioritaires (Court, Moyen et Long termes)."),
    ...insertFig('c5_roadmap.png', 'Figure V.2', "Feuille de route chronologique des recommandations opérationnelles de l'IML (Horizons 1 à 18 mois)."),
    p(
      "En conclusion de ce cinquième chapitre, les recommandations formulées offrent à l'Incubateur Multisectoriel de Libreville un cadre d'évolution concret et structuré. L'adoption de ces préconisations techniques, sécuritaires et managériales permettra de transformer l'essai d'« IML Digit », faisant de cet outil numérique le pivot durable de l'accompagnement entrepreneurial au Gabon."
    )
  );

