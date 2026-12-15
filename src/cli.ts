import { readFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { analisar } from "./parser.ts";
import { Interpretador, formatar } from "./interpreter.ts";
import { ErroJejot } from "./errors.ts";
import { Project } from "./project.ts";

const AJUDA = `jejot ${Project.version} — linguagem de programação em TypeScript

Uso:
  jejot <arquivo.jj>   executa um arquivo jejot
  jejot                abre o REPL interativo
  jejot --help         mostra esta ajuda
  jejot --version      mostra a versão

Exemplos:
  jejot examples/01-ola.jj
  jejot examples/06-fibonacci.jj
`;

function relatarErro(erro: unknown): void {
  if (erro instanceof ErroJejot) {
    console.error(erro.message);
  } else if (erro instanceof Error) {
    console.error(`Erro: ${erro.message}`);
  } else {
    console.error(`Erro: ${String(erro)}`);
  }
  process.exitCode = 1;
}

function executarArquivo(caminho: string): void {
  let fonte: string;
  try {
    fonte = readFileSync(caminho, "utf8");
  } catch {
    console.error(`Erro: não foi possível ler o arquivo '${caminho}'`);
    process.exitCode = 1;
    return;
  }
  try {
    new Interpretador().executar(analisar(fonte));
  } catch (erro) {
    relatarErro(erro);
  }
}

/** Conta chaves abertas para saber se a entrada do REPL continua. */
function saldoDeChaves(texto: string): number {
  let saldo = 0;
  let emString: string | null = null;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (emString) {
      if (c === "\\") i++;
      else if (c === emString) emString = null;
    } else if (c === '"' || c === "'") {
      emString = c;
    } else if (c === "{") saldo++;
    else if (c === "}") saldo--;
  }
  return saldo;
}

function repl(): void {
  const interpretador = new Interpretador();
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  console.log(`jejot ${Project.version} — REPL. Ctrl+C ou Ctrl+D para sair.`);
  let pendente = "";

  const perguntar = (): void => {
    rl.question(pendente ? "... " : "jejot> ", (linha) => {
      pendente = pendente ? `${pendente}\n${linha}` : linha;
      if (saldoDeChaves(pendente) > 0) {
        perguntar();
        return;
      }
      const fonte = pendente;
      pendente = "";
      if (fonte.trim() !== "") {
        try {
          const resultado = interpretador.executar(analisar(fonte));
          if (resultado !== null) console.log(formatar(resultado));
        } catch (erro) {
          if (erro instanceof ErroJejot) console.error(erro.message);
          else relatarErro(erro);
          process.exitCode = 0;
        }
      }
      perguntar();
    });
  };
  perguntar();
}

export function main(argv: string[] = process.argv.slice(2)): void {
  const [arg] = argv;
  if (arg === "--help" || arg === "-h" || arg === "help") {
    console.log(AJUDA);
  } else if (arg === "--version" || arg === "-v") {
    console.log(Project.version);
  } else if (arg === undefined) {
    repl();
  } else if (arg.startsWith("-")) {
    console.error(`Erro: opção desconhecida '${arg}'\n`);
    console.error(AJUDA);
    process.exitCode = 1;
  } else {
    executarArquivo(arg);
  }
}

main();
