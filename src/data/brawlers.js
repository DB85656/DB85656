// Une fiche par brawler. Tout est modifiable à la main.
//
//   hp     1 très fragile · 2 fragile · 3 moyen · 4 solide · 5 tank
//   range  1 mêlée · 2 courte · 3 moyenne · 4 longue · 5 très longue
//          `_` = calculé depuis les vrais chiffres (src/data/stats.js) ;
//          un chiffre = fixé à la main, quand le chiffre brut trompe
//          (fusil à dispersion, portée qui dépend d'une visée, robot de Meg…)
//   dmg    1 faible … 5 énorme (dégâts à sa portée utile)
//   tags   voir src/data/tags.js (gadgets, pouvoirs stars et hypercharge compris)
//   check  true = fiche écrite de mémoire ou d'après des guides, à vérifier en jeu
//
// b(nom, classe, hp, range, dmg, 'tags séparés par des espaces', note, check)

import { STATS } from './stats.js';

export const CLASSES = ['Dégâts', 'Tank', "Tireur d'élite", 'Artillerie', 'Contrôle', 'Assassin', 'Soutien'];

const toId = (name) => name.normalize('NFD').replace(/[^\w]/g, '').toLowerCase();

const _ = null;

/** Points de vie au niveau 1 → note de 1 à 5. */
export const gradeHp = (hp) => (hp <= 2800 ? 1 : hp <= 3400 ? 2 : hp <= 4400 ? 3 : hp <= 5400 ? 4 : 5);
/** Portée en cases → note de 1 à 5, calée sur les catégories du jeu (courte, normale, longue, très longue). */
export const gradeRange = (tiles) => (tiles < 4 ? 1 : tiles <= 5.5 ? 2 : tiles < 7 ? 3 : tiles <= 9 ? 4 : 5);

/** La note fixée à la main, sinon celle du vrai chiffre, sinon 3 tant que le chiffre n'a pas été récupéré. */
export const graded = (hand, real, grade) => hand ?? (real == null ? 3 : grade(real));

const b = (name, cls, hp, range, dmg, tags, note, check = false) => {
  const id = toId(name);
  const stats = STATS[id] ?? null;
  return {
    id, name, cls,
    hp: graded(hp, stats?.hp, gradeHp),
    range: graded(range, stats?.range, gradeRange),
    dmg,
    tags: tags.split(' ').filter(Boolean), note, check, stats,
  };
};

const D = 'Dégâts', T = 'Tank', M = "Tireur d'élite", A = 'Artillerie', C = 'Contrôle', S = 'Assassin', U = 'Soutien';

