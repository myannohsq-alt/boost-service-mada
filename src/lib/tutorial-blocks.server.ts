// Les 3 blocs principaux ont une vraie vidéo + les étapes en Malagasy.
export const BLOCKS: Array<{ match: string[]; video: string; steps: string[] }> = [
  {
    match: ["depot", "dépôt", "deposit", "recharge"],
    video: "depot",
    steps: [
      "Tsindrio RECHARGE ao amin'ny menu.",
      "Safidio ny montant tianao averina.",
      "Safidio MVola (034 65 466 00) dia ampidiro ny laharana sy ny référence.",
      "Tsindrio VALIDER dia andraso ny fankatoavana.",
    ],
  },
  {
    match: ["suiv", "mes commandes", "statut"],
    video: "suivi",
    steps: [
      "Midira ao amin'ny Mes commandes.",
      "Jereo ny statut : En cours 🟡 na Terminé 🟢.",
    ],
  },
  {
    match: ["commander"],
    video: "commande",
    steps: [
      "Safidio ny service tianao.",
      "Ampidiro ny rohy (lien) sy ny isa (quantité).",
      "Tsindrio COMMANDER — ny hafatra ao amin'ny groupe dia 1 Ar / hafatra.",
    ],
  },
  {
    match: ["créer un compte", "creer un compte", "inscrire"],
    video: "compte",
    steps: [
      "Tsindrio HISORATRA ANARANA (Inscription).",
      "Fenoy ny anarana, ny mailaka ary ny tenimiafina.",
      "Tsindrio Hiditra dia lasa Services avy hatrany.",
    ],
  },
];

