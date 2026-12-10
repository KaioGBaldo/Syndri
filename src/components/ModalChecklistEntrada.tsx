'use client';

import { useState, useMemo } from 'react';
import {
  X,
  Power,
  PowerOff,
  CheckCircle2,
  Smartphone,
  Gamepad2,
  Laptop,
  Wrench,
  ArrowRight,
  ArrowLeft,
} from 'lucide-react';

export type CategoriaChecklist = 'MOBILE' | 'CONSOLE' | 'COMPUTADOR' | 'OUTRO';

export interface DadosChecklistCompleto {
  aparelho_liga: boolean;
  categoria_detectada: CategoriaChecklist;
  testes_funcionais: Record<string, string>;
  pelicula_trincada: boolean;
  tela_trincada: boolean;
  marcas_carcaca: boolean;
  sinais_umidade: boolean;
  acessorios: string | null;
}

interface ModalChecklistEntradaProps {
  tipoEquipamento: string;
  marcaModelo: string;
  dadosIniciais?: DadosChecklistCompleto | null;
  onClose: () => void;
  onConcluir: (dados: DadosChecklistCompleto) => void;
}

const TESTES_MOBILE = [
  { chave: 'camera', label: 'Câmeras (Frontal / Traseira)' },
  { chave: 'autofalante', label: 'Alto-falante / Auricular' },
  { chave: 'touch', label: 'Touchscreen' },
  { chave: 'fone', label: 'Conector de Fone (P2 / Adaptador)' },
  { chave: 'conector', label: 'Conector de Carga' },
  { chave: 'botoes', label: 'Botões Físicos (Power / Volume)' },
  { chave: 'flash', label: 'Flash / Lanterna' },
  { chave: 'bluetooth', label: 'Bluetooth' },
  { chave: 'wifi', label: 'Wi-Fi' },
  { chave: 'dados_moveis', label: 'Dados Móveis / Sinal Chip' },
  { chave: 'microfone', label: 'Microfone' },
  { chave: 'sensor_proximidade', label: 'Sensor de Proximidade' },
];

const TESTES_COMPUTADOR = [
  { chave: 'teclado_touchpad', label: 'Teclado e Touchpad' },
  { chave: 'portas_usb_hdmi', label: 'Portas USB / HDMI / Rede' },
  { chave: 'wifi_bluetooth', label: 'Wi-Fi e Bluetooth' },
  { chave: 'webcam_mic_som', label: 'Webcam, Microfone e Áudio' },
  { chave: 'bateria_carregador', label: 'Bateria e Carregamento' },
  { chave: 'dobradicas_carcaca', label: 'Dobradiças e Estrutura' },
  { chave: 'coolers_temperatura', label: 'Coolers / Ruído / Temperatura' },
];

const TESTES_OUTRO = [
  { chave: 'funcionamento_geral', label: 'Ligamento / Sinal de Vídeo' },
  { chave: 'conectores_cabos', label: 'Conectores de Energia e Dados' },
  { chave: 'botoes_comandos', label: 'Botões / Controles' },
];

function detectarCategoria(tipo: string, modelo: string): CategoriaChecklist {
  const texto = `${tipo} ${modelo}`.toLowerCase();

  if (
    /smartphone|celular|iphone|android|xiaomi|redmi|poco|samsung|galaxy|motorola|moto|ipad|tablet|tab/.test(
      texto
    )
  ) {
    return 'MOBILE';
  }

  if (
    /console|videogame|playstation|ps4|ps5|ps3|xbox|nintendo|switch|steam deck/.test(
      texto
    )
  ) {
    return 'CONSOLE';
  }

  if (
    /notebook|laptop|macbook|computador|pc|desktop|placa de v[ií]deo|gpu|monitor/.test(
      texto
    )
  ) {
    return 'COMPUTADOR';
  }

  return 'OUTRO';
}

