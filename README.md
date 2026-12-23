# Cais Zero

RPG de texto num porto cyberpunk, para um jogador. A estrutura inspira-se no CyberCode Online; a letra e o rigor são os do Cais/WoobzY, levados para uma noite de cinema. Não usa imagens: vive de letra, números e luz.

## Jogar

```sh
npm start   # abre http://localhost:5173 (usa python3, sem instalar nada)
npm test    # regras e partidas completas simuladas (Node 22)
```

Não há compilação nem dependências. Também funciona no GitHub Pages, a partir da raiz do ramo.

## O ciclo

1. **Cais Central**: Armeiro, Clínica, Impressora, Terminal e Bot de carga.
2. **Zonas**: mapas em caracteres gerados por semente. Vence o guardião, fica com o cartão e chega à saída. Se caíres, perdes o saque da incursão.
3. **Combate**: sem sorte. O adversário anuncia a ação seguinte e reage ao que fazes. «Sugerir jogada» simula os turnos seguintes e explica o resultado.
4. **Terminal**: dedução de um código de quatro dígitos.

O jogo fica guardado no navegador.

## A luz

Cada ecrã é um plano às escuras com um só projetor, no nevoeiro e na chuva, desenhado em tempo real (WebGL). A luz diz sempre alguma coisa:

- **Cor:** vermelho atinge-te, âmbar é o que vem a seguir ou o que podes interromper, aço frio está quieto.
- **Altura:** a que a luz chega em cada zona é a vida com que acabarias contra o guardião. Nos combates recua com a vida do adversário.
- **Falhas:** abaixo de 40% de vida, começa a tremer.
- **Lanterna:** nas zonas só vês o que tens em linha de vista. As casas riscadas a vermelho estão vigiadas.

Sem WebGL fica um fundo escuro fixo. Com «reduzir movimento» ligado, a cena fica parada.

## Código

| Ficheiro | O que faz |
| --- | --- |
| `src/data.js` | Locais, zonas, adversários e missões |
| `src/combat.js` | Regras do combate, decisões do adversário e conselheiro |
| `src/dungeon.js` | Geração de zonas, visão, perseguição e rotas |
| `src/puzzle.js` | Terminal |
| `src/game.js` | Estado, equipamento, economia e missões |
| `src/cena.js` | Luz, nevoeiro e chuva |
| `src/main.js` | Interface |
| `styles/tokens.css` | Cores, letra e medidas copiadas do Cais |

Licenças das letras em `assets/`.
