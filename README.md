# Cais Zero

RPG de texto num porto cyberpunk, para um jogador. A estrutura inspira-se no CyberCode Online; o aspeto é o do Cais/WoobzY: moldura de grafite, folha clara, vermelho para agir e amarelo para sinalizar. Não usa imagens: vive de letra, números e sangue desenhado em código.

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

## O sangue

Assenta nas arestas dos painéis e escorre, mas nunca passa por cima de texto ou botões: cada gota mede o espaço livre antes de cair. Quanto menos vida tens, mais há na página; a Clínica limpa-o. Nas zonas fica marcado onde foste ferido. Desliga-se em Perfil, Opções.

## Código

| Ficheiro | O que faz |
| --- | --- |
| `src/data.js` | Locais, zonas, adversários e missões |
| `src/combat.js` | Regras do combate, decisões do adversário e conselheiro |
| `src/dungeon.js` | Geração de zonas, visão, perseguição e rotas |
| `src/puzzle.js` | Terminal |
| `src/game.js` | Estado, equipamento, economia e missões |
| `src/sangue.js` | Desenho e colocação do sangue |
| `src/main.js` | Interface |
| `styles/tokens.css` | Cores, letra e medidas copiadas do Cais |

Licenças das letras em `assets/`.
