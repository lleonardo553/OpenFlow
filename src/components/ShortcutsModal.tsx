import React from 'react';
import { Keyboard, X } from 'lucide-react';

interface ShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const SHORTCUT_GROUPS: {
  title: string;
  items: { keys: string[]; action: string }[];
}[] = [
  {
    title: 'Corte & Edição (Padrão CapCut PC)',
    items: [
      { keys: ['Ctrl', 'B'], action: 'Dividir / Recortar clipe na agulha (ou tecla S)' },
      { keys: ['Ctrl', 'Shift', 'B'], action: 'Dividir TODAS as camadas na agulha' },
      { keys: ['Q'], action: 'Recortar início do clipe até a agulha (Trim Left)' },
      { keys: ['W'], action: 'Recortar final do clipe até a agulha (Trim Right)' },
      { keys: ['A'], action: 'Ferramenta Selecionar (Mover / Ajustar)' },
      { keys: ['B'], action: 'Ferramenta Lâmina / Cortar (clique no clipe para dividir)' },
      { keys: ['V'], action: 'Ativar / Desativar visibilidade do clipe selecionado' },
      { keys: ['Delete'], action: 'Excluir clipe selecionado (ou Backspace)' },
      { keys: ['Ctrl', 'C'], action: 'Copiar clipe selecionado' },
      { keys: ['Ctrl', 'V'], action: 'Colar clipe na posição da agulha' },
      { keys: ['Ctrl', 'D'], action: 'Duplicar clipe selecionado' },
    ],
  },
  {
    title: 'Reprodução & Navegação',
    items: [
      { keys: ['Espaço'], action: 'Reproduzir / Pausar' },
      { keys: ['J'], action: 'Retroceder rápido (-2s)' },
      { keys: ['K'], action: 'Pausar reprodução (ou adicionar Keyframe se pausado)' },
      { keys: ['L'], action: 'Avançar rápido (+2s)' },
      { keys: ['←', '→'], action: 'Voltar / Avançar 1 quadro' },
      { keys: ['Shift', '←', '→'], action: 'Voltar / Avançar 10 quadros' },
      { keys: ['↑', '↓'], action: 'Saltar para o corte anterior / próximo corte' },
      { keys: ['Home', 'End'], action: 'Ir para o início / final do projeto' },
    ],
  },
  {
    title: 'Timeline, Keyframes & Marcadores',
    items: [
      { keys: ['Shift', 'K'], action: 'Adicionar Keyframe na posição atual' },
      { keys: ['M'], action: 'Adicionar Marcador na timeline' },
      { keys: ['N'], action: 'Ligar / Desligar Ímã (Alinhamento Magnético)' },
      { keys: ['Ctrl', '+'], action: 'Aumentar Zoom da Timeline' },
      { keys: ['Ctrl', '-'], action: 'Reduzir Zoom da Timeline' },
      { keys: ['Shift', 'Z'], action: 'Ajustar Timeline inteira na tela (Zoom to Fit)' },
    ],
  },
  {
    title: 'Projeto & Sistema',
    items: [
      { keys: ['Ctrl', 'N'], action: 'Novo Projeto / Templates do Editor' },
      { keys: ['Ctrl', 'I'], action: 'Importar arquivos (MP4, MOV, WebM, MP3, WAV)' },
      { keys: ['Ctrl', 'E'], action: 'Exportar Vídeo (140p até 4K · 120 FPS)' },
      { keys: ['Ctrl', 'K'], action: 'Localizar arquivos, camadas e clipes' },
      { keys: ['Ctrl', 'Z'], action: 'Desfazer' },
      { keys: ['Ctrl', 'Shift', 'Z'], action: 'Refazer (ou Ctrl+Y)' },
      { keys: ['?'], action: 'Abrir este guia de atalhos do CapCut' },
    ],
  },
];

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl rounded-2xl border border-white/12 bg-[#12151f] shadow-2xl overflow-hidden flex flex-col max-h-[86vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-white/10 bg-[#0e111a] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-cyan-500/20 text-cyan-400 flex items-center justify-center">
              <Keyboard className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">
                Atalhos de Teclado — Padrão CapCut PC
              </h2>
              <p className="text-[11px] text-zinc-400">
                Todos os atalhos abaixo já funcionam diretamente no OpenFlow v1.0
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 md:grid-cols-2 gap-5">
          {SHORTCUT_GROUPS.map((group) => (
            <div
              key={group.title}
              className="rounded-xl bg-[#171b26] border border-white/8 p-4 space-y-2.5"
            >
              <h3 className="text-xs font-bold text-cyan-300 uppercase tracking-wider">
                {group.title}
              </h3>
              <div className="space-y-1.5">
                {group.items.map((item) => (
                  <div
                    key={item.action}
                    className="flex items-center justify-between gap-2 text-[11px] py-1 border-b border-white/5 last:border-0"
                  >
                    <span className="text-zinc-300">{item.action}</span>
                    <div className="flex items-center gap-1 shrink-0">
                      {item.keys.map((k) => (
                        <kbd
                          key={k}
                          className="px-1.5 py-0.5 rounded bg-[#0c0e14] border border-white/15 text-[10px] font-mono font-bold text-cyan-200"
                        >
                          {k}
                        </kbd>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="px-6 py-3 border-t border-white/10 bg-[#0e111a] flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-black font-bold text-xs transition cursor-pointer"
          >
            Entendi
          </button>
        </div>
      </div>
    </div>
  );
};