export function ModalChecklistEntrada({
  tipoEquipamento,
  marcaModelo,
  dadosIniciais,
  onClose,
  onConcluir,
}: ModalChecklistEntradaProps) {
  const categoria = useMemo(
    () => detectarCategoria(tipoEquipamento, marcaModelo),
    [tipoEquipamento, marcaModelo]
  );

  // Etapa interna do Wizard: 1 = Liga/Não Liga | 2 = Testes Específicos | 3 = Estado Físico & Acessórios
  const [etapa, setEtapa] = useState<1 | 2 | 3>(1);

  const [testes, setTestes] = useState<Record<string, string>>(
    dadosIniciais?.testes_funcionais || {}
  );

  // Estados específicos de Console
  const [tipoMidiaConsole, setTipoMidiaConsole] = useState<'DISCO' | 'DIGITAL'>(
    (dadosIniciais?.testes_funcionais?.tipo_console as 'DISCO' | 'DIGITAL') || 'DISCO'
  );
  const [leituraCd, setLeituraCd] = useState<string>(
    dadosIniciais?.testes_funcionais?.leitura_disco || 'OK'
  );
  const [internetConsole, setInternetConsole] = useState<string>(
    dadosIniciais?.testes_funcionais?.conexao_internet || 'OK'
  );
  const [desbloqueadoConsole, setDesbloqueadoConsole] = useState<string>(
    dadosIniciais?.testes_funcionais?.desbloqueado || 'NAO'
  );
  const [preventivaConsole, setPreventivaConsole] = useState<string>(
    dadosIniciais?.testes_funcionais?.preventiva_recente || 'NAO'
  );
  const [hdmiControlesConsole, setHdmiControlesConsole] = useState<string>(
    dadosIniciais?.testes_funcionais?.hdmi_controles || 'OK'
  );

  // Estado Físico e Acessórios (Etapa 3)
  const [peliculaTrincada, setPeliculaTrincada] = useState(
    dadosIniciais?.pelicula_trincada ?? false
  );
  const [telaTrincada, setTelaTrincada] = useState(
    dadosIniciais?.tela_trincada ?? false
  );
  const [marcasCarcaca, setMarcasCarcaca] = useState(
    dadosIniciais?.marcas_carcaca ?? false
  );
  const [sinaisUmidade, setSinaisUmidade] = useState(
    dadosIniciais?.sinais_umidade ?? false
  );
  const [acessorios, setAcessorios] = useState(dadosIniciais?.acessorios || '');

  // Ação imediata ao responder "NÃO LIGA"
  function handleNaoLiga() {
    onConcluir({
      aparelho_liga: false,
      categoria_detectada: categoria,
      testes_funcionais: {},
      pelicula_trincada: false,
      tela_trincada: false,
      marcas_carcaca: false,
      sinais_umidade: false,
      acessorios: null,
    });
  }

  function marcarTodosComoOK(lista: { chave: string }[]) {
    const atualizado: Record<string, string> = { ...testes };
    lista.forEach((item) => {
      atualizado[item.chave] = 'OK';
    });
    setTestes(atualizado);
  }

  function finalizarChecklistCompleto() {
    let testesFinais: Record<string, string> = { ...testes };

    if (categoria === 'CONSOLE') {
      testesFinais = {
        tipo_console: tipoMidiaConsole,
        leitura_disco: tipoMidiaConsole === 'DISCO' ? leituraCd : 'NAO_APLICA_DIGITAL',
        conexao_internet: internetConsole,
        desbloqueado: desbloqueadoConsole,
        preventiva_recente: preventivaConsole,
        hdmi_controles: hdmiControlesConsole,
      };
    }

    onConcluir({
      aparelho_liga: true,
      categoria_detectada: categoria,
      testes_funcionais: testesFinais,
      pelicula_trincada: peliculaTrincada,
      tela_trincada: telaTrincada,
      marcas_carcaca: marcasCarcaca,
      sinais_umidade: sinaisUmidade,
      acessorios: acessorios.trim() || null,
    });
  }

  const listaTestesPadrao =
    categoria === 'MOBILE'
      ? TESTES_MOBILE
      : categoria === 'COMPUTADOR'
      ? TESTES_COMPUTADOR
      : TESTES_OUTRO;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-checklist-wizard"
      className="fixed inset-0 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 z-[60] overflow-y-auto"
    >
      <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-xl w-full p-6 space-y-5 shadow-2xl my-8">
        {/* Cabeçalho */}
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div>
            <h3 id="titulo-checklist-wizard" className="font-bold text-base text-white">
              Checklist Técnico de Entrada
            </h3>
            <p className="text-xs text-slate-400">
              {tipoEquipamento} {marcaModelo ? `• ${marcaModelo}` : ''} • Etapa {etapa} de 3
            </p>
          </div>
          <button
            type="button"
            aria-label="Fechar checklist"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* ETAPA 1: O APARELHO LIGA? */}
        {etapa === 1 && (
          <div className="py-4 space-y-5 text-center">
            <p className="text-sm font-medium text-slate-200">
              Inicialmente, o equipamento apresenta sinal de energia / liga?
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setEtapa(2)}
                className="p-5 bg-emerald-600/15 hover:bg-emerald-600/25 border border-emerald-500/40 rounded-2xl flex flex-col items-center gap-2 transition group"
              >
                <Power className="w-8 h-8 text-emerald-400 group-hover:scale-110 transition" />
                <span className="font-bold text-sm text-emerald-300">Sim, o aparelho liga</span>
                <span className="text-[11px] text-slate-400">
                  Prosseguir para testes específicos ({categoria})
                </span>
              </button>

              <button
                type="button"
                onClick={handleNaoLiga}
                className="p-5 bg-red-600/15 hover:bg-red-600/25 border border-red-500/40 rounded-2xl flex flex-col items-center gap-2 transition group"
              >
                <PowerOff className="w-8 h-8 text-red-400 group-hover:scale-110 transition" />
                <span className="font-bold text-sm text-red-300">Não liga / Morto</span>
                <span className="text-[11px] text-slate-400">
                  Concluir checklist imediatamente e voltar à OS
                </span>
              </button>
            </div>
          </div>
        )}

        {/* ETAPA 2: TESTES ESPECÍFICOS POR EQUIPAMENTO */}
        {etapa === 2 && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-blue-400 flex items-center gap-1.5">
                {categoria === 'MOBILE' && <Smartphone className="w-4 h-4" />}
                {categoria === 'CONSOLE' && <Gamepad2 className="w-4 h-4" />}
                {categoria === 'COMPUTADOR' && <Laptop className="w-4 h-4" />}
                {categoria === 'OUTRO' && <Wrench className="w-4 h-4" />}
                Roteiro de Testes: {categoria}
              </span>

              {categoria !== 'CONSOLE' && (
                <button
                  type="button"
                  onClick={() => marcarTodosComoOK(listaTestesPadrao)}
                  className="text-[11px] text-emerald-400 hover:underline"
                >
                  Marcar todos como OK
                </button>
              )}
            </div>

            {categoria === 'CONSOLE' ? (
              <div className="space-y-3 text-xs">
                {/* Versão Digital ou Leitor de Disco */}
                <div className="p-3 bg-slate-950 border border-slate-800 rounded-xl flex items-center justify-between">
                  <span>Modelo do Console:</span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setTipoMidiaConsole('DISCO')}
                      className={`px-3 py-1 rounded-lg font-medium ${
                        tipoMidiaConsole === 'DISCO' ? 'bg-blue-600 text-white' : 'bg-slate-900 text-slate-400'
                      }`}
                    >
                      Com Leitor de CD/Disco
                    </button>
                    <button
                      type="button"
                      onClick={() => setTipoMidiaConsole('DIGITAL')}
                      className={`px-3 py-1 rounded-lg font-medium ${
                        tipoMidiaConsole === 'DIGITAL' ? 'bg-blue-600 text-white' : 'bg-slate-900 text-slate-400'
                      }`}
                    >
                      100% Digital
                    </button>
                  </div>
                </div>

                {/* Leitura de CD (se não for digital) */}
                {tipoMidiaConsole === 'DISCO' && (
                  <div className="p-3 bg-slate-950 border border-slate-800 rounded-xl flex items-center justify-between">
                    <span>Está lendo CD / Disco?</span>
                    <select
                      value={leituraCd}
                      onChange={(e) => setLeituraCd(e.target.value)}
                      className="px-2.5 py-1 bg-slate-900 border border-slate-700 rounded-lg"
                    >
                      <option value="OK">Sim, lê normalmente</option>
                      <option value="NAO_LE">Não lê / Falhando</option>
                      <option value="NAO_TESTADO">Não testado na entrada</option>
                    </select>
                  </div>
                )}

                <div className="p-3 bg-slate-950 border border-slate-800 rounded-xl flex items-center justify-between">
                  <span>Conecta na Internet (Wi-Fi / Cabo)?</span>
                  <select
                    value={internetConsole}
                    onChange={(e) => setInternetConsole(e.target.value)}
                    className="px-2.5 py-1 bg-slate-900 border border-slate-700 rounded-lg"
                  >
                    <option value="OK">Sim, conecta</option>
                    <option value="SEM_CONEXAO">Não conecta / Erro de rede</option>
                    <option value="NAO_TESTADO">Não testado</option>
                  </select>
                </div>

                <div className="p-3 bg-slate-950 border border-slate-800 rounded-xl flex items-center justify-between">
                  <span>Aparelho é desbloqueado?</span>
                  <select
                    value={desbloqueadoConsole}
                    onChange={(e) => setDesbloqueadoConsole(e.target.value)}
                    className="px-2.5 py-1 bg-slate-900 border border-slate-700 rounded-lg"
                  >
                    <option value="NAO">Não (Original / Bloqueado)</option>
                    <option value="SIM">Sim (Desbloqueado)</option>
                    <option value="CLIENTE_NAO_SABE">Cliente não soube informar</option>
                  </select>
                </div>

                <div className="p-3 bg-slate-950 border border-slate-800 rounded-xl flex items-center justify-between">
                  <span>Fez preventiva / limpeza nos últimos meses?</span>
                  <select
                    value={preventivaConsole}
                    onChange={(e) => setPreventivaConsole(e.target.value)}
                    className="px-2.5 py-1 bg-slate-900 border border-slate-700 rounded-lg"
                  >
                    <option value="NAO">Não / Nunca fez</option>
                    <option value="SIM">Sim, recentemente</option>
                    <option value="CLIENTE_NAO_SABE">Não sabe informar</option>
                  </select>
                </div>

                <div className="p-3 bg-slate-950 border border-slate-800 rounded-xl flex items-center justify-between">
                  <span>Saída HDMI e Sincronização de Controles:</span>
                  <select
                    value={hdmiControlesConsole}
                    onChange={(e) => setHdmiControlesConsole(e.target.value)}
                    className="px-2.5 py-1 bg-slate-900 border border-slate-700 rounded-lg"
                  >
                    <option value="OK">OK</option>
                    <option value="DEFEITO">Com falha / Mau contato</option>
                    <option value="NAO_TESTADO">Não testado</option>
                  </select>
                </div>
              </div>
            ) : (
              <div className="max-h-72 overflow-y-auto space-y-2 pr-1 text-xs">
                {listaTestesPadrao.map((item) => {
                  const valorAtual = testes[item.chave] || 'NAO_TESTADO';
                  return (
                    <div
                      key={item.chave}
                      className="p-2.5 bg-slate-950 border border-slate-800 rounded-xl flex items-center justify-between gap-2"
                    >
                      <span className="text-slate-200">{item.label}</span>
                      <div className="flex gap-1">
                        {(['OK', 'DEFEITO', 'NAO_TESTADO'] as const).map((statusOpcao) => (
                          <button
                            key={statusOpcao}
                            type="button"
                            onClick={() => setTestes({ ...testes, [item.chave]: statusOpcao })}
                            className={`px-2 py-1 rounded text-[11px] font-medium transition ${
                              valorAtual === statusOpcao
                                ? statusOpcao === 'OK'
                                  ? 'bg-emerald-600 text-white'
                                  : statusOpcao === 'DEFEITO'
                                  ? 'bg-red-600 text-white'
                                  : 'bg-slate-700 text-white'
                                : 'bg-slate-900 text-slate-500 hover:text-slate-300'
                            }`}
                          >
                            {statusOpcao === 'OK'
                              ? 'OK'
                              : statusOpcao === 'DEFEITO'
                              ? 'Defeito'
                              : 'N/T'}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="flex justify-between pt-2">
              <button
                type="button"
                onClick={() => setEtapa(1)}
                className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 rounded-xl text-xs flex items-center gap-1"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Voltar
              </button>
              <button
                type="button"
                onClick={() => setEtapa(3)}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-500 rounded-xl text-xs font-bold flex items-center gap-1.5"
              >
                Próximo: Estado Físico <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* ETAPA 3: ESTADO FÍSICO E ACESSÓRIOS */}
        {etapa === 3 && (
          <div className="space-y-4 text-xs">
            <span className="font-bold text-slate-200 block">
              Estado Físico Externo e Acessórios Deixados
            </span>

            <div className="grid grid-cols-2 gap-2.5 p-3 bg-slate-950 border border-slate-800 rounded-xl">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={peliculaTrincada}
                  onChange={(e) => setPeliculaTrincada(e.target.checked)}
                />
                <span>Película trincada</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={telaTrincada}
                  onChange={(e) => setTelaTrincada(e.target.checked)}
                />
                <span>Tela trincada / riscada</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={marcasCarcaca}
                  onChange={(e) => setMarcasCarcaca(e.target.checked)}
                />
                <span>Marcas / amassados na carcaça</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sinaisUmidade}
                  onChange={(e) => setSinaisUmidade(e.target.checked)}
                />
                <span>Sinais de umidade / oxidação</span>
              </label>
            </div>

            <div>
              <label htmlFor="chk-acessorios" className="block text-slate-400 mb-1">
                Acessórios entregues junto com o equipamento:
              </label>
              <input
                id="chk-acessorios"
                type="text"
                value={acessorios}
                onChange={(e) => setAcessorios(e.target.value)}
                placeholder="Ex: Capa, carregador original, cabo HDMI, controle, chip..."
                className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl"
              />
            </div>

            <div className="flex justify-between pt-2">
              <button
                type="button"
                onClick={() => setEtapa(2)}
                className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 rounded-xl text-xs flex items-center gap-1"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Voltar
              </button>
              <button
                type="button"
                onClick={finalizarChecklistCompleto}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 rounded-xl text-xs font-bold flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" /> Concluir Checklist e Voltar à OS
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}