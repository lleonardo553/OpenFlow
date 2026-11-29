# OpenFlow v1.0 — Editor de Vídeo para PC (Estilo CapCut)

Editor de vídeo desktop-style completo construído com React, TypeScript, Tailwind CSS, Canvas 2D / Web Audio API e suporte a empacotamento desktop com Electron.

## Principais Recursos (v1.0)

- **Importação de Mídia**: Suporte a `MP4`, `MOV`, `WebM`, `MP3`, `WAV` e imagens (`PNG`, `JPG`, `WebP`, `GIF`), com geração de miniaturas e forma de onda de áudio.
- **Até 30 Camadas Simultâneas**: Camadas de vídeo, áudio, sobreposições, textos, emojis, legendas automáticas e camadas de efeito com reordenação Z-Order, bloqueio, visibilidade e silenciamento.
- **Recortar & Editar**: Divisão precisa na agulha (`S` ou `Ctrl+B`), recorte pelas bordas dos clipes, recorte de quadro (Crop), espelhamento e controle de velocidade (`0.25x` a `4.0x`).
- **Chroma Key Avançado**: Remoção de fundo em espaço YCbCr com conta-gotas direto no vídeo, presets (Verde Estúdio, Verde Neon, Azul Chroma), intensidade/similaridade, suavidade de borda (feather), remoção de reflexo (despill), contração de borda e inversão de máscara.
- **Animações de Entrada, Saída e Objetos**: Fade In/Out, Sacudir (Shake), Deslizar (4 direções), Girar (Spin), Zoom, Elástico (Bounce), Pop, Virar 3D (Flip), Flutuar, Pulsar, Pêndulo e Batida.
- **Keyframes (`◆`)**: Animáveis por propriedade (Posição X/Y, Escala, Rotação, Opacidade e Volume) com curvas de suavização (`Linear`, `Ease In`, `Ease Out`, `Ease In-Out`) e visualização interativa diretamente na timeline.
- **Legendas Automáticas**: Captura de voz ao vivo via microfone (Web Speech API), detecção automática por picos de áudio e gerador sincronizado por roteiro.
- **Emojis, Stickers, Textos e Efeitos**: Glitch RGB, VHS Retrô, Vinheta, Brilho Neon, Desfoque, Preto & Branco Noir, Sépia, Pixelado e correção de cor.
- **Localizar Arquivos e Camadas**: Busca rápida global (`Ctrl+K`) + filtros inline na biblioteca de mídia e na timeline.
- **Qualidade & Exportação**: De **140p até 4K (2160p)**, **24 até 120 FPS**, suporte a projetos e exportação de **até 3 horas (`03:00:00`)**.
- **Modo Desempenho vs Modo Normal (Detecção Automática na 1ª Entrada)**:
  - Ao abrir pela primeira vez, o OpenFlow analisa CPU, RAM, GPU WebGL e executa um benchmark de renderização para escolher automaticamente o melhor modo.
  - **Modo Desempenho**: Reduz a resolução da visualização **apenas durante a edição** (nunca altera a qualidade da exportação final).
  - **Modo Normal**: Mantém o padrão de fábrica em resolução nativa total.
  - Controle manual extra de qualidade de prévia (`140p` até `Original 100%`) diretamente no player.

## Como Executar (Sem Baixar / Instalar Nada!)

- **Direto no navegador / GitHub Pages:** o arquivo `index.html` na raiz já está 100% compilado em arquivo único (JS + CSS embutidos) — basta abrir diretamente no navegador ou via GitHub Pages sem precisar de Node.js nem `npm install`!
- **Para desenvolvimento (`src/`):**

```bash
npm install
npm run dev
```

Para recompilar o `index.html` autocontido:

```bash
npm run build
```

## Atalhos de Teclado

- `Espaço` — Reproduzir / Pausar
- `S` ou `Ctrl+B` — Recortar / Dividir clipe na agulha
- `K` — Adicionar Keyframe na posição atual
- `Ctrl+K` — Localizar arquivos, camadas e clipes
- `Ctrl+D` — Duplicar clipe selecionado
- `Delete` — Excluir clipe selecionado
- `Ctrl+Z` / `Ctrl+Y` — Desfazer / Refazer
- `←` / `→` — Voltar / Avançar 1 quadro