export const BRAWLERS = [
  // ——— Départ, Rare, Super rare
  b('Shelly', D, _, 2, 4, 'spread wallbreak knockback slow burst', 'Fusil à pompe en éventail. Super : repousse et casse les murs, ralentit avec son pouvoir star.'),
  b('Nita', D, _, _, 3, 'pierce summon stun', "Onde de choc qui traverse. Super : invoque un ours ; son gadget l'étourdit autour de lui."),
  b('Colt', D, _, _, 5, 'wallbreak safe', 'Longue rafale droite, très forte si tout touche. Super : rafale qui casse les murs.'),
  b('Bull', T, _, _, 5, 'spread dash wallbreak safe burst', 'Fusil à pompe dévastateur au contact. Super : charge qui casse les murs.'),
  b('Brock', M, _, _, 4, 'wallbreak area burst escape', 'Roquette à très longue portée. Super : pluie de roquettes qui casse les murs.'),
  b('El Primo', T, _, _, 4, 'dash wallbreak knockback', 'Coups de poing en mêlée. Super : saut qui repousse et casse les murs.'),
  b('Barley', A, _, _, 3, 'lob area slow', 'Bouteilles lancées par-dessus les murs, flaque qui reste au sol. Super : grande zone de feu.'),
  b('Poco', U, _, _, 2, 'heal pierce', "Large onde qui traverse. Super : soigne toute l'équipe à travers les murs."),
  b('Rosa', T, _, _, 4, 'shield pierce', 'Trois coups de poing rapides. Super : bouclier qui réduit fortement les dégâts.'),
  b('Jessie', C, _, _, 3, 'summon slow', "Orbe qui rebondit d'un ennemi à l'autre. Super : tourelle."),
  b('Dynamike', A, _, _, 4, 'lob wallbreak burst', 'Dynamite lancée par-dessus les murs. Super : gros baril qui casse les murs.'),
  b('Tick', A, _, _, 3, 'lob area summon', 'Mines lancées très loin qui restent au sol. Super : tête chercheuse.'),
  b('8-Bit', D, _, _, 5, 'summon safe', 'Rafale laser puissante, mais il se déplace lentement. Super : tourelle qui augmente les dégâts.'),
  b('Rico', D, _, _, 4, 'bounce pierce safe', 'Balles qui rebondissent sur les murs. Super : longue rafale qui traverse.'),
  b('Darryl', T, _, 2, 5, 'spread dash knockback shield safe burst', 'Double fusil au contact. Super : roulade qui se recharge seule.'),
  b('Penny', C, _, _, 3, 'summon area', 'Bourse qui éclabousse derrière la cible. Super : mortier qui tire par-dessus les murs.'),
  b('Carl', D, _, _, 3, 'pierce dash area', 'Pioche boomerang qui traverse. Super : tourbillon rapide.'),
  b('Jacky', T, _, _, 4, 'stun shield fast', "Marteau-piqueur qui frappe autour d'elle, à travers les murs. Super : attire les ennemis."),
  b('Gus', U, _, _, 3, 'shield heal', 'Ballon à longue portée qui laisse des esprits soignants. Super : bouclier pour un allié.'),

  // ——— Épique
  b('Bo', C, _, _, 3, 'area reveal wallbreak', 'Trois flèches explosives. Super : mines qui repoussent et cassent les murs. Voit dans les buissons.'),
  b('Emz', C, _, _, 3, 'pierce area slow knockback', 'Nuage de laque qui reste et traverse. Super : zone qui ralentit autour d’elle.'),
  b('Stu', S, _, _, 3, 'dash wallbreak fast selfheal', 'Deux tirs. Super : dash rechargé en une touche ; son gadget casse les murs.'),
  b('Piper', M, _, _, 5, 'burst escape', 'Tir de précision, plus fort de loin. Super : saut pour fuir en lâchant des grenades.'),
  b('Pam', U, _, _, 3, 'heal summon spread', 'Rafale de ferraille en balayage. Super : station de soins.'),
  b('Frank', T, _, 2, 4, 'stun wallbreak pierce', 'Coup de marteau lent en cône. Super : étourdit et casse les murs.'),
  b('Bibi', T, _, _, 4, 'knockback pierce fast', 'Batte en arc de cercle, repousse quand elle est chargée. Super : bulle rebondissante.'),
  b('Bea', M, _, _, 4, 'burst slow', 'Un tir sur deux est surchargé. Super : essaim qui ralentit.'),
  b('Nani', M, _, 5, 5, 'burst', 'Trois orbes qui convergent à longue portée. Super : Peep, drone explosif téléguidé.'),
  b('Edgar', S, _, _, 4, 'dash selfheal fast burst', 'Coups rapides qui le soignent. Super : saut qui se recharge seul.'),
  b('Griff', D, _, _, 4, 'spread pierce wallbreak burst', 'Pièces en éventail. Super : billets qui traversent et reviennent.'),
  b('Grom', A, _, _, 4, 'lob wallbreak burst reveal', 'Bombe lancée loin qui éclate en croix. Super : grosse bombe qui casse les murs.'),
  b('Bonnie', M, _, _, 4, 'dash burst', 'Canon à longue portée. Super : se propulse et passe en mêlée.'),
  b('Gale', C, _, _, 3, 'knockback stun slow spread', 'Mur de boules de neige. Super : bourrasque qui repousse toute une ligne.'),
  b('Colette', D, _, _, 4, 'tankbuster dash safe', 'Dégâts selon les PV restants de la cible. Super : aller-retour qui taxe les PV max.'),
  b('Belle', M, _, _, 3, '', "Tir qui rebondit d'un ennemi à l'autre. Super : marque une cible qui subit plus de dégâts."),
  b('Ash', T, _, _, 4, 'summon fast selfheal pierce', 'Coup de balai ; la rage le rend plus rapide et plus fort. Super : rats.'),
  b('Lola', D, _, _, 4, 'summon', 'Rafale droite. Super : double qui copie ses tirs.'),
  b('Sam', S, _, _, 4, 'dash selfheal fast pierce', 'Poings américains. Super : les lance, puis se téléporte dessus.'),
  b('Mandy', M, _, 5, 4, 'burst pierce', 'Bonbon à portée maximale quand elle est immobile. Super : rayon qui traverse toute la carte.'),
  b('Maisie', M, _, _, 4, 'knockback escape', 'Tir qui accélère. Super : onde de choc qui repousse autour d’elle.'),
  b('Hank', T, _, _, 4, 'selfheal burst spread', 'Bulle à charger, énorme quand elle est pleine. Super : torpilles dans toutes les directions.'),
  b('Pearl', D, _, _, 4, 'spread burst', 'Cookies en éventail, plus forts quand sa chaleur est haute. Super : vague de chaleur.'),
  b('Larry & Lawrie', A, _, _, 3, 'lob summon area', 'Tickets lancés qui explosent deux fois. Super : appelle Lawrie, son jumeau armé.'),
  b('Angelo', M, _, _, 5, 'burst escape area fast', "Flèche à charger. Vole au-dessus de l'eau. Super : zone de poison."),
  b('Berry', U, _, _, 2, 'lob area heal dash', 'Flaques de glace lancées : blessent les ennemis, soignent les alliés. Super : glissade.'),
  b('Shade', S, _, _, 4, 'dash burst fast pierce', 'Étreinte qui touche à travers les murs. Super : traverse les murs.'),
  b('Meeple', C, _, _, 3, 'area', 'Dé à tête chercheuse. Super : zone où les alliés tirent à travers les murs.'),
  b('Trunk', T, _, _, 4, 'dash area fast', 'Frappe en tournant et sème des fourmis qui le renforcent. Super : charge.'),
  b('Bolt', T, _, 1, 4, 'fast dash shield knockback wallbreak', "Roule sur les ennemis : plus il va vite, plus il fait mal. Super : surrégime, plus rapide et protégé, avec une traînée brûlante. Gadget : saut qui casse les murs."),

  // ——— Mythique
  b('Mortis', S, _, _, 3, 'dash selfheal fast pierce', 'Chaque attaque est un dash. Super : nuée de chauves-souris qui le soigne.'),
  b('Tara', D, _, _, 3, 'pierce stun reveal spread summon', 'Trois cartes qui traversent. Super : trou noir qui attire. Gadget : révèle tous les ennemis.'),
  b('Gene', C, _, 4, 2, 'heal knockback spread', 'Boule qui se divise. Super : main qui attire un ennemi vers son équipe.'),
  b('Max', U, _, _, 3, 'fast dash', "Rafale rapide, très mobile. Super : accélère toute l'équipe."),
  b('Mr. P', C, _, _, 3, 'summon', 'Valise qui rebondit par-dessus les obstacles. Super : base qui envoie des porteurs.'),
  b('Sprout', A, _, 4, 3, 'lob escape shield', 'Graine rebondissante lancée par-dessus les murs. Super : haie qui bloque un passage.'),
  b('Byron', U, _, _, 3, 'heal antiheal', 'Fléchette qui soigne les alliés ou empoisonne. Peut réduire les soins adverses.'),
  b('Squeak', C, _, _, 3, 'area', 'Bombe collante à retardement. Super : grosse bombe qui se divise.'),
  b('Lou', C, _, _, 2, 'stun slow area spread', 'Cônes de glace qui finissent par geler la cible. Super : zone glissante.'),
  b('Ruffs', U, _, _, 3, 'bounce wallbreak', 'Lasers qui rebondissent. Super : bonus de PV et dégâts pour un allié.'),
  b('Buzz', S, _, _, 4, 'dash stun burst reveal', "Super : grappin qui étourdit à l'arrivée, rechargé par la proximité des ennemis."),
  b('Fang', S, _, _, 4, 'dash burst stun', "Coup de pied, chaussure à distance. Super : s'enchaîne d'une cible à l'autre."),
  b('Eve', D, _, _, 3, 'summon escape', "Œufs à longue portée, flotte au-dessus de l'eau. Super : petits qui harcèlent."),
  b('Janet', M, _, _, 3, 'escape area', "Tir dont la portée grandit en visant. Super : s'envole, intouchable, et bombarde."),
  b('Otis', C, _, _, 3, 'stun', 'Trois gouttes de peinture. Super : réduit une cible au silence, elle ne peut plus attaquer.'),
  b('Buster', T, _, _, 3, 'shield spread pierce', "Cône de lumière. Super : écran qui bloque et renvoie les projectiles pour l'équipe."),
  b('Gray', U, _, _, 3, 'dash', "Tir fin et long. Super : portails pour toute l'équipe. Gadget : attire un ennemi."),
  b('R-T', D, _, _, 4, 'burst area', "Marque puis fait exploser la marque. Super : se sépare en deux et frappe autour de lui."),
  b('Willow', C, _, _, 3, 'lob stun escape', 'Lanterne lancée qui empoisonne. Super : prend le contrôle d’un ennemi.'),
  b('Doug', U, _, _, 2, 'heal pierce', "Frappe autour de lui : blesse les ennemis, soigne les alliés. Super : ressuscite un allié."),
  b('Chuck', C, _, _, 3, 'dash pierce safe', 'Vapeur qui traverse. Super : pose des poteaux et fonce de l’un à l’autre.'),
  b('Charlie', C, _, _, 3, 'stun summon', "Yo-yo aller-retour. Super : enferme un ennemi dans un cocon, hors du combat."),
  b('Mico', S, _, _, 4, 'dash burst fast', 'Attaque en sautant par-dessus les murs, intouchable en l’air. Super : grand saut.'),
  b('Melodie', S, _, _, 3, 'dash burst shield', 'Chaque touche ajoute une note qui tourne autour d’elle. Super : jusqu’à trois dashs.'),
  b('Lily', S, _, _, 4, 'dash invis burst', "Super : épine qui la téléporte sur la cible. Gadget : disparaît dans le monde des ombres."),
  b('Clancy', D, _, _, 4, 'spread burst escape', 'Monte en puissance en trois paliers. Faible au début, énorme au palier 3.'),
  b('Moe', D, _, _, 4, 'dash burst', 'Pierre qui se divise. Super : creuse sous terre, ressort avec une foreuse de mêlée.'),
  b('Juju', A, _, _, 3, 'lob summon', 'Sort lancé par-dessus les murs, bonus selon le terrain. Super : poupée Gris-Gris.'),
  b('Ollie', T, _, _, 3, 'dash stun', 'Onde sonore. Super : dash qui hypnotise les ennemis et les force à venir vers lui.'),
  b('Lumi', D, _, _, 4, 'burst stun pierce', 'Deux étoiles du matin à lancer puis rappeler. Super : ondes qui enracinent.'),
  b('Finx', C, _, _, 3, 'spread area escape', 'Trois projectiles. Super : zone qui ralentit les tirs ennemis et accélère ceux des alliés.'),
  b('Jae-Yong', U, _, _, 2, 'heal fast', "Alterne deux modes : accélère l'équipe ou la soigne."),
  b('Alli', S, _, _, 4, 'dash burst fast', 'Bondit sur sa proie, plus dangereuse contre les cibles blessées.'),
  b('Mina', D, _, _, 4, 'dash burst knockback', 'Enchaînements de capoeira qui la déplacent. Super : tornade qui projette.'),
  b('Ziggy', C, _, _, 3, 'lob area', 'Éclairs qui tombent où il vise, par-dessus les murs. Super : orage.'),
  b('Gigi', S, _, _, 4, 'dash burst area invis', "Tourne sur elle-même en frappant tout autour, solide pour une assassin. Super chargé en frôlant les tirs : se téléporte sur une cible. Gadget : tente qui rend l'équipe invisible."),
  b('Glowy', U, _, _, 2, 'heal area stun slow', "Ex-Glowbert. Rayon à longue portée qui soigne les alliés et blesse les ennemis. Super : cône qui effraie — les ennemis fuient, ralentis, sans pouvoir attaquer."),
  b('Najia', D, _, _, 3, 'area summon escape knockback', "Jarre dirigeable qui empoisonne. Super : trois jarres dont les serpents poursuivent les ennemis. Gadget : se cache dans un vase qui repousse en se brisant."),
  b('Damian', T, _, _, 4, 'knockback dash area stun', "Coups à charger qui repoussent puis explosent. Super rechargé par les dégâts subis : bond par-dessus les murs, puis arène qui enferme les ennemis."),
  b('Starr Nova', S, _, _, 4, 'pierce dash fast selfheal burst', 'Étincelles qui traversent. Super : dash puis forme héroïne, rapide, à l’épée large qui la soigne.'),
  b('Wendy', U, _, _, 2, 'shield escape slow antiheal', "Souffle à longue portée qui blesse, protège les alliés et recharge son bouclier ; marche sur l'eau. Super : éolienne qui absorbe une partie des dégâts de l'équipe."),
  b('Cosmo', C, _, _, 3, 'knockback reveal', "Trois planètes en orbite, plus fortes de loin. Super : trou noir sur un ennemi, vers lequel les tirs de toute l’équipe se dirigent. Gadgets : repousse, ou révèle une zone."),
  b('Vince', D, _, _, 4, 'area selfheal', "Tasses de café à longue portée, sur une seule cible. Ramasse des chenilles : son super fragilise les ennemis face à ses tirs, d’autant plus qu’il a de papillons."),
  b('Rey', M, _, _, 4, 'burst knockback slow', "Viser un ennemi fait monter une marque et ses dégâts. Super : marque tous les ennemis proches, se protège et leur tire dessus. Lié à Ruby : se soigne près d'elle."),
  b('Ruby', D, _, _, 4, 'area tankbuster knockback burst', "Deux cartes en hélice, bonus si les deux touchent. Super : zone qui cloue au sol et blesse selon les PV max, redoutable contre les tanks. Liée à Rey."),

  // ——— Légendaire et au-delà
  b('Spike', D, _, _, 4, 'slow area spread burst', 'Cactus qui éclate en épines. Super : zone qui ralentit et blesse.'),
  b('Crow', S, _, _, 2, 'antiheal dash fast slow reveal spread', 'Dagues empoisonnées : le poison révèle et gêne les soins. Super : saut.'),
  b('Leon', S, _, 4, 4, 'invis burst fast spread', 'Lames bien plus fortes de près. Super : invisibilité.'),
  b('Sandy', C, _, _, 3, 'invis pierce area', "Sable large qui traverse. Super : tempête qui cache toute l'équipe."),
  b('Amber', C, _, _, 4, 'pierce area', 'Jet de flammes continu qui traverse. Super : huile à enflammer.'),
  b('Meg', T, 4, _, 4, 'spread shield', 'Fragile à pied. Super : monte dans un robot solide qui frappe fort.'),
  b('Surge', D, _, _, 4, 'dash knockback burst', 'Tir qui se divise. Super : saut qui repousse et l’améliore (vitesse, portée).'),
  b('Chester', D, _, _, 4, 'burst', 'Clochettes en nombre croissant. Super tiré au hasard parmi cinq (étourdir, poison, soin…).'),
  b('Cordelius', S, _, _, 4, 'stun dash burst', 'Champignons. Super : emmène un ennemi dans le monde des ombres, seul contre lui.'),
  b('Kit', U, _, _, 3, 'dash stun heal burst', "Super : saute sur un ennemi et l'étourdit, ou sur un allié pour le soigner."),
  b('Draco', T, _, _, 4, 'pierce shield fast', 'Lance plus forte à la pointe. Super : dragon qui crache du feu, plus rapide et résistant.'),
  b('Kenji', S, _, _, 4, 'dash selfheal burst pierce', 'Alterne dash et large coup de sabre, se soigne en touchant. Super : entailles à distance.'),
  b('Kaze', S, _, _, 4, 'dash burst fast area', 'Deux formes, geisha et ninja, chacune avec son attaque et son super.'),
  b('Pierce', M, _, _, 4, 'burst pierce slow', "Tirs à très longue portée, recharge très lente. Ses douilles tombées déclenchent un tir automatique à travers les murs. Super : marque une zone puis tire des projectiles à tête chercheuse."),
  b('Sirius', C, _, _, 3, 'summon lob area slow', "Deux projectiles à la fois, dont une bombe. Ses touches capturent l'ombre des brawlers touchés ; son super les invoque."),
  b('Nori', S, _, _, 4, 'dash burst stun selfheal', 'Canne à pêche : entaille de près, ou lancer chargé qui le tire vers un mur ou un ennemi. Super nourri par ses poissons. Gadget : filet qui enracine.'),
  b('Thunder Frogs', A, _, _, 4, 'lob area dash selfheal slow', "Lance deux grenouilles : un triangle électrique entre les trois, plus fort sur les bords. Super : fusionnent et font jusqu'à trois bonds."),
];

export const BY_ID = new Map(BRAWLERS.map((x) => [x.id, x]));
