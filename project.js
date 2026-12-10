import fs from 'fs/promises';

export const Project = {
_a: 0,
  name: 'Jejot',
  language: 'jejot',
  version: '>= 0.0.1',
  input: './src/**/*.cs',
  output: 'bin',
  extensions: [
    { extname: '.jj', language: 'jejot' },
    { extname: '.cs', language: 'chsarp', native: false },
    { extname: '.ts', language: 'typescript', native: false },
    { extname: '.js', aliases: ['.mjs', '.cjs'], language: 'javascript', native: false },
    { extname: '.html', aliases: ['.htm'], language: 'html', native: false },
    { extname: '.css', language: 'css', native: false },
  ],
  packages: [
    { name: 'jejot-interpreter', version: '0.0.1', path: './src/interpreter' },
    { name: 'jejot-compiler', version: '0.0.1', path: './src/compiler' },
    { name: 'jejot-typing', version: '0.0.1', path: './src/typing' },
    { name: 'jejot', version: '0.0.1', path: './bin/jejot' }
  ],
  modules: [
    { name: 'json' },
    { name: 'date' },
    { name: 'http' },
    { name: 'filesystem' },
    { name: 'math' }
  ],
  author: 'bielbal'
};

// 1. Gera a estrutura JSON espelhada com os tipos
export function gerarEstruturaTipada(entrada, isRaiz = true) {
  const dado = (isRaiz && typeof entrada === "string")
    ? JSON.parse(entrada)
    : entrada;

  if (dado === null) return "null";
  if (Array.isArray(dado)) return dado.map(item => gerarEstruturaTipada(item, false));
  if (dado instanceof Date) return "Date";

  if (typeof dado === "object") {
    const objetoTipado = {};
    for (const [chave, valor] of Object.entries(dado)) {
      objetoTipado[chave] = gerarEstruturaTipada(valor, false);
    }
    return objetoTipado;
  }

  return typeof dado;
}

// 2. Gera uma interface TypeScript real (.d.ts) unificando arrays e propriedades opcionais
export function gerarTipagemTS(entrada, nomeInterface = "ProjectConfig") {
  const dado = typeof entrada === "string" ? JSON.parse(entrada) : entrada;

  const inferirTipoTS = (valor, nivel = 1) => {
    const pad = "  ".repeat(nivel);
    const padFechamento = "  ".repeat(nivel - 1);

    if (valor === null) return "null";
    if (valor instanceof Date) return "Date";

    if (Array.isArray(valor)) {
      if (valor.length === 0) return "any[]";

      // Se for um array de objetos, mescla as chaves para detectar campos opcionais (?)
      const saoTodosObjetos = valor.every(
        item => item !== null && typeof item === "object" && !Array.isArray(item)
      );

      if (saoTodosObjetos) {
        const mapaChaves = new Map();
        const totalItens = valor.length;

        for (const obj of valor) {
          for (const [k, v] of Object.entries(obj)) {
            if (!mapaChaves.has(k)) {
              mapaChaves.set(k, { tipos: new Set(), ocorrencias: 0 });
            }
            const info = mapaChaves.get(k);
            info.tipos.add(inferirTipoTS(v, nivel + 1));
            info.ocorrencias += 1;
          }
        }

        const linhas = [];
        for (const [chave, info] of mapaChaves.entries()) {
          const opcional = info.ocorrencias < totalItens ? "?" : "";
          const tipoUnido = Array.from(info.tipos).join(" | ");
          linhas.push(`${pad}${chave}${opcional}: ${tipoUnido};`);
        }

        return `{\n${linhas.join("\n")}\n${padFechamento}}[]`;
      }

      // Array de tipos primitivos ou mistos
      const tiposUnicos = [...new Set(valor.map(item => inferirTipoTS(item, nivel)))];
      return tiposUnicos.length === 1
        ? `${tiposUnicos[0]}[]`
        : `(${tiposUnicos.join(" | ")})[]`;
    }

    if (typeof valor === "object") {
      const linhas = Object.entries(valor).map(
        ([k, v]) => `${pad}${k}: ${inferirTipoTS(v, nivel + 1)};`
      );
      return `{\n${linhas.join("\n")}\n${padFechamento}}`;
    }

    return typeof valor;
  };

  return `export interface ${nomeInterface} ${inferirTipoTS(dado, 1)}\n`;
}

export const ProjectJson = JSON.stringify(Project, null, 4);
export const ProjectTyping = gerarEstruturaTipada(Project);
export const ProjectTypingJson = JSON.stringify(ProjectTyping, null, 4);
export const ProjectTypingTs = gerarTipagemTS(Project, "ProjectConfig");

try {
  await fs.mkdir('./.project', { recursive: true });

  await Promise.all([
    fs.writeFile('./.project/project.json', ProjectJson, 'utf8'),
    fs.writeFile('./.project/project.typing.json', ProjectTypingJson, 'utf8'),
    fs.writeFile('./.project/project.d.ts', ProjectTypingTs, 'utf8')
  ]);

  console.clear();
  console.log('Arquivos gerados com sucesso em ./.jejot/:\n- project.json\n- project.typing.json\n- project.d.ts\n');
  console.log(ProjectTypingTs);
} catch (error) {
  console.clear();
  console.error('Erro ao gerar os arquivos:\n', error);
}
