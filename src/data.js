// O mundo: locais, zonas, adversários e missões. Só dados, sem regras.
export const PLACES = {
  armeiro: { name: "Armeiro", icon: "Crosshair", scene: "produtos", npc: "Rute", line: "Se partires, pagas. Se vencer o turno, voltas cá.", hint: "Comprar e vender" },
  clinica: { name: "Clínica", icon: "Heart", scene: "servicos", npc: "Dr. Maré", line: "Senta-te. Isto dói menos do que parece.", hint: "Curar e comprar estimulantes" },
  impressora: { name: "Impressora", icon: "Printer", scene: "stock", npc: "Isa", line: "Traz-me sucata e eu devolvo-te metal a sério.", hint: "Fabricar e calibrar" },
  terminal: { name: "Terminal", icon: "Terminal", scene: "definicoes", npc: "NODO-4", line: "Quatro dígitos entre ti e os créditos. Pensa antes de escrever.", hint: "Decifrar códigos" },
  bot: { name: "Bot de carga", icon: "Package", scene: "entregas", npc: "BOT-12", line: "Continuo a carregar enquanto não estás. Não me esqueças.", hint: "Rende com o jogo fechado" },
};

export const ZONES = {
  armazem: { name: "Armazém 7", lvl: 1, size: 13, foes: 5, crates: 4, scene: "encomendas", text: "Contentores abandonados e vigias que ninguém desligou.", kinds: ["drone", "vigia"], guard: "vigia" },
  tuneis: { name: "Túneis de Dados", lvl: 3, size: 15, foes: 6, crates: 5, scene: "fornecedores", text: "Cabos, água e sombras que aprendem contigo.", kinds: ["drone", "sombra", "vigia"], guard: "sombra" },
  torre: { name: "Torre do Guindaste", lvl: 5, size: 15, foes: 7, crates: 5, scene: "compras", text: "O Contramestre controla o porto daqui de cima.", kinds: ["sombra", "estivador", "vigia"], guard: "contramestre" },
};

// k multiplica vida e ataque; armor é por nível; kit é o ciclo de intenções.
export const FOES = {
  drone: { name: "Drone de patrulha", hp: .8, atk: .8, armor: .2, kit: ["attack", "attack", "drain"] },
  vigia: { name: "Vigia blindado", hp: 1, atk: 1, armor: .7, kit: ["attack", "shield", "charge"] },
  sombra: { name: "Sombra", hp: .95, atk: 1.05, armor: .3, kit: ["drain", "attack", "charge"], repair: true },
  estivador: { name: "Estivador mecânico", hp: 1.3, atk: 1.1, armor: .9, kit: ["charge", "attack", "shield"] },
  contramestre: { name: "Contramestre", hp: 2, atk: 1.15, armor: .8, kit: ["attack", "charge", "drain", "shield"], repair: true },
};

export const SLOTS = {
  arma: { name: "Arma principal", icon: "Crosshair", stat: "atk", bases: ["Pistola de rebites", "Carabina de doca", "Lança-pregos"] },
  especial: { name: "Arma especial", icon: "Zap", stat: "spc", bases: ["Arpão de impulso", "Bobina de choque", "Canhão de sinal"] },
  casaco: { name: "Proteção", icon: "Shirt", stat: "def", bases: ["Impermeável reforçado", "Colete de carga", "Casaco de lastro"] },
  implante: { name: "Implante", icon: "Cpu", stat: "hp", bases: ["Pulmão de maré", "Pulso sintético", "Coluna de aço"] },
};
export const RARITY = [
  { name: "Comum", tone: "neutral", mult: 1 },
  { name: "Raro", tone: "amber", mult: 1.22 },
  { name: "Épico", tone: "red", mult: 1.5 },
];
export const STATS = { atk: "Dano", spc: "Especial", def: "Proteção", hp: "Vida" };
export const ATTRS = {
  pontaria: { name: "Pontaria", text: "+1 de dano e +2 de especial" },
  blindagem: { name: "Blindagem", text: "+2 de proteção" },
  vigor: { name: "Vigor", text: "+8 de vida máxima" },
  qi: { name: "QI", text: "+1 tentativa no Terminal e +10% de experiência" },
};

export const QUESTS = [
  { name: "Primeiro turno", text: "Abre uma caixa no Armazém 7.", stat: "crates", goal: 1, xp: 15, cr: 30, go: "mapa" },
  { name: "Limpar a doca", text: "Vence 3 combates.", stat: "kills", goal: 3, xp: 25, cr: 40, go: "mapa" },
  { name: "Mãos melhores", text: "Equipa um item novo.", stat: "equips", goal: 1, xp: 15, cr: 30, go: "inventario" },
  { name: "Cabeça fria", text: "Decifra um código no Terminal.", stat: "hacks", goal: 1, xp: 35, cr: 60, go: "terminal" },
  { name: "Feito em casa", text: "Fabrica ou calibra uma peça na Impressora.", stat: "crafts", goal: 1, xp: 25, cr: 40, go: "impressora" },
  { name: "Fundo dos túneis", text: "Conclui os Túneis de Dados.", stat: "clear_tuneis", goal: 1, xp: 80, cr: 150, go: "mapa" },
  { name: "Devolver o porto", text: "Derrota o Contramestre na Torre do Guindaste.", stat: "clear_torre", goal: 1, xp: 200, cr: 400, go: "mapa" },
];
