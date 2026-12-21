// Interface translations (French, Spanish, Brazilian Portuguese). The translator swaps any text node, label,
// title or placeholder whose whole text matches an English entry below, including text added later (new
// rounds, dialogs). Sentences built from data (hero reasons, tips, scores) stay in English.
// Each entry: English: [Français, Español, Português].
const T = {
  // header and tabs
  "Custom": ["Perso", "Personalizado", "Personalizado"],
  "Challenge": ["Défi", "Desafío", "Desafio"],
  "Daily": ["Quotidien", "Diario", "Diário"],
  "Maps": ["Cartes", "Mapas", "Mapas"],
  "Pool report": ["Bilan du vivier", "Informe del grupo", "Relatório do grupo"],
  "Heroes": ["Héros", "Héroes", "Heróis"],
  "Review": ["Analyse", "Revisión", "Análise"],
  "My pools": ["Mes viviers", "Mis grupos", "Meus grupos"],
  "Rank": ["Rang", "Rango", "Ranque"],
  "All ranks": ["Tous les rangs", "Todos los rangos", "Todos os ranques"],
  "All": ["Tous", "Todos", "Todos"],
  "Settings": ["Paramètres", "Ajustes", "Configurações"],
  "Settings: theme, text size, language": ["Paramètres : thème, taille du texte, langue", "Ajustes: tema, tamaño del texto, idioma", "Configurações: tema, tamanho do texto, idioma"],
  "Show the tour": ["Voir la visite guidée", "Ver el recorrido", "Ver o tour"],
  "Toggle sound": ["Activer/couper le son", "Activar/silenciar sonido", "Ligar/desligar som"],
  "Install as an app": ["Installer comme appli", "Instalar como app", "Instalar como app"],
  "Sign in": ["Se connecter", "Iniciar sesión", "Entrar"],
  "Sign out": ["Se déconnecter", "Cerrar sesión", "Sair"],
  // roles, sides, map modes
  "Tank": ["Tank", "Tanque", "Tanque"], "Damage": ["Dégâts", "Daño", "Dano"], "Support": ["Soutien", "Apoyo", "Suporte"],
  "tank": ["tank", "tanque", "tanque"], "damage": ["dégâts", "daño", "dano"], "support": ["soutien", "apoyo", "suporte"],
  "Attack": ["Attaque", "Ataque", "Ataque"], "Defense": ["Défense", "Defensa", "Defesa"],
  "Attacking": ["En attaque", "Atacando", "Atacando"], "Defending": ["En défense", "Defendiendo", "Defendendo"],
  "Control": ["Contrôle", "Control", "Controle"], "Escort": ["Escorte", "Escolta", "Escolta"], "Hybrid": ["Hybride", "Híbrido", "Híbrido"],
  "Push": ["Poussée", "Avance", "Avanço"], "Flashpoint": ["Point chaud", "Punto álgido", "Ponto Crítico"],
  // custom tab
  "Map": ["Carte", "Mapa", "Mapa"], "Side": ["Camp", "Lado", "Lado"], "I'm playing": ["Je joue", "Juego", "Eu jogo"], "Pool": ["Vivier", "Grupo", "Grupo"],
  "Your team": ["Votre équipe", "Tu equipo", "Seu time"], "Enemy team": ["Équipe adverse", "Equipo enemigo", "Time inimigo"],
  "You": ["Vous", "Tú", "Você"],
  "Copy link to this setup": ["Copier le lien de cette config", "Copiar enlace a esta configuración", "Copiar link desta configuração"],
  "Top 3 for your role from every hero, in case your pool is missing a great answer.": ["Le top 3 de votre rôle parmi tous les héros, au cas où votre vivier manquerait une bonne réponse.", "El top 3 de tu rol entre todos los héroes, por si a tu grupo le falta una gran opción.", "O top 3 da sua função entre todos os heróis, caso falte uma ótima opção no seu grupo."],
  "Mid-match? Tell me who you're playing.": ["En pleine partie ? Dites-moi qui vous jouez.", "¿A mitad de partida? Dime a quién juegas.", "No meio da partida? Diga quem você está jogando."],
  "Pick the hero you're on": ["Choisissez votre héros actuel", "Elige el héroe que juegas", "Escolha o herói atual"],
  "Queuing with a friend? Pick the role they play.": ["Vous jouez avec un ami ? Choisissez son rôle.", "¿Juegas con un amigo? Elige su rol.", "Jogando com um amigo? Escolha a função dele."],
  "Off": ["Non", "No", "Não"],
  "advisor": ["conseiller", "asesor", "consultor"],
  "best picks": ["meilleurs choix", "mejores picks", "melhores escolhas"], "overall": ["au global", "en general", "no geral"],
  "Add heroes to the teams above to get tips for each matchup.": ["Ajoutez des héros aux équipes ci-dessus pour des conseils sur chaque affrontement.", "Añade héroes a los equipos de arriba para ver consejos de cada enfrentamiento.", "Adicione heróis aos times acima para ver dicas de cada confronto."],
  "No heroes of this role in the selected pool. Add some in My pools.": ["Aucun héros de ce rôle dans ce vivier. Ajoutez-en dans Mes viviers.", "No hay héroes de este rol en el grupo elegido. Añade algunos en Mis grupos.", "Nenhum herói desta função no grupo escolhido. Adicione alguns em Meus grupos."],
  "Matchup tips": ["Conseils d'affrontement", "Consejos de enfrentamiento", "Dicas de confronto"],
  "Your job": ["Votre rôle", "Tu tarea", "Sua tarefa"],
  "Best perks overall": ["Meilleurs atouts au global", "Mejores ventajas en general", "Melhores vantagens no geral"],
  // challenge tab
  "Mode": ["Mode", "Modo", "Modo"], "Role": ["Rôle", "Rol", "Função"], "Difficulty": ["Difficulté", "Dificultad", "Dificuldade"],
  "Endless": ["Sans fin", "Sin fin", "Sem fim"], "Timed pick (15s)": ["Choix chrono (15 s)", "Pick cronometrado (15 s)", "Escolha cronometrada (15 s)"],
  "Ban phase": ["Phase de bannissement", "Fase de bloqueo", "Fase de banimento"], "Timed ban (15s)": ["Ban chrono (15 s)", "Bloqueo cronometrado (15 s)", "Banimento cronometrado (15 s)"],
  "Infinite": ["Infini", "Infinito", "Infinito"], "Practice my misses": ["Revoir mes erreurs", "Practicar mis fallos", "Treinar meus erros"],
  "Swap rounds": ["Manches de changement", "Rondas de cambio", "Rodadas de troca"], "Hero drills": ["Entraînement héros", "Práctica de héroe", "Treino de herói"],
  "Counter quiz": ["Quiz des contres", "Quiz de counters", "Quiz de counters"], "Friend match": ["Match entre amis", "Partida con amigos", "Partida com amigos"],
  "Skins": ["Skins", "Aspectos", "Skins"], "Map vote": ["Vote de carte", "Votación de mapa", "Votação de mapa"], "Perk pick": ["Choix d'atouts", "Elección de ventajas", "Escolha de vantagens"],
  "Easy (4)": ["Facile (4)", "Fácil (4)", "Fácil (4)"], "Normal (8)": ["Normal (8)", "Normal (8)", "Normal (8)"], "Hard (all)": ["Difficile (tous)", "Difícil (todos)", "Difícil (todos)"],
  "New round": ["Nouvelle manche", "Nueva ronda", "Nova rodada"], "Restart run": ["Recommencer", "Reiniciar partida", "Reiniciar"],
  "Challenge a friend": ["Défier un ami", "Retar a un amigo", "Desafiar um amigo"],
  "Score": ["Score", "Puntos", "Pontos"], "Streak": ["Série", "Racha", "Sequência"], "Best streak": ["Meilleure série", "Mejor racha", "Melhor sequência"],
  "Rounds": ["Manches", "Rondas", "Rodadas"], "Rating": ["Cote", "Índice", "Índice"],
  "Recent rounds": ["Manches récentes", "Rondas recientes", "Rodadas recentes"], "Weak spots": ["Points faibles", "Puntos débiles", "Pontos fracos"],
  "Achievements": ["Succès", "Logros", "Conquistas"],
  "Next round": ["Manche suivante", "Siguiente ronda", "Próxima rodada"], "Next question": ["Question suivante", "Siguiente pregunta", "Próxima pergunta"],
  "Next vote": ["Vote suivant", "Siguiente voto", "Próximo voto"], "or press Space": ["ou appuyez sur Espace", "o pulsa Espacio", "ou aperte Espaço"],
  "Your pick": ["Votre choix", "Tu pick", "Sua escolha"], "Best pick": ["Meilleur choix", "Mejor pick", "Melhor escolha"],
  "Your ban": ["Votre ban", "Tu bloqueo", "Seu banimento"], "Best ban": ["Meilleur ban", "Mejor bloqueo", "Melhor banimento"],
  "All choices ranked": ["Tous les choix classés", "Todas las opciones ordenadas", "Todas as opções classificadas"],
  "Pick your": ["Choisissez votre", "Elige tu", "Escolha seu"], "Ban": ["Bannissez", "Bloquea", "Bana"], "one hero": ["un héros", "un héroe", "um herói"],
  "Stay on": ["Rester sur", "Quedarte con", "Ficar com"], ", or swap?": [", ou changer ?", ", ¿o cambiar?", ", ou trocar?"],
  "Who's best": ["Qui est le meilleur", "¿Quién es mejor", "Quem é melhor"],
  "Who do": ["Qui", "¿A quién", "Quem"], "you main?": ["jouez-vous le plus ?", "juegas más?", "você mais joga?"],
  "Edit pools": ["Modifier les viviers", "Editar grupos", "Editar grupos"], "Open My pools": ["Ouvrir Mes viviers", "Abrir Mis grupos", "Abrir Meus grupos"],
  "Play again": ["Rejouer", "Jugar de nuevo", "Jogar de novo"], "Copy challenge link": ["Copier le lien du défi", "Copiar enlace del reto", "Copiar link do desafio"],
  "New match": ["Nouveau match", "Nueva partida", "Nova partida"], "Your last rounds will show up here.": ["Vos dernières manches s'afficheront ici.", "Tus últimas rondas aparecerán aquí.", "Suas últimas rodadas aparecerão aqui."],
  "Hint used this run.": ["Indice déjà utilisé.", "Pista ya usada.", "Dica já usada."],
  "💡 Use my hint (this round scores 70%)": ["💡 Utiliser mon indice (manche à 70 %)", "💡 Usar mi pista (esta ronda vale 70 %)", "💡 Usar minha dica (esta rodada vale 70%)"],
  "Weakest": ["Les plus faibles", "Más débiles", "Mais fracos"], "Strongest": ["Les plus forts", "Más fuertes", "Mais fortes"],
  "Reset score, streak and rounds": ["Remettre à zéro score, série et manches", "Reiniciar puntos, racha y rondas", "Zerar pontos, sequência e rodadas"],
  "5 rounds you can send to a friend, who plays the same ones": ["5 manches à envoyer à un ami, qui joue les mêmes", "5 rondas para enviar a un amigo, que juega las mismas", "5 rodadas para enviar a um amigo, que joga as mesmas"],
  "Your skill rating across Challenge modes. Click for details.": ["Votre cote sur les modes Défi. Cliquez pour les détails.", "Tu índice en los modos de Desafío. Haz clic para ver detalles.", "Seu índice nos modos Desafio. Clique para detalhes."],
  "Play a few rounds to see your rating move.": ["Jouez quelques manches pour voir votre cote évoluer.", "Juega unas rondas para ver cómo cambia tu índice.", "Jogue algumas rodadas para ver seu índice mudar."],
  "now": ["actuelle", "ahora", "agora"], "best": ["meilleure", "mejor", "melhor"], "rounds rated": ["manches notées", "rondas puntuadas", "rodadas avaliadas"],
  // daily tab
  "Picks (5 rounds)": ["Choix (5 manches)", "Picks (5 rondas)", "Escolhas (5 rodadas)"], "Weekly (all roles)": ["Hebdo (tous les rôles)", "Semanal (todos los roles)", "Semanal (todas as funções)"],
  "Easy (4 choices)": ["Facile (4 choix)", "Fácil (4 opciones)", "Fácil (4 opções)"], "Normal (8 choices)": ["Normal (8 choix)", "Normal (8 opciones)", "Normal (8 opções)"],
  "Hard (every hero)": ["Difficile (tous les héros)", "Difícil (todos los héroes)", "Difícil (todos os heróis)"],
  "Round": ["Manche", "Ronda", "Rodada"], "Points today": ["Points du jour", "Puntos de hoy", "Pontos de hoje"], "Your grades": ["Vos notes", "Tus notas", "Suas notas"],
  "Daily streak": ["Série quotidienne", "Racha diaria", "Sequência diária"], "day streak": ["jours d'affilée", "días seguidos", "dias seguidos"],
  "best streak": ["meilleure série", "mejor racha", "melhor sequência"], "days played": ["jours joués", "días jugados", "dias jogados"],
  "Copy my result": ["Copier mon résultat", "Copiar mi resultado", "Copiar meu resultado"], "Daily leaderboard": ["Classement du jour", "Clasificación diaria", "Ranking diário"],
  "Sign in to post your score": ["Connectez-vous pour publier votre score", "Inicia sesión para publicar tu puntuación", "Entre para publicar sua pontuação"],
  "board": ["classement", "clasificación", "ranking"], "complete": ["terminé", "completado", "concluído"],
  // maps, heroes, pools, review
  "All maps": ["Toutes les cartes", "Todos los mapas", "Todos os mapas"], "Only my pool": ["Seulement mon vivier", "Solo mi grupo", "Só meu grupo"],
  "Best heroes": ["Meilleurs héros", "Mejores héroes", "Melhores heróis"], "by map": ["par carte", "por mapa", "por mapa"],
  "Compare": ["Comparer", "Comparar", "Comparar"], "two heroes": ["deux héros", "dos héroes", "dois heróis"], "Sort": ["Trier", "Ordenar", "Ordenar"],
  "A to Z": ["A à Z", "A a Z", "A a Z"], "Win rate, high to low": ["Taux de victoire décroissant", "Tasa de victoria, de mayor a menor", "Taxa de vitória, maior para menor"],
  "Win rate, low to high": ["Taux de victoire croissant", "Tasa de victoria, de menor a mayor", "Taxa de vitória, menor para maior"],
  "Search heroes": ["Rechercher un héros", "Buscar héroes", "Buscar heróis"], "Patch": ["Patch", "Parche", "Patch"], "changes": ["changements", "cambios", "mudanças"],
  "Rising": ["En hausse", "Subiendo", "Subindo"], "Falling": ["En baisse", "Bajando", "Caindo"],
  "Best maps": ["Meilleures cartes", "Mejores mapas", "Melhores mapas"], "Worst maps": ["Pires cartes", "Peores mapas", "Piores mapas"],
  "Strong into": ["Fort contre", "Fuerte contra", "Forte contra"], "Struggles into": ["En difficulté contre", "Sufre contra", "Sofre contra"],
  "Best duo partners": ["Meilleurs partenaires de duo", "Mejores compañeros de dúo", "Melhores parceiros de dupla"],
  "Win rate by rank": ["Taux de victoire par rang", "Tasa de victoria por rango", "Taxa de vitória por ranque"], "Abilities": ["Capacités", "Habilidades", "Habilidades"],
  "Play style": ["Style de jeu", "Estilo de juego", "Estilo de jogo"], "Key tools": ["Outils clés", "Herramientas clave", "Ferramentas-chave"],
  "New pool": ["Nouveau vivier", "Nuevo grupo", "Novo grupo"], "Rename current": ["Renommer", "Renombrar", "Renomear"], "Delete": ["Supprimer", "Eliminar", "Excluir"],
  "Select all": ["Tout sélectionner", "Seleccionar todo", "Selecionar tudo"], "Clear all": ["Tout effacer", "Borrar todo", "Limpar tudo"], "All heroes": ["Tous les héros", "Todos los héroes", "Todos os heróis"],
  "Click heroes to add or remove them. Pools are saved in this browser.": ["Cliquez sur des héros pour les ajouter ou les retirer. Les viviers sont enregistrés dans ce navigateur.", "Haz clic en los héroes para añadirlos o quitarlos. Los grupos se guardan en este navegador.", "Clique nos heróis para adicionar ou remover. Os grupos ficam salvos neste navegador."],
  "Upload screenshot": ["Importer une capture", "Subir captura", "Enviar captura"], "Fill in the teams by hand": ["Remplir les équipes à la main", "Rellenar los equipos a mano", "Preencher os times à mão"],
  "Rate my pick": ["Noter mon choix", "Evaluar mi pick", "Avaliar minha escolha"], "Post-match": ["Après-match", "Post-partida", "Pós-partida"], "review": ["analyse", "revisión", "análise"],
  "coverage": ["couverture", "cobertura", "cobertura"], "to add": ["à ajouter", "para añadir", "para adicionar"], "ban": ["ban", "bloqueo", "banimento"],
  "Nothing hard counters your whole pool. Nice!": ["Rien ne contre tout votre vivier. Bien joué !", "Nada counterea todo tu grupo. ¡Bien!", "Nada counter o seu grupo inteiro. Boa!"],
  // dialogs and misc
  "Close": ["Fermer", "Cerrar", "Fechar"], "Share": ["Partager", "Compartir", "Compartilhar"], "Skip": ["Passer", "Saltar", "Pular"],
  "Refresh": ["Actualiser", "Actualizar", "Atualizar"], "Later": ["Plus tard", "Más tarde", "Depois"],
  "A new version of Pickwise is ready.": ["Une nouvelle version de Pickwise est prête.", "Hay una nueva versión de Pickwise.", "Uma nova versão do Pickwise está pronta."],
  "Volume": ["Volume", "Volumen", "Volume"], "Language": ["Langue", "Idioma", "Idioma"], "Theme": ["Thème", "Tema", "Tema"], "Text size": ["Taille du texte", "Tamaño del texto", "Tamanho do texto"],
  "Dark": ["Sombre", "Oscuro", "Escuro"], "Light": ["Clair", "Claro", "Claro"], "Match my device": ["Comme mon appareil", "Como mi dispositivo", "Igual ao dispositivo"],
  "Normal": ["Normal", "Normal", "Normal"], "Large": ["Grand", "Grande", "Grande"], "Larger": ["Très grand", "Más grande", "Maior"],
  "High contrast": ["Contraste élevé", "Alto contraste", "Alto contraste"], "Share anonymous usage counts": ["Partager des statistiques d'usage anonymes", "Compartir recuentos de uso anónimos", "Compartilhar contagens de uso anônimas"],
  "Stronger text, borders and panels, and a dimmer background picture.": ["Texte, bordures et panneaux plus marqués, et une image de fond plus sombre.", "Texto, bordes y paneles más marcados, y una imagen de fondo más tenue.", "Texto, bordas e painéis mais fortes, e uma imagem de fundo mais apagada."],
  "Counts how often each mode is played, as a daily total. No account, name, device ID or IP address is stored.": ["Compte combien de fois chaque mode est joué, en total par jour. Aucun compte, nom, identifiant d'appareil ni adresse IP n'est enregistré.", "Cuenta cuántas veces se juega cada modo, como total diario. No se guarda cuenta, nombre, ID de dispositivo ni dirección IP.", "Conta quantas vezes cada modo é jogado, como total diário. Nenhuma conta, nome, ID de dispositivo ou endereço IP é salvo."],
  "Menus, buttons and headings are translated. Hero reasons and tips stay in English for now.": ["Les menus, boutons et titres sont traduits. Les explications et conseils restent en anglais pour l'instant.", "Los menús, botones y títulos están traducidos. Las explicaciones y consejos siguen en inglés por ahora.", "Menus, botões e títulos estão traduzidos. Explicações e dicas continuam em inglês por enquanto."],
  "You're offline. Using saved data.": ["Hors ligne. Données enregistrées utilisées.", "Sin conexión. Usando datos guardados.", "Sem conexão. Usando dados salvos."],
  "Back online.": ["De nouveau en ligne.", "De nuevo en línea.", "Conectado de novo."],
};
export const LANGS = [["en", "English"], ["fr", "Français"], ["es", "Español"], ["pt", "Português (Brasil)"]];
const IDX = { fr: 0, es: 1, pt: 2 };

