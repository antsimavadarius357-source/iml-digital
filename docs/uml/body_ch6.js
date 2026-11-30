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
  // CHAPITRE VI : APPORT DU THÈME ET BILAN DE STAGE
  // =========================================================================
  children.push(
    ...chapterHeading('CHAPITRE VI', 'APPORT DU THÈME ET BILAN DE STAGE', false),
    p(
      "L'aboutissement du projet « IML Digit » marque une étape décisive tant pour l'Incubateur Multisectoriel de Libreville (IML) que pour notre propre trajectoire académique et professionnelle. Ce sixième et dernier chapitre dresse le bilan d'impact de cette immersion de fin de cycle à l'INPTIC. La première section quantifie la valeur ajoutée concrète apportée à la structure d'accueil sous les prismes technique, organisationnel, économique et institutionnel. La seconde section présente notre bilan d'apprentissage personnel, détaillant les compétences techniques (Hard Skills) et relationnelles (Soft Skills) acquises, ainsi que les enseignements tirés de la confrontation entre les modèles théoriques universitaires et la réalité pragmatique du terrain."
    ),

    // =========================================================================
    // SECTION 1 : VALEUR AJOUTÉE POUR LA STRUCTURE D’ACCUEIL
    // =========================================================================
    sectionHeading("Section 1 : Valeur ajoutée pour la structure d’accueil"),
    p(
      "La mise en production de la plateforme logicielle transforme radicalement la chaîne de valeur de l'IML, substituant à des processus manuels cloisonnés un écosystème transactionnel intégré, sécurisé et auditable."
    ),
    ...insertFig('c6_value.png', 'Figure VI.1', "Cartographie de la valeur ajoutée multidimensionnelle générée par la plateforme IML Digit."),

    // 1.1
    subSectionHeading('1.1. Retombées techniques, sécuritaires ou opérationnelles'),
    p(
      "Sur le plan de l'ingénierie des systèmes et de l'exploitation quotidienne, les apports concrets d'« IML Digit » se mesurent à plusieurs niveaux :"
    ),
    bullet(
      '1. Unification et intégrité du patrimoine informationnel',
      "L'éradication des classeurs Excel dispersés au profit d'un schéma relationnel normalisé sous PostgreSQL (géré par Prisma ORM) supprime définitivement les risques de doublons, d'écrasement accidentel et de pertes d'historique. Chaque porteur de projet dispose désormais d'une fiche 360° regroupant son identité, son profil d'entreprise, ses pièces administratives et sa trajectoire de maturation."
    ),
    bullet(
      '2. Sécurisation des accès et conformité aux standards du Web (OWASP)',
      "L'implémentation d'un contrôle d'accès strict basé sur les rôles (RBAC), d'un mécanisme de sessions persistées par cookies chiffrés HttpOnly (SameSite=Lax), du hachage robuste des mots de passe avec Argon2id et de protections anti-CSRF assure une étanchéité absolue des données. Un coach externe ne peut en aucun cas accéder aux dossiers qui ne lui sont pas formellement assignés."
    ),
    bullet(
      '3. Traçabilité médico-légale des actes d’accompagnement (Auditabilité)',
      "Grâce à la journalisation immuable dans la table `AuditLog`, 100 % des actions sensibles (admission, affectation, modification de statut, validation de jalon, décision de réservation de salle) sont horodatées et rattachées à l'adresse IP et à l'identifiant de l'opérateur, assurant une gouvernance transparente et incontestable."
    ),
    bullet(
      '4. Optimisation documentaire et gain d’espace physique',
      "La Gestion Électronique des Documents (GED) intégrée, renforcée par un système de prévisualisation instantanée des formats Word (.docx) et PDF sans téléchargement lourd, allège les armoires d'archives physiques de l'incubateur et réduit de 98 % le temps nécessaire pour retrouver un document officiel."
    ),

    // 1.2
    subSectionHeading('1.2. Retombées économiques, financières et d’image'),
    p(
      "Au-delà des bénéfices informatiques purs, la solution engendre des retombées économiques directes et un rehaussement notable du positionnement stratégique de l'institution :"
    ),
    bullet(
      '1. Économies d’échelle et rationalisation budgétaire',
      "Le recours exclusif à des briques logicielles Open Source libres de droits (TypeScript, React, Node.js, PostgreSQL) a permis à l'IML d'acquérir une plateforme sur mesure de niveau industriel avec un coût d'acquisition de licences nul (0 FCFA). De plus, l'automatisation des flux réduit considérablement les consommables de bureau (papier d'impression, cartouches de toner, classeurs physiques)."
    ),
    bullet(
      '2. Gains substantiels de productivité et de réactivité',
      "Comme démontré au Chapitre IV, le délai d'instruction d'une candidature a chuté de 48 heures à moins de 3 secondes, et l'affectation d'un mentor s'opère désormais en quelques clics avec notification multicanale instantanée (e-mail et WhatsApp). Ce temps libéré permet aux agents d'accueil et chargés de projets de se consacrer à des tâches d'encadrement à forte valeur ajoutée."
    ),
    bullet(
      '3. Crédibilité accrue auprès des bailleurs de fonds internationaux',
      "Les partenaires techniques et financiers majeurs de l'entrepreneuriat au Gabon (Banque Mondiale, AFD, PNUD, Union Européenne, BAD) exigent une traçabilité rigoureuse des fonds alloués et des indicateurs d'impact précis. La capacité de la Direction à extraire en un clic des bilans statistiques certifiés consolide la confiance des bailleurs et facilite le décaissement de futures subventions."
    ),
    bullet(
      '4. Image de marque et lutte contre la fraude (QR Code)',
      "L'émission de certificats de fin d'incubation vérifiables en ligne par QR Code constitue une première pour une structure publique gabonaise. Cette innovation protège les lauréats de l'IML contre la contrefaçon de documents et offre aux banques locales un moyen inviolable d'authentifier les entreprises éligibles aux crédits d'amorçage."
    ),

    // =========================================================================
    // SECTION 2 : BILAN PERSONNEL ET COMPÉTENCES ACQUISES
    // =========================================================================
    sectionHeading("Section 2 : Bilan personnel et compétences acquises"),
    p(
      "Cette période d'immersion professionnelle au cœur des activités de l'IML a constitué une étape charnière dans notre parcours de formation d'ingénieur en Réseaux et Systèmes Numériques (RSN) à l'INPTIC, favorisant l'éclosion de savoir-faire techniques pointus et de compétences humaines indispensables."
    ),

    // 2.1
    subSectionHeading('2.1. Compétences techniques (Hard Skills)'),
    p(
      "Sur le plan technique, la réalisation intégrale d'« IML Digit » de la phase de cadrage au déploiement en production a permis de valider et d'approfondir un spectre technologique moderne et complet :"
    ),
    makeTable(
      ['Domaine d’ingénierie', 'Outils et technologies mis en œuvre', 'Niveau de maîtrise opérationnelle validé'],
      [
        [
          'Développement Frontend Réactif',
          'React 18/19, TypeScript strict, Vite, Tailwind CSS, Lucide Icons, React Hook Form',
          'Avancé : Maîtrise des composants réutilisables, gestion d’état serveur avec TanStack Query, validation client Zod et optimisation responsive (iOS/Safari).',
        ],
        [
          'Ingénierie Backend & API REST',
          'Node.js v20, Express, Zod, Argon2id, Session Cookies, Rate-Limiting, Helmet',
          'Avancé : Conception d’une architecture modulaire en couches, contrôle de session sans exposition de jetons, middleware RBAC et traitement d’erreurs typé.',
        ],
        [
          'Modélisation & Bases de Données',
          'PostgreSQL (v16), Prisma ORM, Merise (MCD/MLD), Diagrammes UML, Seeders',
          'Avancé : Normalisation relationnelle, intégrité référentielle, indexation, gestion des transactions ACID et migrations sans rupture.',
        ],
        [
          'Sécurité, Audit & Cryptographie',
          'Argon2id, Cookies HttpOnly SameSite=Lax, CSRF tokens, SHA-256, AuditLog',
          'Avancé : Application stricte des recommandations OWASP, défense en profondeur, isolation des données sensibles et traçabilité médico-légale.',
        ],
        [
          'Déploiement Cloud & DevOps',
          'Git / GitHub, Vercel (Frontend & Serverless Relay), Render (API Web Service), Supabase',
          'Maîtrisé : Chaîne CI/CD automatisée par commits, gestion des variables d’environnement, configuration des proxys inverses et contournement de blocage SMTP.',
        ],
      ],
      [22, 40, 38]
    ),
    tableCaption("Tableau VI.1 : Grille d'évaluation des compétences techniques (Hard Skills) acquises et consolidées."),

    // 2.2
    subSectionHeading('2.2. Compétences comportementales (Soft Skills)'),
    p(
      "Le développement d'une application informatique ne se résume pas à l'écriture de lignes de code ; il exige une forte dimension humaine d'écoute, de médiation et de conduite du changement :"
    ),
    makeTable(
      ['Compétence relationnelle', 'Mise en situation concrète durant le stage', 'Bénéfice professionnel acquis'],
      [
        [
          'Écoute active & Empathie métier',
          'Conduite des entretiens avec l’assistante d’accueil et les coachs seniors réticents à l’abandon du papier.',
          'Capacité à traduire des frustrations professionnelles en fonctionnalités logicielles ergonomiques et rassurantes.',
        ],
        [
          'Pédagogie & Vulgarisation technique',
          'Démonstration du Cockpit Stratégique devant la Direction Générale et rédaction de guides simplifiés.',
          'Aisance à expliquer des choix architecturaux complexes (RBAC, API, chiffrement) dans un langage clair pour les décideurs.',
        ],
        [
          'Rigueur méthodologique & Organisation',
          'Gestion itérative des livraisons (94 commits structurés sur Git) et tenue d’un registre rigoureux d’incidents.',
          'Capacité à planifier des sprints, respecter des échéances strictes et documenter méthodiquement chaque étape d’un projet.',
        ],
        [
          'Résilience & Résolution de problèmes',
          'Diagnostic et résolution des bogues critiques sous pression (blocage du port SMTP sur Render, zoom Safari iPhone, erreur 403 Direction).',
          'Confiance accrue dans l’investigation méthodique (Root Cause Analysis) et le sang-froid face aux anomalies imprévues en production.',
        ],
      ],
      [24, 38, 38]
    ),
    tableCaption("Tableau VI.2 : Référentiel des compétences comportementales (Soft Skills) développées durant l'immersion."),

    // 2.3
    subSectionHeading('2.3. Confrontation théorie / pratique et projet professionnel'),
    p(
      "La confrontation directe entre le cadre théorique dispensé dans les amphithéâtres de l'INPTIC et les contraintes opérationnelles de l'IML a constitué l'enseignement le plus formateur de ce stage de fin de cycle :"
    ),
    bullet(
      '1. Le pragmatisme opérationnel face à la perfection théorique',
      "À l'université, la conception d'un système privilégie souvent l'exhaustivité académique et la pureté des modèles relationnels. Sur le terrain, nous avons appris qu'un système d'information n'a de valeur que s'il est simple d'utilisation pour des agents sollicités en permanence. Par exemple, l'introduction initiale d'un second formulaire imposant le changement immédiat d'un mot de passe complexe de 12 caractères s'est heurtée à une incompréhension légitime des usagers. L'ingénieur doit savoir ajuster ses choix de conception pour privilégier l'adhésion des utilisateurs sans pour autant compromettre les règles de sécurité fondamentales."
    ),
    bullet(
      '2. La gestion de la résistance au changement',
      "Nous avons mesuré à quel point l'informatisation d'un processus bouscule les repères des professionnels habitués à des décennies de support physique. La réussite d'IML Digit a reposé à 50 % sur l'ingénierie logicielle et à 50 % sur la pédagogie, la co-construction des formulaires avec les agents et la démonstration concrète du temps gagné au quotidien."
    ),
    bullet(
      '3. Confirmation du projet professionnel d’avenir',
      "Cette expérience réussie confirme et conforte pleinement notre ambition de carrière : évoluer en tant qu'Ingénieur en Systèmes d'Information et Architecte Logiciel, capable de piloter des projets de transformation numérique d'envergure, de concevoir des architectures résilientes et de mettre les technologies de l'information au service de l'efficacité des institutions et du développement économique du Gabon."
    ),
    ...insertFig('c6_confrontation.png', 'Figure VI.2', "Modèle d'articulation entre acquis académiques, réalité du terrain et consolidation du projet professionnel."),
    p(
      "En définitive, ce stage au sein de l'Incubateur Multisectoriel de Libreville aura été bien plus qu'une simple exigence académique de fin d'études : il aura été une véritable expérience fondatrice, démontrant qu'avec de la rigueur conceptuelle, de la persévérance technique et le sens du service public, le numérique peut apporter des réponses tangibles et durables aux défis de notre société."
    )
  );