export function startTranslating(lang) {
  const i = IDX[lang];
  if (i == null) return;
  document.documentElement.lang = lang === "pt" ? "pt-BR" : lang;
  const tr = (s) => { const k = s.trim(); const v = k && T[k]?.[i]; return v ? s.replace(k, v) : null; };
  const ATTRS = ["title", "aria-label", "placeholder", "label"];
  const walk = (root) => {
    if (root.nodeType === 3) { const v = tr(root.data); if (v) root.data = v; return; }
    if (root.nodeType !== 1 || root.closest?.("[data-no-i18n]")) return;
    for (const a of ATTRS) { const x = root.getAttribute?.(a); if (x) { const v = tr(x); if (v) root.setAttribute(a, v); } }
    const it = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    for (let n = it.nextNode(); n; n = it.nextNode()) {
      if (n.nodeType === 3) { const v = tr(n.data); if (v) n.data = v; }
      else for (const a of ATTRS) { const x = n.getAttribute(a); if (x) { const v = tr(x); if (v) n.setAttribute(a, v); } }
    }
  };
  walk(document.body);
  document.title = tr(document.title) || document.title;
  // New rounds, dialogs and lists are built on the fly, so translate whatever gets added.
  new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === "characterData") { const v = tr(m.target.data); if (v) m.target.data = v; }
      else for (const n of m.addedNodes) walk(n);
    }
  }).observe(document.body, { childList: true, subtree: true, characterData: true });
}
